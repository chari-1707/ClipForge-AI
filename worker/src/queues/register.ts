import { Worker, UnrecoverableError, type ConnectionOptions, type Job } from "bullmq";
import type Redis from "ioredis";
import type { PrismaClient } from "@clipforge/db/node";
import {
  CreateJobPayloadSchema,
  JOB_TIMEOUT_MS,
  QueueNames,
  type CreateJobPayload,
} from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { dispatchProcessingJob } from "../processors/dispatch";
import { updateJobProgress } from "../services/job-store";
import { logger } from "../utils/logger";

function createJobProcessor(
  db: PrismaClient,
  env: WorkerEnv,
  tempDir: string
) {
  return async (job: Job<CreateJobPayload>) => {
    const payload = CreateJobPayloadSchema.parse(job.data);
    const timeoutMs = JOB_TIMEOUT_MS[payload.type];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      await dispatchProcessingJob(db, env, payload, tempDir, controller.signal);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      if (message === "JOB_CANCELLED") {
        await updateJobProgress(db, payload.jobId, {
          status: "CANCELLED",
          stageLabel: "Cancelled by user",
          completedAt: new Date(),
        });
        logger.info("Job cancelled cooperatively", { jobId: payload.jobId });
        return;
      }

      const maxAttempts = job.opts.attempts ?? 3;
      const isFinalFailure =
        error instanceof UnrecoverableError || job.attemptsMade + 1 >= maxAttempts;

      if (isFinalFailure) {
        await updateJobProgress(db, payload.jobId, {
          status: "FAILED",
          stageLabel: "Failed",
          errorCode:
            error instanceof UnrecoverableError ? "UNRECOVERABLE_ERROR" : "PROCESSOR_FAILED",
          errorMessage: message,
          completedAt: new Date(),
        });
      } else {
        await updateJobProgress(db, payload.jobId, {
          status: "QUEUED",
          stageLabel: `Retrying (attempt ${job.attemptsMade + 1}/${maxAttempts})`,
          errorMessage: message,
        });
      }

      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
}

export function registerWorkers(options: {
  redis: Redis;
  db: PrismaClient;
  env: WorkerEnv;
  tempDir: string;
  concurrencyFfmpeg: number;
  concurrencyAi: number;
}): Worker<CreateJobPayload>[] {
  const connection = options.redis as unknown as ConnectionOptions;
  const processor = createJobProcessor(options.db, options.env, options.tempDir);

  const specs = [
    { name: QueueNames.MEDIA_PROBE, concurrency: 2 },
    { name: QueueNames.VIDEO_FFMPEG, concurrency: options.concurrencyFfmpeg },
    { name: QueueNames.AI_PIPELINE, concurrency: options.concurrencyAi },
    { name: QueueNames.VIDEO_CLIPS, concurrency: options.concurrencyFfmpeg },
  ];

  return specs.map(({ name, concurrency }) => {
    const worker = new Worker<CreateJobPayload>(name, processor, {
      connection,
      concurrency,
    });

    worker.on("ready", () => {
      logger.info("BullMQ worker ready", { queue: name, concurrency });
    });

    worker.on("failed", (job, err) => {
      logger.warn("BullMQ job failed", {
        queue: name,
        jobId: job?.id,
        error: err.message,
      });
    });

    worker.on("error", (err) => {
      logger.error("BullMQ worker error", { queue: name, error: err.message });
    });

    return worker;
  });
}
