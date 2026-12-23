import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import type { CreateJobPayload } from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { isJobCancelled, updateJobProgress } from "../services/job-store";
import { withJobTempDir } from "../utils/temp";
import { logger } from "../utils/logger";
import { runMetadataExtractionProcessor } from "./metadata";
import { runCompressionProcessor } from "./compression";
import { runAudioExtractionProcessor } from "./audio";
import { runTranscriptionProcessor } from "./transcription";
import { runTranslationProcessor } from "./translation";
import { runSubtitleBurnInProcessor } from "./burn-subtitles";
import { runSummarizationProcessor } from "./summarization";
import { runEmbeddingGenerationProcessor } from "./embeddings";

const FUTURE_MILESTONE_MAP: Partial<Record<CreateJobPayload["type"], string>> = {
  CLIP_EXTRACTION: "Milestone 8",
};

export async function dispatchProcessingJob(
  db: PrismaClient,
  env: WorkerEnv,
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
    logger.info("Dispatching job processor", {
      jobId: payload.jobId,
      type: payload.type,
    });

    switch (payload.type) {
      case "METADATA_EXTRACTION":
        await runMetadataExtractionProcessor({
          db,
          env,
          payload,
          tempDir,
          signal,
          assertNotCancelled,
        });
        return;

      case "COMPRESSION":
        await runCompressionProcessor({
          db,
          env,
          payload,
          tempDir,
          signal,
          assertNotCancelled,
        });
        return;

      case "AUDIO_EXTRACTION":
        await runAudioExtractionProcessor({
          db,
          env,
          payload,
          tempDir,
          signal,
          assertNotCancelled,
        });
        return;

      case "TRANSCRIPTION":
        await runTranscriptionProcessor({
          db,
          env,
          payload,
          tempDir,
          signal,
          assertNotCancelled,
        });
        return;

      case "TRANSLATION":
        await runTranslationProcessor({
          db,
          env,
          payload,
          assertNotCancelled,
        });
        return;

      case "SUBTITLE_BURN_IN":
        await runSubtitleBurnInProcessor({
          db,
          env,
          payload,
          tempDir,
          signal,
          assertNotCancelled,
        });
        return;

      case "SUMMARIZATION":
        await runSummarizationProcessor({
          db,
          env,
          payload,
          assertNotCancelled,
        });
        return;

      case "EMBEDDING_GENERATION":
        await runEmbeddingGenerationProcessor({
          db,
          env,
          payload,
          assertNotCancelled,
        });
        return;

      default: {
        const milestone = FUTURE_MILESTONE_MAP[payload.type] ?? "a future milestone";
        throw new UnrecoverableError(
          `Processor for ${payload.type} is scheduled for ${milestone}.`
        );
      }
    }
  });
}
