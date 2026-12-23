import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { parseFfmpegProgressLine } from "./args";

export function buildClipCutArgs(
  inputPath: string,
  outputPath: string,
  startTimeSeconds: number,
  endTimeSeconds: number
): string[] {
  const start = Math.max(0, startTimeSeconds);
  const duration = Math.max(0.5, endTimeSeconds - start);

  return [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostats",
    "-ss",
    start.toFixed(3),
    "-i",
    inputPath,
    "-t",
    duration.toFixed(3),
    "-map",
    "0:v:0",
    "-map",
    "0:a?",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "22",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    "-progress",
    "pipe:1",
    outputPath,
  ];
}

export async function extractVideoClipFile(options: {
  inputPath: string;
  outputPath: string;
  startTimeSeconds: number;
  endTimeSeconds: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<{ outputBytes: number; processingMs: number }> {
  const duration = Math.max(0.5, options.endTimeSeconds - options.startTimeSeconds);
  const args = buildClipCutArgs(
    options.inputPath,
    options.outputPath,
    options.startTimeSeconds,
    options.endTimeSeconds
  );

  const startedAt = Date.now();

  await new Promise<void>((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    let buffer = "";
    let lastPct = -1;

    const onAbort = () => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 3_000).unref();
    };

    if (options.signal) {
      if (options.signal.aborted) onAbort();
      else options.signal.addEventListener("abort", onAbort, { once: true });
    }

    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const pct = parseFfmpegProgressLine(line, duration);
        if (pct !== null && pct > lastPct) {
          lastPct = pct;
          options.onProgress?.(pct);
        }
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 8_192) stderr = stderr.slice(-8_192);
    });

    child.on("error", (err) => {
      options.signal?.removeEventListener("abort", onAbort);
      reject(new Error(`Failed to execute ffmpeg: ${err.message}`));
    });

    child.on("close", (code) => {
      options.signal?.removeEventListener("abort", onAbort);
      if (options.signal?.aborted) {
        reject(new Error("JOB_CANCELLED"));
        return;
      }
      if (code !== 0) {
        reject(new Error(`FFmpeg clip cut exited with code ${code}: ${stderr.trim()}`));
        return;
      }
      options.onProgress?.(100);
      resolve();
    });
  });

  const stat = await fs.stat(options.outputPath);
  if (stat.size <= 0) {
    throw new Error("FFmpeg produced an empty clip file.");
  }

  return {
    outputBytes: stat.size,
    processingMs: Date.now() - startedAt,
  };
}
