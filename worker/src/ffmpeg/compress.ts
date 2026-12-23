import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import type { CompressionSettings } from "@clipforge/shared";
import { buildCompressionArgs, parseFfmpegProgressLine } from "./args";

export interface CompressOptions {
  inputPath: string;
  outputPath: string;
  settings: CompressionSettings;
  durationSeconds: number;
  sourceWidth?: number | null;
  sourceHeight?: number | null;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface CompressResult {
  outputBytes: number;
  processingMs: number;
  ffmpegArgs: string[];
}

export async function compressVideoFile(
  options: CompressOptions
): Promise<CompressResult> {
  const args = buildCompressionArgs(
    options.inputPath,
    options.outputPath,
    options.settings,
    { width: options.sourceWidth, height: options.sourceHeight }
  );

  const startedAt = Date.now();

  await new Promise<void>((resolve, reject) => {
    const child = spawn("ffmpeg", args, {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderr = "";
    let stdoutBuffer = "";
    let lastReported = -1;

    const onAbort = () => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 3_000).unref();
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
      } else {
        options.signal.addEventListener("abort", onAbort, { once: true });
      }
    }

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBuffer += chunk.toString("utf8");
      const lines = stdoutBuffer.split("\n");
      stdoutBuffer = lines.pop() ?? "";

      for (const line of lines) {
        const pct = parseFfmpegProgressLine(line, options.durationSeconds);
        if (pct !== null && pct > lastReported) {
          lastReported = pct;
          options.onProgress?.(pct);
        }
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 8_192) {
        stderr = stderr.slice(-8_192);
      }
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
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.trim()}`));
        return;
      }
      options.onProgress?.(100);
      resolve();
    });
  });

  const stat = await fs.stat(options.outputPath);
  if (stat.size <= 0) {
    throw new Error("FFmpeg produced an empty output file.");
  }

  return {
    outputBytes: stat.size,
    processingMs: Date.now() - startedAt,
    ffmpegArgs: args,
  };
}
