import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CreateClipRequestSchema, clampHighlightWindow } from "@clipforge/shared";
import { buildClipCutArgs, extractVideoClipFile } from "../../worker/src/ffmpeg/clip";
import { probeMediaFile } from "../../worker/src/ffmpeg/probe";

function generateFourSecondVideo(outputPath: string): Promise<void> {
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
        "testsrc=duration=4:size=240x160:rate=20",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=4",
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

describe("highlight & clip contracts", () => {
  it("clamps highlight windows safely inside video bounds", () => {
    expect(clampHighlightWindow(-5, 30, 120)).toEqual({ startTime: 0, endTime: 30 });
    expect(clampHighlightWindow(100, 180, 120)).toEqual({ startTime: 100, endTime: 120 });
    expect(clampHighlightWindow(119, 125, 120)).toBeNull();
  });

  it("validates CreateClipRequestSchema strictly", () => {
    expect(
      CreateClipRequestSchema.parse({
        title: "Key insight",
        startTime: 10,
        endTime: 40,
      }).title
    ).toBe("Key insight");

    expect(() =>
      CreateClipRequestSchema.parse({ title: "Too short", startTime: 10, endTime: 11 })
    ).toThrow();
    expect(() =>
      CreateClipRequestSchema.parse({ title: "Reversed", startTime: 30, endTime: 10 })
    ).toThrow();
  });

  it("builds strict FFmpeg clip cutting args", () => {
    const args = buildClipCutArgs("/tmp/in.mp4", "/tmp/clip.mp4", 12.5, 42.5);
    expect(args).toContain("-ss");
    expect(args).toContain("12.500");
    expect(args).toContain("-t");
    expect(args).toContain("30.000");
    expect(args).toContain("+faststart");
  });
});

describe("real local FFmpeg clip extraction", () => {
  it("slices a 1.5s MP4 clip accurately from a 4s source", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "clipforge-m8-"));
    const sourcePath = path.join(tempDir, "source.mp4");
    const clipPath = path.join(tempDir, "clip.mp4");

    try {
      await generateFourSecondVideo(sourcePath);
      const res = await extractVideoClipFile({
        inputPath: sourcePath,
        outputPath: clipPath,
        startTimeSeconds: 1.0,
        endTimeSeconds: 2.5,
      });

      expect(res.outputBytes).toBeGreaterThan(0);
      const probe = await probeMediaFile(clipPath);
      expect(probe.durationSeconds).toBeGreaterThan(1.3);
      expect(probe.durationSeconds).toBeLessThan(1.8);
      expect(probe.videoCodec).toBe("h264");
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }, 30_000);
});
