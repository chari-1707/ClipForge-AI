import { describe, expect, it } from "vitest";
import {
  COMPRESSION_PRESETS,
  CompressionSettingsSchema,
  calculateCompressionSavings,
  canTransitionJobStatus,
  formatBytes,
  formatDuration,
  formatTimecode,
  getQueueForJobType,
  l2Normalize,
  slugifyWorkspaceName,
} from "@clipforge/shared";

describe("shared utilities & contracts", () => {
  it("formats byte sizes consistently", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024 * 1024 * 2.5)).toBe("2.5 MB");
    expect(formatBytes(BigInt(104_857_600), 0)).toBe("100 MB");
  });

  it("formats duration and studio timecodes", () => {
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(3661)).toBe("01:01:01");
    expect(formatTimecode(83.45)).toBe("00:01:23.45");
  });

  it("calculates measured compression savings accurately", () => {
    expect(calculateCompressionSavings(100, 35)).toBe(65);
    expect(calculateCompressionSavings(100, 120)).toBe(-20);
    expect(calculateCompressionSavings(0, 50)).toBe(0);
  });

  it("validates compression presets and rejects invalid CRF", () => {
    expect(CompressionSettingsSchema.parse(COMPRESSION_PRESETS.BALANCED).videoCodec).toBe("libx264");
    expect(CompressionSettingsSchema.parse(COMPRESSION_PRESETS.MAXIMUM).videoCodec).toBe("libx265");
    expect(() => CompressionSettingsSchema.parse({ crf: 55 })).toThrow();
  });

  it("enforces valid job status transitions", () => {
    expect(canTransitionJobStatus("QUEUED", "DOWNLOADING")).toBe(true);
    expect(canTransitionJobStatus("COMPRESSING", "COMPLETED")).toBe(true);
    expect(canTransitionJobStatus("COMPLETED", "PROCESSING")).toBe(false);
    expect(canTransitionJobStatus("FAILED", "QUEUED")).toBe(true);
  });

  it("routes job types to the right resource-profile queue", () => {
    expect(getQueueForJobType("METADATA_EXTRACTION")).toBe("media-probe");
    expect(getQueueForJobType("COMPRESSION")).toBe("video-ffmpeg");
    expect(getQueueForJobType("TRANSCRIPTION")).toBe("ai-pipeline");
    expect(getQueueForJobType("CLIP_EXTRACTION")).toBe("video-clips");
  });

  it("L2-normalizes embedding vectors safely", () => {
    const vec = l2Normalize([3, 4]);
    expect(vec[0]).toBeCloseTo(0.6);
    expect(vec[1]).toBeCloseTo(0.8);
    expect(l2Normalize([0, 0])).toEqual([0, 0]);
  });

  it("slugifies workspace names safely", () => {
    expect(slugifyWorkspaceName("  My Video Studio!! ")).toBe("my-video-studio");
  });
});
