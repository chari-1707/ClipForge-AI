import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { handleApiError, notFound } from "@/lib/errors";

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

    if (!video) {
      throw notFound("Video not found in your active workspace.");
    }

    const transcript = await db.transcript.findUnique({
      where: { videoId: video.id },
      include: {
        segments: {
          orderBy: { sequence: "asc" },
        },
      },
    });

    if (!transcript) {
      return NextResponse.json({ transcript: null });
    }

    return NextResponse.json({
      transcript: {
        id: transcript.id,
        videoId: transcript.videoId,
        language: transcript.language,
        provider: transcript.provider,
        model: transcript.model,
        fullText: transcript.fullText,
        durationSeconds: transcript.durationSeconds,
        wordCount: transcript.wordCount,
        createdAt: transcript.createdAt.toISOString(),
        updatedAt: transcript.updatedAt.toISOString(),
        segments: transcript.segments.map((seg) => ({
          id: seg.id,
          sequence: seg.sequence,
          startTime: seg.startTime,
          endTime: seg.endTime,
          text: seg.text,
          speaker: seg.speaker,
          confidence: seg.confidence,
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
