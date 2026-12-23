import path from "node:path";
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import type { CreateJobPayload } from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { extractAudioForTranscription } from "../ffmpeg/audio";
import { probeMediaFile } from "../ffmpeg/probe";
import {
  downloadAuthenticatedVideo,
  uploadDerivedVideo,
} from "../storage/cloudinary";
import { updateJobProgress, updateTaskStatus } from "../services/job-store";

export async function runAudioExtractionProcessor(options: {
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

  const sourcePath = path.join(tempDir, "source.mp4");
  const audioPath = path.join(tempDir, "audio.mp3");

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
    publicId: video.cloudinaryPublicId,
    deliveryType: video.deliveryType,
    format: video.format,
    destinationPath: sourcePath,
    signal,
  });

  await updateTaskStatus(db, payload.jobId, "download_source", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  const sourceProbe = await probeMediaFile(sourcePath);
  if (!sourceProbe.audioCodec) {
    throw new UnrecoverableError("This video does not contain an audio track.");
  }

  await updateTaskStatus(db, payload.jobId, "ffmpeg_extract_audio", {
    status: "PROCESSING",
    progress: 30,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 45,
    stageLabel: "Extracting mono 16 kHz audio track",
  });

  const extracted = await extractAudioForTranscription(sourcePath, audioPath, signal);

  await updateTaskStatus(db, payload.jobId, "ffmpeg_extract_audio", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  await updateTaskStatus(db, payload.jobId, "upload_audio", {
    status: "GENERATING_OUTPUTS",
    progress: 30,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 78,
    stageLabel: "Uploading extracted audio to Cloudinary",
  });

  const uploaded = await uploadDerivedVideo({
    env,
    filePath: audioPath,
    workspaceId: payload.workspaceId,
    videoId: video.id,
    prefix: "audio",
  });

  await db.videoAsset.create({
    data: {
      videoId: video.id,
      jobId: payload.jobId,
      kind: "AUDIO",
      label: "Extracted Audio (MP3 64k)",
      cloudinaryPublicId: uploaded.publicId,
      cloudinaryAssetId: uploaded.assetId,
      deliveryType: "authenticated",
      mimeType: "audio/mpeg",
      format: uploaded.format ?? "mp3",
      fileSizeBytes: BigInt(uploaded.bytes || extracted.fileSizeBytes),
      audioCodec: "mp3",
    },
  });

  await updateTaskStatus(db, payload.jobId, "upload_audio", {
    status: "COMPLETED",
    progress: 100,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "COMPLETED",
    progress: 100,
    stageLabel: "Audio track extracted",
    completedAt: new Date(),
  });
}
