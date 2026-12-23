import path from "node:path";
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import type { CreateJobPayload } from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import {
  extractAudioForTranscription,
  mergeTranscriptChunks,
  splitAudioIntoChunks,
  type RawChunkTranscript,
} from "../ffmpeg/audio";
import { probeMediaFile } from "../ffmpeg/probe";
import { downloadAuthenticatedVideo } from "../storage/cloudinary";
import { transcribeAudioFile } from "../services/ai/stt";
import { updateJobProgress, updateTaskStatus } from "../services/job-store";

const CHUNK_THRESHOLD_BYTES = 18 * 1024 * 1024; // 18 MB safe margin under API limits
const CHUNK_DURATION_SECONDS = 600; // 10 minutes per chunk

export async function runTranscriptionProcessor(options: {
  db: PrismaClient;
  env: WorkerEnv;
  payload: CreateJobPayload;
  tempDir: string;
  signal: AbortSignal;
  assertNotCancelled: () => Promise<void>;
}): Promise<void> {
  const { db, env, payload, tempDir, signal, assertNotCancelled } = options;

  const video = await db.video.findFirst({
    where: { id: payload.videoId, workspaceId: payload.workspaceId },
  });
  if (!video) {
    throw new UnrecoverableError("Source video no longer exists in workspace.");
  }

  const languageHint =
    typeof payload.config?.language === "string" && payload.config.language.trim().length > 0
      ? payload.config.language.trim()
      : undefined;

  const sourcePath = path.join(tempDir, "source.mp4");
  const audioPath = path.join(tempDir, "audio.mp3");
  const chunkDir = path.join(tempDir, "chunks");

  // Task 1: Prepare audio (download + probe + extract + optional chunking)
  await updateTaskStatus(db, payload.jobId, "prepare_audio", {
    status: "DOWNLOADING",
    progress: 10,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "DOWNLOADING",
    progress: 12,
    stageLabel: "Downloading source media",
  });

  await downloadAuthenticatedVideo({
    env,
    publicId: video.cloudinaryPublicId,
    deliveryType: video.deliveryType,
    format: video.format,
    destinationPath: sourcePath,
    signal,
  });

  await assertNotCancelled();
  const sourceProbe = await probeMediaFile(sourcePath);

  if (!sourceProbe.audioCodec) {
    throw new UnrecoverableError(
      "This video has no audio track to transcribe."
    );
  }

  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 26,
    stageLabel: "Extracting audio for speech-to-text",
  });

  const extracted = await extractAudioForTranscription(sourcePath, audioPath, signal);

  const chunks =
    extracted.fileSizeBytes > CHUNK_THRESHOLD_BYTES ||
    extracted.durationSeconds > CHUNK_DURATION_SECONDS
      ? await splitAudioIntoChunks(audioPath, chunkDir, CHUNK_DURATION_SECONDS, signal)
      : [
          {
            filePath: audioPath,
            offsetSeconds: 0,
            durationSeconds: extracted.durationSeconds,
            fileSizeBytes: extracted.fileSizeBytes,
          },
        ];

  await updateTaskStatus(db, payload.jobId, "prepare_audio", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  // Task 2: Transcribe each chunk via configured STT provider
  await updateTaskStatus(db, payload.jobId, "stt_transcribe", {
    status: "TRANSCRIBING",
    progress: 5,
  });

  const rawResults: RawChunkTranscript[] = [];
  let usedProvider: string = env.AI_STT_PROVIDER;
  let usedModel: string =
    env.AI_STT_PROVIDER === "groq" ? env.GROQ_STT_MODEL : env.OPENAI_TRANSCRIPTION_MODEL;

  for (let i = 0; i < chunks.length; i++) {
    await assertNotCancelled();
    const chunk = chunks[i]!;

    const sttPct = Math.round(((i) / chunks.length) * 100);
    await updateJobProgress(db, payload.jobId, {
      status: "TRANSCRIBING",
      progress: 35 + Math.round(sttPct * 0.45),
      stageLabel:
        chunks.length > 1
          ? `Transcribing segment ${i + 1}/${chunks.length} via ${env.AI_STT_PROVIDER}`
          : `Transcribing audio via ${env.AI_STT_PROVIDER}`,
    });

    const res = await transcribeAudioFile({
      env,
      filePath: chunk.filePath,
      language: languageHint,
    });

    usedProvider = res.provider;
    usedModel = res.model;

    rawResults.push({
      offsetSeconds: chunk.offsetSeconds,
      language: res.language,
      text: res.text,
      segments: res.segments,
    });
  }

  await updateTaskStatus(db, payload.jobId, "stt_transcribe", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  // Task 3: Merge & persist transcript + segments atomically
  await updateTaskStatus(db, payload.jobId, "persist_transcript", {
    status: "GENERATING_OUTPUTS",
    progress: 40,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 88,
    stageLabel: "Saving timestamped transcript",
  });

  const merged = mergeTranscriptChunks(rawResults);
  const durationMinutes = Math.max(
    0.01,
    Math.round(((extracted.durationSeconds || sourceProbe.durationSeconds) / 60) * 100) / 100
  );

  await db.$transaction(async (tx) => {
    const existingTranscript = await tx.transcript.findUnique({
      where: { videoId: video.id },
      select: { id: true },
    });

    let transcriptId: string;
    if (existingTranscript) {
      await tx.transcriptSegment.deleteMany({
        where: { transcriptId: existingTranscript.id },
      });
      const updated = await tx.transcript.update({
        where: { id: existingTranscript.id },
        data: {
          language: merged.language,
          provider: usedProvider,
          model: usedModel,
          fullText: merged.fullText,
          durationSeconds: extracted.durationSeconds || sourceProbe.durationSeconds,
          wordCount: merged.wordCount,
        },
      });
      transcriptId = updated.id;
    } else {
      const created = await tx.transcript.create({
        data: {
          videoId: video.id,
          language: merged.language,
          provider: usedProvider,
          model: usedModel,
          fullText: merged.fullText,
          durationSeconds: extracted.durationSeconds || sourceProbe.durationSeconds,
          wordCount: merged.wordCount,
        },
      });
      transcriptId = created.id;
    }

    if (merged.segments.length > 0) {
      await tx.transcriptSegment.createMany({
        data: merged.segments.map((seg) => ({
          transcriptId,
          sequence: seg.sequence,
          startTime: seg.startTime,
          endTime: seg.endTime,
          text: seg.text,
          speaker: seg.speaker,
        })),
      });
    }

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
            videoId: video.id,
            jobId: payload.jobId,
            metric: "TRANSCRIPTION_MINUTES",
            quantity: durationMinutes,
            creditsCharged: 0,
            idempotencyKey: `job:${payload.jobId}:transcription_minutes`,
            metadataJson: {
              provider: usedProvider,
              model: usedModel,
              wordCount: merged.wordCount,
              segmentCount: merged.segments.length,
              chunks: chunks.length,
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
        stageLabel: `Transcribed ${merged.segments.length} segments (${merged.wordCount} words)`,
        completedAt: new Date(),
        resultJson: {
          provider: usedProvider,
          model: usedModel,
          language: merged.language,
          wordCount: merged.wordCount,
          segmentCount: merged.segments.length,
          chunkCount: chunks.length,
        },
      },
    });
  });

  await updateTaskStatus(db, payload.jobId, "persist_transcript", {
    status: "COMPLETED",
    progress: 100,
  });
}
