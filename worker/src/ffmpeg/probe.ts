import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { parseFrameRate } from "./args";

export interface ProbeResult {
  format: string | null;
  fileSizeBytes: number;
  durationSeconds: number;
  bitrateKbps: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
}

interface RawFfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  r_frame_rate?: string;
}

interface RawFfprobeOutput {
  format?: {
    format_name?: string;
    duration?: string;
    size?: string;
    bit_rate?: string;
  };
  streams?: RawFfprobeStream[];
}

export async function probeMediaFile(filePath: string): Promise<ProbeResult> {
  const stat = await fs.stat(filePath);

  const rawJson = await new Promise<string>((resolve, reject) => {
    const args = [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      filePath,
    ];

    const child = spawn("ffprobe", args, {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFprobe timed out while inspecting media file."));
    }, 30_000);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to execute ffprobe: ${err.message}`));
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`FFprobe exited with code ${code}: ${stderr.trim()}`));
        return;
      }
      resolve(stdout);
    });
  });

  const parsed = JSON.parse(rawJson) as RawFfprobeOutput;
  const videoStream = parsed.streams?.find((s) => s.codec_type === "video");
  const audioStream = parsed.streams?.find((s) => s.codec_type === "audio");

  const duration = Number(parsed.format?.duration ?? 0);
  const bitRate = Number(parsed.format?.bit_rate ?? 0);
  const formatName = parsed.format?.format_name?.split(",")[0]?.trim() ?? null;

  return {
    format: formatName,
    fileSizeBytes: stat.size,
    durationSeconds: Number.isFinite(duration) && duration >= 0 ? Math.round(duration * 1000) / 1000 : 0,
    bitrateKbps: Number.isFinite(bitRate) && bitRate > 0 ? Math.round(bitRate / 1000) : null,
    width: typeof videoStream?.width === "number" ? videoStream.width : null,
    height: typeof videoStream?.height === "number" ? videoStream.height : null,
    fps: parseFrameRate(videoStream?.avg_frame_rate ?? videoStream?.r_frame_rate),
    videoCodec: videoStream?.codec_name ?? null,
    audioCodec: audioStream?.codec_name ?? null,
  };
}
