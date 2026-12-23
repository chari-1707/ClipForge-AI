import path from "node:path";
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import type { CreateJobPayload } from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { probeMediaFile } from "../ffmpeg/probe";
import { downloadAuthenticatedVideo } from "../storage/cloudinary";
import { updateJobProgress, updateTaskStatus } from "../services/job-store";

export async function runMetadataExtractionProcessor(options: {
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

  // Task 1: Download source
  await updateTaskStatus(db, payload.jobId, "download_source", {
    status: "DOWNLOADING",
    progress: 10,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "DOWNLOADING",
    progress: 15,
    stageLabel: "Downloading source media from Cloudinary",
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

  // Task 2: FFprobe inspect
  await updateTaskStatus(db, payload.jobId, "ffprobe_inspect", {
    status: "PROCESSING",
    progress: 25,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 55,
    stageLabel: "Inspecting container and streams with FFprobe",
  });

  const probed = await probeMediaFile(sourcePath);

  await updateTaskStatus(db, payload.jobId, "ffprobe_inspect", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  // Task 3: Persist verified metadata
  await updateTaskStatus(db, payload.jobId, "persist_metadata", {
    status: "PROCESSING",
    progress: 50,
  });

  await db.video.update({
    where: { id: video.id },
    data: {
      format: probed.format ?? video.format,
      fileSizeBytes: BigInt(probed.fileSizeBytes),
      durationSeconds: probed.durationSeconds || video.durationSeconds,
      width: probed.width ?? video.width,
      height: probed.height ?? video.height,
      fps: probed.fps ?? video.fps,
      videoCodec: probed.videoCodec ?? video.videoCodec,
      audioCodec: probed.audioCodec ?? video.audioCodec,
      bitrateKbps: probed.bitrateKbps ?? video.bitrateKbps,
      metadataVerified: true,
    },
  });

  await updateTaskStatus(db, payload.jobId, "persist_metadata", {
    status: "COMPLETED",
    progress: 100,
  });

  await updateJobProgress(db, payload.jobId, {
    status: "COMPLETED",
    progress: 100,
    stageLabel: "Metadata verified via FFprobe",
    completedAt: new Date(),
  });
}
