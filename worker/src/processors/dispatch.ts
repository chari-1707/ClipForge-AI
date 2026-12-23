import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import type { CreateJobPayload } from "@clipforge/shared";
import { isJobCancelled, updateJobProgress } from "../services/job-store";
import { withJobTempDir } from "../utils/temp";
import { logger } from "../utils/logger";

export interface ProcessorContext {
  db: PrismaClient;
  payload: CreateJobPayload;
  tempDir: string;
  signal: AbortSignal;
  assertNotCancelled: () => Promise<void>;
}

const IMPLEMENTED_MILESTONE_MAP: Record<CreateJobPayload["type"], string> = {
  METADATA_EXTRACTION: "Milestone 4",
  COMPRESSION: "Milestone 4",
  AUDIO_EXTRACTION: "Milestone 5",
  TRANSCRIPTION: "Milestone 5",
  TRANSLATION: "Milestone 6",
  SUBTITLE_BURN_IN: "Milestone 6",
  SUMMARIZATION: "Milestone 7",
  EMBEDDING_GENERATION: "Milestone 7",
  CLIP_EXTRACTION: "Milestone 8",
};

export async function dispatchProcessingJob(
  db: PrismaClient,
  payload: CreateJobPayload,
  baseTempDir: string,
  signal: AbortSignal
): Promise<void> {
  const assertNotCancelled = async () => {
    if (signal.aborted || (await isJobCancelled(db, payload.jobId))) {
      throw new UnrecoverableError("JOB_CANCELLED");
    }
  };

  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 5,
    stageLabel: `Worker picked up ${payload.type}`,
    startedAt: new Date(),
    incrementAttempt: true,
    errorMessage: null,
    errorCode: null,
  });

  await assertNotCancelled();

  await withJobTempDir(baseTempDir, payload.jobId, async (tempDir) => {
    const ctx: ProcessorContext = { db, payload, tempDir, signal, assertNotCancelled };
    logger.info("Dispatching job processor", {
      jobId: payload.jobId,
      type: payload.type,
      tempDir: ctx.tempDir,
    });

    // Real FFmpeg and AI processors are wired sequentially in Milestones 4–8.
    // Never fake job success — report honestly with UnrecoverableError so retries aren't wasted.
    const milestone = IMPLEMENTED_MILESTONE_MAP[payload.type];
    throw new UnrecoverableError(
      `Processor for ${payload.type} is scheduled for ${milestone}. Queue dispatch, DB tracking, and temp cleanup verified.`
    );
  });
}
