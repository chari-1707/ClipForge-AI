import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  extractAudioForTranscription,
  mergeTranscriptChunks,
  splitAudioIntoChunks,
} from "../../worker/src/ffmpeg/audio";

function generateAudioVideo(outputPath: string): Promise<void> {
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
        "testsrc=duration=3:size=160x120:rate=15",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=3",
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

describe("transcript chunk merging", () => {
  it("merges multi-chunk segments with exact offsets and preserves order", () => {
    const merged = mergeTranscriptChunks([
      {
        offsetSeconds: 0,
        language: "en",
        text: "Hello world. Second line.",
        segments: [
          { startTime: 0.2, endTime: 1.5, text: " Hello world. ", speaker: "S1" },
          { startTime: 1.6, endTime: 2.8, text: "   " }, // blank ignored
          { startTime: 3.0, endTime: 4.5, text: "Second line.", speaker: "S2" },
        ],
      },
      {
        offsetSeconds: 10.25,
        language: "en",
        text: "Third line.",
        segments: [
          { startTime: 0.5, endTime: 2.0, text: "Third line." },
        ],
      },
    ]);

    expect(merged.language).toBe("en");
    expect(merged.segments).toHaveLength(3);
    expect(merged.segments[0]).toEqual({
      sequence: 1,
      startTime: 0.2,
      endTime: 1.5,
      text: "Hello world.",
      speaker: "S1",
    });
    expect(merged.segments[2]).toEqual({
      sequence: 3,
      startTime: 10.75,
      endTime: 12.25,
      text: "Third line.",
      speaker: null,
    });
    expect(merged.fullText).toBe("Hello world. Second line. Third line.");
    expect(merged.wordCount).toBe(6);
  });

  it("handles fallback when provider returns plain text without segments", () => {
    const merged = mergeTranscriptChunks([
      { offsetSeconds: 5, text: "Plain text chunk", segments: [] },
    ]);
    expect(merged.segments).toHaveLength(1);
    expect(merged.segments[0]?.startTime).toBe(5);
    expect(merged.wordCount).toBe(3);
  });
});

describe("real local FFmpeg audio extraction & chunk splitting", () => {
  it("extracts mono 16kHz MP3 and splits into offset-verified chunks", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "clipforge-m5-"));
    const videoPath = path.join(tempDir, "source.mp4");
    const audioPath = path.join(tempDir, "audio.mp3");
    const chunkDir = path.join(tempDir, "chunks");

    try {
      await generateAudioVideo(videoPath);
      const extracted = await extractAudioForTranscription(videoPath, audioPath);

      expect(extracted.fileSizeBytes).toBeGreaterThan(0);
      expect(extracted.durationSeconds).toBeGreaterThan(2.5);

      const chunks = await splitAudioIntoChunks(audioPath, chunkDir, 1);
      expect(chunks.length).toBeGreaterThanOrEqual(2);
      expect(chunks[0]?.offsetSeconds).toBe(0);
      expect((chunks[1]?.offsetSeconds ?? 0)).toBeGreaterThan(0);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }, 30_000);
});
