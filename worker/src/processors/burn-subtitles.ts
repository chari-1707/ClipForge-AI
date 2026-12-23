import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import {
  SubtitleCuesSchema,
  serializeToSrt,
  type CreateJobPayload,
} from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { parseFfmpegProgressLine } from "../ffmpeg/args";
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

export function escapeFfmpegFilterPath(filePath: string): string {
  return filePath
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'");
}

export async function runSubtitleBurnInProcessor(options: {
  db: PrismaClient;
  env: WorkerEnv;
  payload: CreateJobPayload;
  tempDir: string;
  signal: AbortSignal;
  assertNotCancelled: () => Promise<void>;
}): Promise<void> {
  const { db, env, payload, tempDir, signal, assertNotCancelled } = options;

  const language =
    typeof payload.config?.language === "string"
      ? payload.config.language.trim().toLowerCase()
      : "en";

  const video = await db.video.findFirst({
    where: { id: payload.videoId, workspaceId: payload.workspaceId },
  });
  if (!video) {
    throw new UnrecoverableError("Source video no longer exists in workspace.");
  }

  const subtitle = await db.subtitle.findFirst({
    where: { videoId: video.id, language },
    orderBy: { format: "asc" }, // prefers SRT
  });

  if (!subtitle) {
    throw new UnrecoverableError(
      `No subtitle track found for language "${language}". Generate subtitles first.`
    );
  }

  let srtContent = subtitle.content;
  if (subtitle.format !== "SRT") {
    const cues = SubtitleCuesSchema.parse(subtitle.segmentsJson);
    srtContent = serializeToSrt(cues);
  }

  const sourcePath = path.join(tempDir, "source.mp4");
  const srtPath = path.join(tempDir, "captions.srt");
  const outputPath = path.join(tempDir, "burned.mp4");

  await fs.writeFile(srtPath, srtContent, "utf8");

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

  await updateTaskStatus(db, payload.jobId, "ffmpeg_burn_subtitles", {
    status: "PROCESSING",
    progress: 5,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 25,
    stageLabel: `Burning ${subtitle.label} subtitles into video`,
  });

  const escapedSrt = escapeFfmpegFilterPath(srtPath);
  const style =
    "FontName=DejaVu Sans,FontSize=20,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=24";

  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostats",
    "-i",
    sourcePath,
    "-vf",
    `subtitles='${escapedSrt}':force_style='${style}'`,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "copy",
    "-movflags",
    "+faststart",
    "-progress",
    "pipe:1",
    outputPath,
  ];

  const startedAt = Date.now();
  const encodeAbort = new AbortController();
  const parentAbort = () => encodeAbort.abort();
  signal.addEventListener("abort", parentAbort, { once: true });

  const cancelPoll = setInterval(() => {
    void isJobCancelled(db, payload.jobId).then((cancelled) => {
      if (cancelled) encodeAbort.abort();
    });
  }, 3_000);

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
      let stderr = "";
      let buffer = "";
      let lastDbMs = 0;

      const onAbort = () => {
        child.kill("SIGTERM");
        setTimeout(() => child.kill("SIGKILL"), 3_000).unref();
      };
      encodeAbort.signal.addEventListener("abort", onAbort, { once: true });

      child.stdout.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const pct = parseFfmpegProgressLine(
            line,
            sourceProbe.durationSeconds || video.durationSeconds
          );
          if (pct !== null && Date.now() - lastDbMs > 1_500) {
            lastDbMs = Date.now();
            void updateJobProgress(db, payload.jobId, {
              status: "PROCESSING",
              progress: 25 + Math.round(pct * 0.55),
              stageLabel: `Burning ${subtitle.label} subtitles · ${pct}%`,
            });
          }
        }
      });

      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
        if (stderr.length > 8_192) stderr = stderr.slice(-8_192);
      });

      child.on("error", reject);
      child.on("close", (code) => {
        encodeAbort.signal.removeEventListener("abort", onAbort);
        if (encodeAbort.signal.aborted) {
          reject(new Error("JOB_CANCELLED"));
          return;
        }
        if (code !== 0) {
          reject(new Error(`FFmpeg burn-in failed (${code}): ${stderr.trim()}`));
          return;
        }
        resolve();
      });
    });
  } finally {
    clearInterval(cancelPoll);
    signal.removeEventListener("abort", parentAbort);
  }

  await updateTaskStatus(db, payload.jobId, "ffmpeg_burn_subtitles", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  await updateTaskStatus(db, payload.jobId, "upload_output", {
    status: "GENERATING_OUTPUTS",
    progress: 25,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 85,
    stageLabel: "Uploading subtitled MP4 to Cloudinary",
  });

  const outProbe = await probeMediaFile(outputPath);
  const uploaded = await uploadDerivedVideo({
    env,
    filePath: outputPath,
    workspaceId: payload.workspaceId,
    videoId: video.id,
    prefix: `subtitled-${language}`,
  });

  await db.videoAsset.create({
    data: {
      videoId: video.id,
      jobId: payload.jobId,
      kind: "BURNED_SUBTITLE_VIDEO",
      label: `Burned Captions (${subtitle.label})`,
      cloudinaryPublicId: uploaded.publicId,
      cloudinaryAssetId: uploaded.assetId,
      deliveryType: "authenticated",
      mimeType: "video/mp4",
      format: uploaded.format ?? "mp4",
      fileSizeBytes: BigInt(uploaded.bytes || outProbe.fileSizeBytes),
      width: outProbe.width ?? uploaded.width,
      height: outProbe.height ?? uploaded.height,
      videoCodec: outProbe.videoCodec ?? "h264",
      audioCodec: outProbe.audioCodec,
      processingMs: Date.now() - startedAt,
    },
  });

  await updateTaskStatus(db, payload.jobId, "upload_output", {
    status: "COMPLETED",
    progress: 100,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "COMPLETED",
    progress: 100,
    stageLabel: `Burned ${subtitle.label} captions into MP4`,
    completedAt: new Date(),
  });
}
