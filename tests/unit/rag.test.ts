import { describe, expect, it } from "vitest";
import {
  VideoSummaryOutputSchema,
  chunkTranscriptSegments,
  filterGroundedCitations,
  formatVectorLiteral,
} from "@clipforge/shared";

describe("RAG chunking & vector grounding helpers", () => {
  it("chunks transcript segments into overlapping timestamped windows", () => {
    const segments = [
      { sequence: 1, startTime: 0, endTime: 18, text: "First section discussing uploads." },
      { sequence: 2, startTime: 18, endTime: 36, text: "Second section discussing queues." },
      { sequence: 3, startTime: 36, endTime: 58, text: "Third section discussing FFmpeg compression." },
      { sequence: 4, startTime: 58, endTime: 75, text: "Fourth section discussing pgvector retrieval." },
    ];

    const chunks = chunkTranscriptSegments(segments, 40, 1600, 1);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]?.startTime).toBe(0);
    expect(chunks[0]?.endTime).toBe(36);
    expect(chunks[0]?.tokenCount).toBeGreaterThan(0);
    // Single-segment overlap means chunk 1 starts at segment 2 (18s)
    expect(chunks[1]?.startTime).toBe(18);
  });

  it("formats pgvector literals safely and rejects non-finite numbers", () => {
    expect(formatVectorLiteral([0.5, -0.25, 1])).toBe("[0.500000,-0.250000,1.000000]");
    expect(() => formatVectorLiteral([])).toThrow();
    expect(() => formatVectorLiteral([0.1, Number.NaN])).toThrow();
    expect(() => formatVectorLiteral([Number.POSITIVE_INFINITY])).toThrow();
  });

  it("filters out invented LLM citations not present in retrieved chunks", () => {
    const retrieved = [
      { chunkIndex: 0, startTime: 0, endTime: 30, content: "Uploads use Cloudinary signed tickets." },
      { chunkIndex: 2, startTime: 55, endTime: 90, content: "BullMQ runs FFmpeg asynchronously." },
    ];

    const filtered = filterGroundedCitations(
      [
        { chunkIndex: 2, startTime: 999, endTime: 1000, excerpt: "BullMQ runs FFmpeg" }, // timestamp normalized from real chunk!
        { chunkIndex: 7, startTime: 120, endTime: 150, excerpt: "Invented halluncination" }, // dropped!
      ],
      retrieved
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.chunkIndex).toBe(2);
    expect(filtered[0]?.startTime).toBe(55);
    expect(filtered[0]?.endTime).toBe(90);
  });

  it("validates VideoSummaryOutputSchema structure", () => {
    const summary = VideoSummaryOutputSchema.parse({
      shortSummary: "A concise overview of the ClipForge AI architecture.",
      detailedSummary: "This video explains direct Cloudinary uploads, BullMQ processing, FFmpeg compression, and pgvector RAG.",
      keyTakeaways: ["Use direct uploads", "Run FFmpeg outside serverless"],
      topics: ["Architecture", "FFmpeg"],
      chapters: [{ title: "Intro", startTime: 0, summary: "Overview of goals." }],
      discussionPoints: ["Serverless timeouts"],
    });
    expect(summary.chapters).toHaveLength(1);
  });
});
