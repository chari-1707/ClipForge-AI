import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { probeMediaFile } from "./probe";

export interface AudioChunk {
  filePath: string;
  offsetSeconds: number;
  durationSeconds: number;
  fileSizeBytes: number;
}

export interface NormalizedTranscriptSegment {
  sequence: number;
  startTime: number;
  endTime: number;
  text: string;
  speaker: string | null;
}

export interface RawChunkTranscript {
  offsetSeconds: number;
  language?: string | null;
  text: string;
  segments: Array<{
    startTime: number;
    endTime: number;
    text: string;
    speaker?: string | null;
  }>;
}

function runFfmpeg(args: string[], signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, {
      stdio: ["ignore", "ignore", "pipe"],
    });

    let stderr = "";
    const onAbort = () => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 3_000).unref();
    };

    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 8_192) stderr = stderr.slice(-8_192);
    });

    child.on("error", (err) => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error(`Failed to execute ffmpeg: ${err.message}`));
    });

    child.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) {
        reject(new Error("JOB_CANCELLED"));
        return;
      }
      if (code !== 0) {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.trim()}`));
        return;
      }
      resolve();
    });
  });
}

/**
 * Extracts a mono 16 kHz 64 kbps MP3 optimized for speech-to-text APIs.
 * (~0.48 MB/min -> a 40-minute video is under 20 MB.)
 */
export async function extractAudioForTranscription(
  inputPath: string,
  outputPath: string,
  signal?: AbortSignal
): Promise<{ fileSizeBytes: number; durationSeconds: number }> {
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    inputPath,
    "-vn",
    "-ac",
    "1",
    "-ar",
    "16000",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "64k",
    outputPath,
  ];

  await runFfmpeg(args, signal);
  const probed = await probeMediaFile(outputPath);

  if (probed.fileSizeBytes <= 0) {
    throw new Error("Audio extraction produced an empty file.");
  }

  return {
    fileSizeBytes: probed.fileSizeBytes,
    durationSeconds: probed.durationSeconds,
  };
}

/**
 * Splits audio into sequential MP3 chunks with verified FFprobe cumulative offsets
 * so merged transcript timestamps never drift and no segment is discarded.
 */
export async function splitAudioIntoChunks(
  audioPath: string,
  chunkDir: string,
  chunkDurationSeconds = 600,
  signal?: AbortSignal
): Promise<AudioChunk[]> {
  await fs.mkdir(chunkDir, { recursive: true });
  const pattern = path.join(chunkDir, "chunk_%03d.mp3");

  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    audioPath,
    "-f",
    "segment",
    "-segment_time",
    String(Math.max(1, Math.floor(chunkDurationSeconds))),
    "-reset_timestamps",
    "1",
    "-c",
    "copy",
    pattern,
  ];

  await runFfmpeg(args, signal);

  const files = (await fs.readdir(chunkDir))
    .filter((f) => f.startsWith("chunk_") && f.endsWith(".mp3"))
    .sort();

  const chunks: AudioChunk[] = [];
  let cumulativeOffset = 0;

  for (const filename of files) {
    const filePath = path.join(chunkDir, filename);
    const probed = await probeMediaFile(filePath);
    chunks.push({
      filePath,
      offsetSeconds: Math.round(cumulativeOffset * 1000) / 1000,
      durationSeconds: probed.durationSeconds,
      fileSizeBytes: probed.fileSizeBytes,
    });
    cumulativeOffset += probed.durationSeconds;
  }

  return chunks;
}

/**
 * Merges timestamped chunk transcripts into a single continuous transcript.
 * Shifts each segment by its chunk's FFprobe-measured offset and preserves ordering.
 */
export function mergeTranscriptChunks(chunks: RawChunkTranscript[]): {
  language: string;
  fullText: string;
  wordCount: number;
  segments: NormalizedTranscriptSegment[];
} {
  const segments: NormalizedTranscriptSegment[] = [];
  const textParts: string[] = [];
  let detectedLanguage: string | null = null;

  for (const chunk of chunks) {
    if (!detectedLanguage && chunk.language) {
      detectedLanguage = chunk.language;
    }

    const offset = Number.isFinite(chunk.offsetSeconds) ? chunk.offsetSeconds : 0;

    if (chunk.segments.length > 0) {
      for (const seg of chunk.segments) {
        const cleaned = seg.text.trim();
        if (!cleaned) continue;

        const startTime = Math.max(0, Math.round((seg.startTime + offset) * 1000) / 1000);
        const endTime = Math.max(
          startTime,
          Math.round((seg.endTime + offset) * 1000) / 1000
        );

        segments.push({
          sequence: segments.length + 1,
          startTime,
          endTime,
          text: cleaned,
          speaker: seg.speaker?.trim() || null,
        });
        textParts.push(cleaned);
      }
    } else if (chunk.text.trim().length > 0) {
      const cleaned = chunk.text.trim();
      segments.push({
        sequence: segments.length + 1,
        startTime: Math.max(0, Math.round(offset * 1000) / 1000),
        endTime: Math.max(0, Math.round(offset * 1000) / 1000),
        text: cleaned,
        speaker: null,
      });
      textParts.push(cleaned);
    }
  }

  const fullText = textParts.join(" ").replace(/\s+/g, " ").trim();
  const wordCount = fullText ? fullText.split(/\s+/).length : 0;

  return {
    language: detectedLanguage ?? "en",
    fullText,
    wordCount,
    segments,
  };
}
