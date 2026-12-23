import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import {
  SemanticSearchQuerySchema,
  formatVectorLiteral,
} from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { embedWebQuery } from "@/modules/ai/providers";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/errors";

interface SearchHitRow {
  videoId: string;
  videoTitle: string;
  chunkIndex: number;
  startTime: number;
  endTime: number;
  content: string;
  similarity: number;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    await enforceDistributedRateLimit(`semantic-search:${ctx.user.id}`, 30, 60_000);

    const { searchParams } = new URL(req.url);
    const { q, limit } = SemanticSearchQuerySchema.parse({
      q: searchParams.get("q") ?? "",
      limit: searchParams.get("limit") ?? 10,
    });

    const { vector, provider, model } = await embedWebQuery(q);
    const vectorLiteral = formatVectorLiteral(vector);

    // Strictly scoped to active workspace
    const hits = await getDb().$queryRaw<SearchHitRow[]>`
      SELECT
        tc."videoId",
        v."title" AS "videoTitle",
        tc."chunkIndex",
        tc."startTime",
        tc."endTime",
        tc."content",
        1 - (tc."embedding" <=> ${vectorLiteral}::vector) AS similarity
      FROM "TranscriptChunk" tc
      INNER JOIN "Video" v ON v."id" = tc."videoId"
      WHERE tc."workspaceId" = ${ctx.workspace.id}
        AND tc."embedding" IS NOT NULL
      ORDER BY tc."embedding" <=> ${vectorLiteral}::vector
      LIMIT ${limit}
    `;

    return NextResponse.json({
      query: q,
      provider,
      model,
      results: hits.map((h) => ({
        videoId: h.videoId,
        videoTitle: h.videoTitle,
        chunkIndex: h.chunkIndex,
        startTime: h.startTime,
        endTime: h.endTime,
        content: h.content,
        similarity: Math.round(Number(h.similarity) * 1000) / 1000,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
