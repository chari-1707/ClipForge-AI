import { NextRequest, NextResponse } from "next/server";
import { getDb, type Prisma } from "@clipforge/db";
import {
  ChatMessageRequestSchema,
  RagAnswerOutputSchema,
  filterGroundedCitations,
  formatDuration,
  formatVectorLiteral,
} from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { embedWebQuery, generateWebStructuredJson } from "@/modules/ai/providers";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { AppError, handleApiError, notFound } from "@/lib/errors";

interface RetrievedChunkRow {
  chunkIndex: number;
  startTime: number;
  endTime: number;
  content: string;
  similarity: number;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id } = await context.params;
    const db = getDb();

    const video = await db.video.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true },
    });
    if (!video) throw notFound("Video not found in your active workspace.");

    const [indexedChunks, messages] = await Promise.all([
      db.transcriptChunk.count({
        where: { videoId: video.id, workspaceId: ctx.workspace.id },
      }),
      db.videoChatMessage.findMany({
        where: { videoId: video.id, workspaceId: ctx.workspace.id },
        orderBy: { createdAt: "asc" },
        take: 100,
      }),
    ]);

    return NextResponse.json({
      indexedChunks,
      messages: messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        citations: m.citationsJson ?? [],
        grounded: m.grounded,
        provider: m.provider,
        model: m.model,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    await enforceDistributedRateLimit(`rag-chat:${ctx.user.id}`, 20, 60_000);

    const { id } = await context.params;
    const body = await req.json();
    const { question } = ChatMessageRequestSchema.parse(body);
    const db = getDb();

    const video = await db.video.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true, title: true },
    });
    if (!video) throw notFound("Video not found in your active workspace.");

    const indexedChunks = await db.transcriptChunk.count({
      where: { videoId: video.id, workspaceId: ctx.workspace.id },
    });

    if (indexedChunks === 0) {
      throw new AppError(
        "This video has not been indexed for RAG chat yet. Click 'Index for Chat' first.",
        400,
        "EMBEDDINGS_REQUIRED"
      );
    }

    // 1. Embed user question using configured embedding provider (default $0 Gemini 1536 L2-normalized)
    const { vector } = await embedWebQuery(question);
    const vectorLiteral = formatVectorLiteral(vector);

    // 2. Retrieve top-5 relevant chunks strictly scoped by workspaceId AND videoId
    const retrieved = await db.$queryRaw<RetrievedChunkRow[]>`
      SELECT
        "chunkIndex",
        "startTime",
        "endTime",
        "content",
        1 - ("embedding" <=> ${vectorLiteral}::vector) AS similarity
      FROM "TranscriptChunk"
      WHERE "workspaceId" = ${ctx.workspace.id}
        AND "videoId" = ${video.id}
        AND "embedding" IS NOT NULL
      ORDER BY "embedding" <=> ${vectorLiteral}::vector
      LIMIT 5
    `;

    // Persist user question
    const userMessage = await db.videoChatMessage.create({
      data: {
        videoId: video.id,
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        role: "USER",
        content: question,
        grounded: true,
      },
    });

    // 3. Generate strictly grounded answer referencing only retrieved chunks
    const { data, provider, model } = await generateWebStructuredJson({
      temperature: 0.1,
      schema: RagAnswerOutputSchema,
      systemPrompt:
        "You are a precise video Q&A assistant. Answer ONLY using the provided transcript chunks. If the transcript chunks do not contain enough information to answer the question, explicitly say the transcript does not cover it, set `grounded` to false, and return `citations: []`. Never invent timestamps, quotes, or external facts. Return strict JSON: { answer, grounded, citations: [{ chunkIndex, startTime, endTime, excerpt }] }.",
      userPrompt: JSON.stringify({
        videoTitle: video.title,
        question,
        retrievedChunks: retrieved.map((c) => ({
          chunkIndex: c.chunkIndex,
          timeRange: `${formatDuration(c.startTime)}-${formatDuration(c.endTime)}`,
          startTime: c.startTime,
          endTime: c.endTime,
          similarity: Number(Number(c.similarity).toFixed(3)),
          content: c.content,
        })),
      }),
    });

    const verifiedCitations = data.grounded
      ? filterGroundedCitations(data.citations, retrieved)
      : [];

    const assistantMessage = await db.videoChatMessage.create({
      data: {
        videoId: video.id,
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        role: "ASSISTANT",
        content: data.answer,
        citationsJson: verifiedCitations as unknown as Prisma.InputJsonValue,
        grounded: data.grounded && verifiedCitations.length > 0,
        provider,
        model,
      },
    });

    return NextResponse.json({
      userMessage: {
        id: userMessage.id,
        role: userMessage.role,
        content: userMessage.content,
        citations: [],
        grounded: true,
        createdAt: userMessage.createdAt.toISOString(),
      },
      assistantMessage: {
        id: assistantMessage.id,
        role: assistantMessage.role,
        content: assistantMessage.content,
        citations: verifiedCitations,
        grounded: assistantMessage.grounded,
        provider,
        model,
        createdAt: assistantMessage.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id } = await context.params;
    const db = getDb();

    const video = await db.video.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true },
    });
    if (!video) throw notFound("Video not found in your active workspace.");

    await db.videoChatMessage.deleteMany({
      where: { videoId: video.id, workspaceId: ctx.workspace.id },
    });

    return NextResponse.json({ cleared: true });
  } catch (error) {
    return handleApiError(error);
  }
}
