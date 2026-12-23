import { z } from "zod";

export interface RawSegmentForChunking {
  sequence: number;
  startTime: number;
  endTime: number;
  text: string;
}

export interface SemanticTranscriptChunk {
  chunkIndex: number;
  startTime: number;
  endTime: number;
  content: string;
  tokenCount: number;
}

export function estimateTokenCount(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words * 1.3));
}

/**
 * Groups timestamped transcript segments into meaningful ~30-60s semantic windows
 * while preserving exact start/end boundaries and optional single-segment overlap.
 */
export function chunkTranscriptSegments(
  segments: ReadonlyArray<RawSegmentForChunking>,
  targetDurationSeconds = 45,
  maxChars = 1600,
  overlapSegments = 1
): SemanticTranscriptChunk[] {
  const ordered = segments
    .filter((s) => s.text.trim().length > 0)
    .slice()
    .sort((a, b) => a.startTime - b.startTime || a.sequence - b.sequence);

  if (ordered.length === 0) return [];

  const chunks: SemanticTranscriptChunk[] = [];
  let cursor = 0;

  while (cursor < ordered.length) {
    const window: RawSegmentForChunking[] = [];
    const windowStart = ordered[cursor]!.startTime;
    let charLen = 0;

    while (cursor < ordered.length) {
      const seg = ordered[cursor]!;
      const segText = seg.text.trim();
      const projectedDuration = seg.endTime - windowStart;
      const projectedChars = charLen + segText.length + 1;

      if (
        window.length > 0 &&
        (projectedDuration > targetDurationSeconds || projectedChars > maxChars)
      ) {
        break;
      }

      window.push(seg);
      charLen = projectedChars;
      cursor++;
    }

    const content = window.map((s) => s.text.trim()).join(" ").trim();
    const startTime = window[0]!.startTime;
    const endTime = Math.max(startTime, window[window.length - 1]!.endTime);

    chunks.push({
      chunkIndex: chunks.length,
      startTime: Math.round(startTime * 1000) / 1000,
      endTime: Math.round(endTime * 1000) / 1000,
      content,
      tokenCount: estimateTokenCount(content),
    });

    // Apply overlap only if more segments remain and window is large enough to advance
    if (cursor < ordered.length && overlapSegments > 0 && window.length > overlapSegments) {
      cursor -= overlapSegments;
    }
  }

  return chunks;
}

/**
 * Formats a numeric vector as a safe pgvector literal string: `[0.1,0.2,...]`.
 */
export function formatVectorLiteral(vector: ReadonlyArray<number>): string {
  if (vector.length === 0) {
    throw new Error("Cannot format empty embedding vector.");
  }
  const formatted = vector.map((n) => {
    if (!Number.isFinite(n)) {
      throw new Error("Embedding vector contains non-finite value.");
    }
    return n.toFixed(6);
  });
  return `[${formatted.join(",")}]`;
}

export const VideoChapterSchema = z.object({
  title: z.string().trim().min(1).max(120),
  startTime: z.number().min(0),
  summary: z.string().trim().min(1).max(400),
});
export type VideoChapter = z.infer<typeof VideoChapterSchema>;

export const VideoSummaryOutputSchema = z.object({
  shortSummary: z.string().trim().min(10).max(600),
  detailedSummary: z.string().trim().min(20).max(4000),
  keyTakeaways: z.array(z.string().trim().min(1).max(300)).min(1).max(10),
  topics: z.array(z.string().trim().min(1).max(60)).min(1).max(12),
  chapters: z.array(VideoChapterSchema).min(1).max(20),
  discussionPoints: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
});
export type VideoSummaryOutput = z.infer<typeof VideoSummaryOutputSchema>;

export const ChatCitationSchema = z.object({
  chunkIndex: z.number().int().min(0),
  startTime: z.number().min(0),
  endTime: z.number().min(0),
  excerpt: z.string().trim().max(300),
});
export type ChatCitation = z.infer<typeof ChatCitationSchema>;

export const RagAnswerOutputSchema = z.object({
  answer: z.string().trim().min(1).max(3000),
  grounded: z.boolean(),
  citations: z.array(ChatCitationSchema).max(6).default([]),
});
export type RagAnswerOutput = z.infer<typeof RagAnswerOutputSchema>;

export const ChatMessageRequestSchema = z.object({
  question: z.string().trim().min(2, "Question is too short").max(1000),
});

export const SemanticSearchQuerySchema = z.object({
  q: z.string().trim().min(2, "Search query must be at least 2 characters").max(300),
  limit: z.coerce.number().int().min(1).max(25).default(10),
});

/**
 * Ensures the LLM can never invent citations outside actually retrieved transcript chunks.
 */
export function filterGroundedCitations(
  proposed: ReadonlyArray<ChatCitation>,
  retrievedChunks: ReadonlyArray<{
    chunkIndex: number;
    startTime: number;
    endTime: number;
    content: string;
  }>
): ChatCitation[] {
  const byIndex = new Map(retrievedChunks.map((c) => [c.chunkIndex, c]));
  const seen = new Set<number>();
  const valid: ChatCitation[] = [];

  for (const cite of proposed) {
    const chunk = byIndex.get(cite.chunkIndex);
    if (!chunk || seen.has(chunk.chunkIndex)) continue;
    seen.add(chunk.chunkIndex);
    valid.push({
      chunkIndex: chunk.chunkIndex,
      startTime: chunk.startTime,
      endTime: chunk.endTime,
      excerpt: cite.excerpt || chunk.content.slice(0, 180),
    });
  }

  return valid;
}
