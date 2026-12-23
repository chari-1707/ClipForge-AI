import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import {
  SubtitleCuesSchema,
  serializeToSrt,
  serializeToVtt,
} from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { handleApiError, notFound } from "@/lib/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; subtitleId: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id, subtitleId } = await context.params;
    const formatParam = new URL(req.url).searchParams.get("format")?.toLowerCase();
    const format = formatParam === "srt" ? "srt" : "vtt";
    const db = getDb();

    const video = await db.video.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true, title: true },
    });
    if (!video) throw notFound("Video not found in your active workspace.");

    const subtitle = await db.subtitle.findFirst({
      where: { id: subtitleId, videoId: video.id },
    });
    if (!subtitle) throw notFound("Subtitle track not found.");

    const cues = SubtitleCuesSchema.parse(subtitle.segmentsJson);
    const content = format === "srt" ? serializeToSrt(cues) : serializeToVtt(cues);
    const safeTitle = video.title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "subtitles";
    const filename = `${safeTitle}.${subtitle.language}.${format}`;

    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type":
          format === "srt" ? "application/x-subrip; charset=utf-8" : "text/vtt; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
