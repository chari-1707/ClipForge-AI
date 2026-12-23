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
    if (!video) throw notFound("Video not found in your active workspace.");

    const summary = await db.videoSummary.findUnique({
      where: { videoId: video.id },
    });

    if (!summary) {
      return NextResponse.json({ summary: null });
    }

    return NextResponse.json({
      summary: {
        id: summary.id,
        shortSummary: summary.shortSummary,
        detailedSummary: summary.detailedSummary,
        keyTakeaways: summary.keyTakeaways,
        topics: summary.topics,
        chapters: summary.chapters,
        discussionPoints: summary.discussionPoints,
        provider: summary.provider,
        model: summary.model,
        updatedAt: summary.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
