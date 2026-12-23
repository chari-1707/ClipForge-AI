import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import {
  HighlightSuggestionsOutputSchema,
  SuggestHighlightsRequestSchema,
  clampHighlightWindow,
  formatDuration,
} from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { generateWebStructuredJson } from "@/modules/ai/providers";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { AppError, handleApiError, notFound } from "@/lib/errors";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    await enforceDistributedRateLimit(`highlights:${ctx.user.id}`, 10, 60_000);

    const { id } = await context.params;
    const raw = await req.json().catch(() => ({}));
    const input = SuggestHighlightsRequestSchema.parse(raw);
    const db = getDb();

    const video = await db.video.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true, title: true, durationSeconds: true },
    });
    if (!video) throw notFound("Video not found in your active workspace.");

    const transcript = await db.transcript.findUnique({
      where: { videoId: video.id },
      include: { segments: { orderBy: { sequence: "asc" } } },
    });

    if (!transcript || transcript.segments.length === 0) {
      throw new AppError(
        "No transcript found. Generate a transcript before detecting highlights.",
        400,
        "TRANSCRIPT_REQUIRED"
      );
    }

    const maxDuration = video.durationSeconds || transcript.durationSeconds;
    const annotated = transcript.segments
      .map((s) => `[${formatDuration(s.startTime)} | ${s.startTime.toFixed(1)}s–${s.endTime.toFixed(1)}s] ${s.text}`)
      .join("\n")
      .slice(0, 48_000);

    const { data, provider, model } = await generateWebStructuredJson({
      temperature: 0.3,
      schema: HighlightSuggestionsOutputSchema,
      systemPrompt:
        "You identify compelling short-clip moments purely from a timestamped video transcript (note: you have transcript text only, not visual frames). Return strict JSON `{ highlights: [{ title, reason, startTime, endTime }] }` with numeric seconds aligned to real transcript timestamps. Target the requested clip duration when possible, keep windows non-overlapping, and never exceed the video duration.",
      userPrompt: JSON.stringify({
        videoTitle: video.title,
        videoDurationSeconds: Math.round(maxDuration),
        targetDurationSeconds: input.targetDurationSeconds,
        maxHighlights: input.maxHighlights,
        transcriptWithTimestamps: annotated,
      }),
    });

    const validated = data.highlights
      .map((h) => {
        const clamped = clampHighlightWindow(h.startTime, h.endTime, maxDuration);
        if (!clamped) return null;
        return {
          title: h.title,
          reason: h.reason,
          startTime: clamped.startTime,
          endTime: clamped.endTime,
          durationSeconds: Math.round((clamped.endTime - clamped.startTime) * 100) / 100,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, input.maxHighlights);

    return NextResponse.json({
      basis: "transcript",
      provider,
      model,
      highlights: validated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
