import { describe, expect, it } from "vitest";
import {
  SubtitleCuesSchema,
  batchSubtitleCues,
  formatSrtTimestamp,
  formatVttTimestamp,
  serializeToSrt,
  serializeToVtt,
} from "@clipforge/shared";
import { escapeFfmpegFilterPath } from "../../worker/src/processors/burn-subtitles";

describe("subtitle serialization & validation", () => {
  it("formats SRT and VTT timestamps accurately", () => {
    expect(formatSrtTimestamp(83.45)).toBe("00:01:23,450");
    expect(formatVttTimestamp(83.45)).toBe("00:01:23.450");
    expect(formatSrtTimestamp(3661.007)).toBe("01:01:01,007");
  });

  it("serializes cues into valid SRT and WebVTT formats", () => {
    const cues = [
      { sequence: 2, startTime: 5, endTime: 8.5, text: "Second line", speaker: null },
      { sequence: 1, startTime: 0.5, endTime: 4, text: "First line", speaker: "S1" },
    ];

    const srt = serializeToSrt(cues);
    expect(srt).toContain("1\n00:00:00,500 --> 00:00:04,000\nS1: First line");
    expect(srt).toContain("2\n00:00:05,000 --> 00:00:08,500\nSecond line");

    const vtt = serializeToVtt(cues);
    expect(vtt.startsWith("WEBVTT\n\n")).toBe(true);
    expect(vtt).toContain("<v S1>First line");
    expect(vtt).toContain("00:00:05.000 --> 00:00:08.500");
  });

  it("rejects cues where endTime precedes startTime", () => {
    expect(() =>
      SubtitleCuesSchema.parse([
        { sequence: 1, startTime: 10, endTime: 5, text: "Invalid timing" },
      ])
    ).toThrow();
  });

  it("batches cues while preserving exact order", () => {
    const items = Array.from({ length: 6 }, (_, i) => i + 1);
    expect(batchSubtitleCues(items, 2)).toEqual([
      [1, 2],
      [3, 4],
      [5, 6],
    ]);
  });

  it("escapes FFmpeg subtitle filter paths safely", () => {
    expect(escapeFfmpegFilterPath("/tmp/it's:a\\file.srt")).toBe(
      "/tmp/it\\'s\\:a\\\\file.srt"
    );
  });
});
