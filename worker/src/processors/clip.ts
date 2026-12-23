import path from "node:path";
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import type { CreateJobPayload } from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { extractVideoClipFile } from "../ffmpeg/clip";
import { probeMediaFile } from "../ffmpeg/probe";
import {
  downloadAuthenticatedVideo,
  uploadDerivedVideo,
} from "../storage/cloudinary";
import {
  isJobCancelled,
  updateJobProgress,
  updateTaskStatus,
} from "../services/job-store";

export async function runClipExtractionProcessor(options: {
  db: PrismaClient;
  env: WorkerEnv;
  payload: CreateJobPayload;
  tempDir: string;
  signal: AbortSignal;
  assertNotCancelled: () => Promise<void>;
}): Promise<void> {
  const { db, env, payload, tempDir, signal, assertNotCancelled } = options;

  const clipId =
    typeof payload.config?.clipId === "string" ? payload.config.clipId : "";
  if (!clipId) {
    throw new UnrecoverableError("clipId is required for CLIP_EXTRACTION.");
  }

  const clip = await db.videoClip.findFirst({
    where: { id: clipId, videoId: payload.videoId },
    include: { video: true },
  });
  if (!clip || clip.video.workspaceId !== payload.workspaceId) {
    throw new UnrecoverableError("Target clip record no longer exists.");
  }

  const sourcePath = path.join(tempDir, "source.mp4");
  const clipPath = path.join(tempDir, "clip.mp4");

  await updateTaskStatus(db, payload.jobId, "download_source", {
    status: "DOWNLOADING",
    progress: 15,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "DOWNLOADING",
    progress: 15,
    stageLabel: "Downloading source video",
  });

  await downloadAuthenticatedVideo({
    env,
    publicId: clip.video.cloudinaryPublicId,
    deliveryType: clip.video.deliveryType,
    format: clip.video.format,
    destinationPath: sourcePath,
    signal,
  });

  await updateTaskStatus(db, payload.jobId, "download_source", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  await updateTaskStatus(db, payload.jobId, "ffmpeg_cut_clip", {
    status: "PROCESSING",
    progress: 10,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 30,
    stageLabel: `Cutting clip "${clip.title}"`,
  });

  const cutAbort = new AbortController();
  const parentAbort = () => cutAbort.abort();
  signal.addEventListener("abort", parentAbort, { once: true });

  const cancelPoll = setInterval(() => {
    void isJobCancelled(db, payload.jobId).then((cancelled) => {
      if (cancelled) cutAbort.abort();
    });
  }, 3_000);

  let lastDbMs = 0;
  let result;
  try {
    result = await extractVideoClipFile({
      inputPath: sourcePath,
      outputPath: clipPath,
      startTimeSeconds: clip.startTime,
      endTimeSeconds: clip.endTime,
      signal: cutAbort.signal,
      onProgress: (pct) => {
        if (pct < 100 && Date.now() - lastDbMs < 1_500) return;
        lastDbMs = Date.now();
        void updateJobProgress(db, payload.jobId, {
          status: "PROCESSING",
          progress: 30 + Math.round(pct * 0.48),
          stageLabel: `Cutting clip "${clip.title}" · ${pct}%`,
        });
      },
    });
  } finally {
    clearInterval(cancelPoll);
    signal.removeEventListener("abort", parentAbort);
  }

  await updateTaskStatus(db, payload.jobId, "ffmpeg_cut_clip", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  await updateTaskStatus(db, payload.jobId, "upload_clip", {
    status: "GENERATING_OUTPUTS",
    progress: 25,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 84,
    stageLabel: "Uploading generated clip to Cloudinary",
  });

  const outProbe = await probeMediaFile(clipPath);
  const uploaded = await uploadDerivedVideo({
    env,
    filePath: clipPath,
    workspaceId: payload.workspaceId,
    videoId: clip.videoId,
    prefix: "clip",
  });

  const clipBytes = uploaded.bytes || result.outputBytes;
  const processingSeconds = Math.max(1, Math.round(result.processingMs / 1000));

  await db.$transaction(async (tx) => {
    await tx.videoClip.update({
      where: { id: clip.id },
      data: {
        cloudinaryPublicId: uploaded.publicId,
        deliveryType: "authenticated",
        fileSizeBytes: BigInt(clipBytes),
        durationSeconds: outProbe.durationSeconds || clip.durationSeconds,
        isGenerated: true,
      },
    });

    await tx.workspace.update({
      where: { id: payload.workspaceId },
      data: {
        storageUsedBytes: { increment: BigInt(clipBytes) },
        processingSeconds: { increment: processingSeconds },
      },
    });

    const jobRow = await tx.processingJob.findUnique({
      where: { id: payload.jobId },
      select: { requestedById: true },
    });

    if (jobRow) {
      await tx.usageRecord.createMany({
        data: [
          {
            workspaceId: payload.workspaceId,
            userId: jobRow.requestedById,
            videoId: clip.videoId,
            jobId: payload.jobId,
            metric: "CLIP_EXTRACTION",
            quantity: 1,
            creditsCharged: 0,
            idempotencyKey: `job:${payload.jobId}:clip:${clip.id}`,
            metadataJson: {
              clipId: clip.id,
              durationSeconds: outProbe.durationSeconds || clip.durationSeconds,
              bytes: clipBytes,
            },
          },
        ],
        skipDuplicates: true,
      });
    }

    await tx.processingJob.update({
      where: { id: payload.jobId },
      data: {
        status: "COMPLETED",
        progress: 100,
        stageLabel: `Clip "${clip.title}" ready`,
        completedAt: new Date(),
        resultJson: {
          clipId: clip.id,
          fileSizeBytes: clipBytes,
          durationSeconds: outProbe.durationSeconds || clip.durationSeconds,
        },
      },
    });
  });

  await updateTaskStatus(db, payload.jobId, "upload_clip", {
    status: "COMPLETED",
    progress: 100,
  });
}
