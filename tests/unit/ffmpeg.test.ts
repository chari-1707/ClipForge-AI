import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import { COMPRESSION_PRESETS } from "@clipforge/shared";
import {
  buildCompressionArgs,
  buildScaleFilter,
  parseFfmpegProgressLine,
  parseFrameRate,
} from "../../worker/src/ffmpeg/args";
import { probeMediaFile } from "../../worker/src/ffmpeg/probe";
import { compressVideoFile } from "../../worker/src/ffmpeg/compress";

function generateTestVideo(outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ffmpeg",
      [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc=duration=1:size=320x240:rate=24",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=1",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        outputPath,
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );
    let stderr = "";
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg synth failed (${code}): ${stderr}`));
    });
  });
}

describe("FFmpeg argument builders & parsers", () => {
  it("parses rational and decimal frame rates", () => {
    expect(parseFrameRate("30000/1001")).toBe(29.97);
    expect(parseFrameRate("24/1")).toBe(24);
    expect(parseFrameRate("0/0")).toBeNull();
    expect(parseFrameRate(null)).toBeNull();
  });

  it("builds aspect-preserving even scale filters without upscaling", () => {
    expect(buildScaleFilter(1920, 1080, 1280, 720)).toBe(
      "scale=trunc(iw/2)*2:trunc(ih/2)*2"
    );
    expect(buildScaleFilter(1280, 720, 1920, 1080)).toContain(
      "force_original_aspect_ratio=decrease"
    );
  });

  it("builds strict H.264/H.265 arg arrays with faststart and progress pipe", () => {
    const h264 = buildCompressionArgs(
      "/tmp/in.mp4",
      "/tmp/out.mp4",
      COMPRESSION_PRESETS.BALANCED
    );
    expect(h264).toContain("libx264");
    expect(h264).toContain("-crf");
    expect(h264).toContain("+faststart");
    expect(h264).toContain("pipe:1");
    expect(h264).not.toContain("hvc1");

    const h265 = buildCompressionArgs(
      "/tmp/in.mp4",
      "/tmp/out.mp4",
      COMPRESSION_PRESETS.MAXIMUM
    );
    expect(h265).toContain("libx265");
    expect(h265).toContain("hvc1");

    const bitrate = buildCompressionArgs("/tmp/in.mp4", "/tmp/out.mp4", {
      ...COMPRESSION_PRESETS.FAST,
      preset: "CUSTOM",
      targetVideoBitrateKbps: 1500,
      audioCodec: "copy",
    });
    expect(bitrate).toContain("1500k");
    expect(bitrate).toContain("copy");
    expect(bitrate).not.toContain("-crf");
  });

  it("parses real ffmpeg out_time_us progress lines", () => {
    expect(parseFfmpegProgressLine("out_time_us=5000000", 10)).toBe(50);
    expect(parseFfmpegProgressLine("out_time_us=12000000", 10)).toBe(99);
    expect(parseFfmpegProgressLine("frame=24", 10)).toBeNull();
  });
});

describe("real local FFprobe & FFmpeg execution", () => {
  it("probes a synthetic MP4 and compresses it cleanly", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "clipforge-m4-"));
    const inputPath = path.join(tempDir, "input.mp4");
    const outputPath = path.join(tempDir, "compressed.mp4");

    try {
      await generateTestVideo(inputPath);
      const probed = await probeMediaFile(inputPath);

      expect(probed.width).toBe(320);
      expect(probed.height).toBe(240);
      expect(probed.videoCodec).toBe("h264");
      expect(probed.audioCodec).toBe("aac");
      expect(probed.durationSeconds).toBeGreaterThan(0.8);
      expect(probed.fileSizeBytes).toBeGreaterThan(0);

      const progressMarks: number[] = [];
      const result = await compressVideoFile({
        inputPath,
        outputPath,
        settings: {
          ...COMPRESSION_PRESETS.FAST,
          crf: 30,
          encodingPreset: "ultrafast",
        },
        durationSeconds: probed.durationSeconds,
        sourceWidth: probed.width,
        sourceHeight: probed.height,
        onProgress: (p) => progressMarks.push(p),
      });

      expect(result.outputBytes).toBeGreaterThan(0);
      expect(progressMarks.at(-1)).toBe(100);

      const outProbe = await probeMediaFile(outputPath);
      expect(outProbe.width).toBe(320);
      expect(outProbe.height).toBe(240);
      expect(outProbe.videoCodec).toBe("h264");
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }, 30_000);
});
