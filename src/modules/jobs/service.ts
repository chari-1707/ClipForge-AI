import { randomBytes } from "node:crypto";
import { getDb, type Prisma } from "@clipforge/db";
import {
  ACTIVE_JOB_STATUSES,
  JOB_RETRY_CONFIG,
  buildJobIdempotencyKey,
  canTransitionJobStatus,
  getDefaultTasksForJobType,
  getQueueForJobType,
  type CreateJobRequest,
} from "@clipforge/shared";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import type { AuthenticatedContext } from "@/modules/auth/session";
import { refundJobCredits, reserveJobCredits } from "@/modules/usage/credits";
import { enqueueProcessingJob, removeQueuedBullJob } from "./queue";

export interface SerializedJobTask {
  id: string;
  name: string;
  sequence: number;
  status: string;
  progress: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SerializedJob {
  id: string;
  workspaceId: string;
  videoId: string;
  videoTitle: string;
  type: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  queueName: string;
  idempotencyKey: string;
  attempts: number;
  maxAttempts: number;
  errorMessage: string | null;
  errorCode: string | null;
  cancelRequested: boolean;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tasks: SerializedJobTask[];
}

function serializeJob(job: {
  id: string;
  workspaceId: string;
  videoId: string;
  type: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  queueName: string;
  idempotencyKey: string;
  attempts: number;
  maxAttempts: number;
  errorMessage: string | null;
  errorCode: string | null;
  cancelRequested: boolean;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  video: { title: string };
  tasks: Array<{
    id: string;
    name: string;
    sequence: number;
    status: string;
    progress: number;
    errorMessage: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
  }>;
}): SerializedJob {
  return {
    id: job.id,
    workspaceId: job.workspaceId,
    videoId: job.videoId,
    videoTitle: job.video.title,
    type: job.type,
    status: job.status,
    progress: job.progress,
    stageLabel: job.stageLabel,
    queueName: job.queueName,
    idempotencyKey: job.idempotencyKey,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    errorMessage: job.errorMessage,
    errorCode: job.errorCode,
    cancelRequested: job.cancelRequested,
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    tasks: job.tasks
      .slice()
      .sort((a, b) => a.sequence - b.sequence)
      .map((t) => ({
        id: t.id,
        name: t.name,
        sequence: t.sequence,
        status: t.status,
        progress: t.progress,
        errorMessage: t.errorMessage,
        startedAt: t.startedAt?.toISOString() ?? null,
        completedAt: t.completedAt?.toISOString() ?? null,
      })),
  };
}

export async function createAndEnqueueJob(
  ctx: AuthenticatedContext,
  input: CreateJobRequest
): Promise<{ job: SerializedJob; deduplicated: boolean }> {
  const db = getDb();

  const video = await db.video.findFirst({
    where: { id: input.videoId, workspaceId: ctx.workspace.id },
    select: { id: true, title: true },
  });

  if (!video) {
    throw notFound("Video not found in your active workspace.");
  }

  const idempotencyKey =
    input.idempotencyKey ??
    buildJobIdempotencyKey(
      ctx.workspace.id,
      video.id,
      input.type,
      randomBytes(6).toString("hex")
    );

  // Deduplicate on idempotency key (never duplicate work or double-charge)
  const existing = await db.processingJob.findUnique({
    where: { idempotencyKey },
    include: { video: { select: { title: true } }, tasks: true },
  });

  if (existing) {
    if (existing.workspaceId !== ctx.workspace.id) {
      throw notFound("Processing job not found.");
    }
    return { job: serializeJob(existing), deduplicated: true };
  }

  const queueName = getQueueForJobType(input.type);
  const taskBlueprints = getDefaultTasksForJobType(input.type);

  const created = await db.$transaction(async (tx) => {
    const job = await tx.processingJob.create({
      data: {
        workspaceId: ctx.workspace.id,
        videoId: video.id,
        requestedById: ctx.user.id,
        type: input.type,
        status: "QUEUED",
        progress: 0,
        stageLabel: "Waiting for worker",
        idempotencyKey,
        queueName,
        maxAttempts: JOB_RETRY_CONFIG.attempts,
        configJson: input.config as Prisma.InputJsonValue,
        tasks: {
          create: taskBlueprints.map((bp) => ({
            name: bp.name,
            sequence: bp.sequence,
            status: "QUEUED",
            progress: 0,
          })),
        },
      },
      include: { video: { select: { title: true } }, tasks: true },
    });

    await reserveJobCredits(tx, {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      videoId: video.id,
      jobId: job.id,
      type: input.type,
      idempotencyKey,
    });

    return job;
  });

  try {
    const queued = await enqueueProcessingJob({
      jobId: created.id,
      workspaceId: ctx.workspace.id,
      videoId: video.id,
      type: input.type,
      idempotencyKey,
      config: input.config,
    });

    const updated = await db.processingJob.update({
      where: { id: created.id },
      data: { bullmqJobId: queued.bullmqJobId },
      include: { video: { select: { title: true } }, tasks: true },
    });

    return { job: serializeJob(updated), deduplicated: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to enqueue job in Redis.";
    logger.error("Failed to enqueue BullMQ job", { jobId: created.id, queueName, message });

    const failed = await db.$transaction(async (tx) => {
      await refundJobCredits(tx, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        videoId: video.id,
        jobId: created.id,
        type: input.type,
        idempotencyKey,
      });

      return tx.processingJob.update({
        where: { id: created.id },
        data: {
          status: "FAILED",
          stageLabel: "Queue dispatch failed",
          errorCode: "QUEUE_DISPATCH_FAILED",
          errorMessage: message,
          completedAt: new Date(),
        },
        include: { video: { select: { title: true } }, tasks: true },
      });
    });

    if (error instanceof AppError) {
      throw error;
    }

    return { job: serializeJob(failed), deduplicated: false };
  }
}

export async function listWorkspaceJobs(
  workspaceId: string,
  params: {
    videoId?: string;
    status?:
      | "QUEUED"
      | "DOWNLOADING"
      | "PROCESSING"
      | "COMPRESSING"
      | "TRANSCRIBING"
      | "GENERATING_OUTPUTS"
      | "COMPLETED"
      | "FAILED"
      | "CANCELLED";
    type?:
      | "METADATA_EXTRACTION"
      | "COMPRESSION"
      | "AUDIO_EXTRACTION"
      | "TRANSCRIPTION"
      | "TRANSLATION"
      | "SUMMARIZATION"
      | "EMBEDDING_GENERATION"
      | "SUBTITLE_BURN_IN"
      | "CLIP_EXTRACTION";
    page: number;
    limit: number;
  }
) {
  const db = getDb();
  const where: Prisma.ProcessingJobWhereInput = {
    workspaceId,
    ...(params.videoId ? { videoId: params.videoId } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.type ? { type: params.type } : {}),
  };

  const skip = (params.page - 1) * params.limit;

  const [total, activeCount, rows] = await Promise.all([
    db.processingJob.count({ where }),
    db.processingJob.count({
      where: {
        workspaceId,
        status: { in: [...ACTIVE_JOB_STATUSES] },
      },
    }),
    db.processingJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: params.limit,
      include: { video: { select: { title: true } }, tasks: true },
    }),
  ]);

  return {
    jobs: rows.map(serializeJob),
    activeCount,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getWorkspaceJobById(
  workspaceId: string,
  jobId: string
): Promise<SerializedJob> {
  const job = await getDb().processingJob.findFirst({
    where: { id: jobId, workspaceId },
    include: { video: { select: { title: true } }, tasks: true },
  });

  if (!job) {
    throw notFound("Processing job not found in your active workspace.");
  }

  return serializeJob(job);
}

export async function retryWorkspaceJob(
  ctx: AuthenticatedContext,
  jobId: string
): Promise<SerializedJob> {
  const db = getDb();
  const existing = await db.processingJob.findFirst({
    where: { id: jobId, workspaceId: ctx.workspace.id },
    include: { video: { select: { title: true } }, tasks: true },
  });

  if (!existing) {
    throw notFound("Processing job not found in your active workspace.");
  }

  if (!canTransitionJobStatus(existing.status, "QUEUED")) {
    throw new AppError(
      `Cannot retry a job in ${existing.status} state.`,
      409,
      "INVALID_JOB_STATE"
    );
  }

  await db.$transaction([
    db.processingJob.update({
      where: { id: existing.id },
      data: {
        status: "QUEUED",
        progress: 0,
        stageLabel: "Re-queued for retry",
        errorMessage: null,
        errorCode: null,
        cancelRequested: false,
        startedAt: null,
        completedAt: null,
      },
    }),
    db.processingTask.updateMany({
      where: { jobId: existing.id },
      data: {
        status: "QUEUED",
        progress: 0,
        errorMessage: null,
        startedAt: null,
        completedAt: null,
      },
    }),
  ]);

  const config =
    existing.configJson && typeof existing.configJson === "object" && !Array.isArray(existing.configJson)
      ? (existing.configJson as Record<string, unknown>)
      : {};

  // Use unique BullMQ job id on manual retry so BullMQ doesn't reject completed/failed jobId collision
  const retryBullId = `${existing.id}:retry:${Date.now()}`;
  const queueModule = await import("./queue");
  const queue = queueModule.getQueue(getQueueForJobType(existing.type));
  const bullJob = await queue.add(
    existing.type,
    {
      jobId: existing.id,
      workspaceId: existing.workspaceId,
      videoId: existing.videoId,
      type: existing.type,
      idempotencyKey: existing.idempotencyKey,
      config,
    },
    { jobId: retryBullId }
  );

  const updated = await db.processingJob.update({
    where: { id: existing.id },
    data: { bullmqJobId: String(bullJob.id ?? retryBullId) },
    include: { video: { select: { title: true } }, tasks: true },
  });

  return serializeJob(updated);
}

export async function cancelWorkspaceJob(
  ctx: AuthenticatedContext,
  jobId: string
): Promise<SerializedJob> {
  const db = getDb();
  const existing = await db.processingJob.findFirst({
    where: { id: jobId, workspaceId: ctx.workspace.id },
    include: { video: { select: { title: true } }, tasks: true },
  });

  if (!existing) {
    throw notFound("Processing job not found in your active workspace.");
  }

  if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
    return serializeJob(existing);
  }

  if (existing.status === "FAILED") {
    throw new AppError("Cannot cancel a job that has already failed.", 409, "INVALID_JOB_STATE");
  }

  if (existing.status === "QUEUED") {
    await removeQueuedBullJob(existing.queueName, existing.bullmqJobId);
    const cancelled = await db.$transaction(async (tx) => {
      await refundJobCredits(tx, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        videoId: existing.videoId,
        jobId: existing.id,
        type: existing.type,
        idempotencyKey: existing.idempotencyKey,
      });

      return tx.processingJob.update({
        where: { id: existing.id },
        data: {
          status: "CANCELLED",
          cancelRequested: true,
          stageLabel: "Cancelled before start (credits refunded)",
          completedAt: new Date(),
        },
        include: { video: { select: { title: true } }, tasks: true },
      });
    });
    return serializeJob(cancelled);
  }

  // Running job: signal worker to abort cooperatively
  const signalled = await db.processingJob.update({
    where: { id: existing.id },
    data: {
      cancelRequested: true,
      stageLabel: "Cancellation requested…",
    },
    include: { video: { select: { title: true } }, tasks: true },
  });

  return serializeJob(signalled);
}
