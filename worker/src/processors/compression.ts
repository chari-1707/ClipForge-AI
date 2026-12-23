import path from "node:path";
import { UnrecoverableError } from "bullmq";
import type { Prisma, PrismaClient } from "@clipforge/db/node";
import {
  COMPRESSION_PRESETS,
  CompressionSettingsSchema,
  calculateCompressionSavings,
  type CreateJobPayload,
} from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { compressVideoFile } from "../ffmpeg/compress";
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

export async function runCompressionProcessor(options: {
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

  // Merge preset defaults safely with user overrides
  const rawConfig = payload.config ?? {};
  const presetKey =
    rawConfig.preset === "FAST" ||
    rawConfig.preset === "BALANCED" ||
    rawConfig.preset === "MAXIMUM"
      ? rawConfig.preset
      : null;

  const baseSettings = presetKey ? COMPRESSION_PRESETS[presetKey] : {};
  const settings = CompressionSettingsSchema.parse({
    ...baseSettings,
    ...rawConfig,
  });

  const sourcePath = path.join(tempDir, "source.mp4");
  const outputPath = path.join(tempDir, "compressed.mp4");

  // 1. Download source video
  await updateTaskStatus(db, payload.jobId, "download_source", {
    status: "DOWNLOADING",
    progress: 10,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "DOWNLOADING",
    progress: 10,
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

  // Probe source so progress % and scale filters use verified dimensions/duration
  const sourceProbe = await probeMediaFile(sourcePath);

  // 2. Encode via FFmpeg with cooperative cancellation polling + throttled progress updates
  await updateTaskStatus(db, payload.jobId, "ffmpeg_encode", {
    status: "COMPRESSING",
    progress: 0,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "COMPRESSING",
    progress: 20,
    stageLabel: `Encoding ${settings.videoCodec === "libx265" ? "H.265" : "H.264"} (${settings.preset}, CRF ${settings.crf})`,
  });

  const encodeAbort = new AbortController();
  const parentAbort = () => encodeAbort.abort();
  signal.addEventListener("abort", parentAbort, { once: true });

  const cancelPoll = setInterval(() => {
    void isJobCancelled(db, payload.jobId).then((cancelled) => {
      if (cancelled) encodeAbort.abort();
    });
  }, 3_000);

  let lastDbUpdateMs = 0;
  let result;
  try {
    result = await compressVideoFile({
      inputPath: sourcePath,
      outputPath,
      settings,
      durationSeconds: sourceProbe.durationSeconds || video.durationSeconds,
      sourceWidth: sourceProbe.width ?? video.width,
      sourceHeight: sourceProbe.height ?? video.height,
      signal: encodeAbort.signal,
      onProgress: (pct) => {
        const now = Date.now();
        if (pct < 100 && now - lastDbUpdateMs < 1_500) return;
        lastDbUpdateMs = now;
        const overall = Math.min(82, 20 + Math.round(pct * 0.62));
        void updateJobProgress(db, payload.jobId, {
          status: "COMPRESSING",
          progress: overall,
          stageLabel: `Encoding ${settings.videoCodec === "libx265" ? "H.265" : "H.264"} · ${pct}%`,
        });
        void updateTaskStatus(db, payload.jobId, "ffmpeg_encode", {
          status: pct >= 100 ? "COMPLETED" : "COMPRESSING",
          progress: pct,
        });
      },
    });
  } finally {
    clearInterval(cancelPoll);
    signal.removeEventListener("abort", parentAbort);
  }

  await assertNotCancelled();

  const outputProbe = await probeMediaFile(outputPath);

  // 3. Upload compressed asset to Cloudinary
  await updateTaskStatus(db, payload.jobId, "upload_output", {
    status: "GENERATING_OUTPUTS",
    progress: 20,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 86,
    stageLabel: "Uploading compressed video to Cloudinary",
  });

  const uploaded = await uploadDerivedVideo({
    env,
    filePath: outputPath,
    workspaceId: payload.workspaceId,
    videoId: video.id,
    prefix: `compressed-${settings.preset.toLowerCase()}`,
  });

  await updateTaskStatus(db, payload.jobId, "upload_output", {
    status: "COMPLETED",
    progress: 100,
  });

  // 4. Persist asset metrics, workspace counters, and idempotent usage record
  await updateTaskStatus(db, payload.jobId, "persist_metrics", {
    status: "GENERATING_OUTPUTS",
    progress: 50,
  });

  const originalBytes = sourceProbe.fileSizeBytes || Number(video.fileSizeBytes);
  const compressedBytes = uploaded.bytes || result.outputBytes;
  const savingsPercent = calculateCompressionSavings(originalBytes, compressedBytes);
  const processingSeconds = Math.max(1, Math.round(result.processingMs / 1000));
  const label = `${settings.preset} (${settings.videoCodec === "libx265" ? "H.265" : "H.264"} · CRF ${settings.crf})`;

  await db.$transaction(async (tx) => {
    const asset = await tx.videoAsset.create({
      data: {
        videoId: video.id,
        jobId: payload.jobId,
        kind: "COMPRESSED",
        label,
        cloudinaryPublicId: uploaded.publicId,
        cloudinaryAssetId: uploaded.assetId,
        deliveryType: "authenticated",
        mimeType: "video/mp4",
        format: uploaded.format ?? "mp4",
        fileSizeBytes: BigInt(compressedBytes),
        width: outputProbe.width ?? uploaded.width,
        height: outputProbe.height ?? uploaded.height,
        videoCodec: outputProbe.videoCodec ?? settings.videoCodec,
        audioCodec: outputProbe.audioCodec ?? settings.audioCodec,
        crf: settings.crf,
        encodingPreset: settings.encodingPreset,
        savingsPercent,
        processingMs: result.processingMs,
        settingsJson: settings as unknown as Prisma.InputJsonValue,
      },
    });

    await tx.video.update({
      where: { id: video.id },
      data: {
        status: "READY",
        metadataVerified: true,
        durationSeconds: sourceProbe.durationSeconds || video.durationSeconds,
        width: sourceProbe.width ?? video.width,
        height: sourceProbe.height ?? video.height,
        fps: sourceProbe.fps ?? video.fps,
        videoCodec: sourceProbe.videoCodec ?? video.videoCodec,
        audioCodec: sourceProbe.audioCodec ?? video.audioCodec,
        bitrateKbps: sourceProbe.bitrateKbps ?? video.bitrateKbps,
      },
    });

    await tx.workspace.update({
      where: { id: payload.workspaceId },
      data: {
        storageUsedBytes: { increment: BigInt(compressedBytes) },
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
            videoId: video.id,
            jobId: payload.jobId,
            metric: "PROCESSING_MINUTES",
            quantity: Math.round((processingSeconds / 60) * 100) / 100,
            creditsCharged: 0,
            idempotencyKey: `job:${payload.jobId}:processing_minutes`,
            metadataJson: {
              preset: settings.preset,
              originalBytes,
              compressedBytes,
              savingsPercent,
              assetId: asset.id,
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
        stageLabel: `Complete · saved ${savingsPercent}%`,
        completedAt: new Date(),
        resultJson: {
          assetId: asset.id,
          originalBytes,
          compressedBytes,
          savingsPercent,
          processingMs: result.processingMs,
        } as Prisma.InputJsonValue,
      },
    });
  });

  await updateTaskStatus(db, payload.jobId, "persist_metrics", {
    status: "COMPLETED",
    progress: 100,
  });
}
