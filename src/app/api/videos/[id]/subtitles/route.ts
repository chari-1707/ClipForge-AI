import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, type Prisma } from "@clipforge/db";
import {
  SubtitleCuesSchema,
  getLanguageLabel,
  serializeToSrt,
  serializeToVtt,
} from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { AppError, handleApiError, notFound } from "@/lib/errors";

const PatchSubtitleSchema = z.object({
  language: z.string().trim().min(2).max(16),
  cues: SubtitleCuesSchema,
});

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

    // Return VTT rows as canonical track entries (SRT stays synced alongside)
    const tracks = await db.subtitle.findMany({
      where: { videoId: video.id, format: "VTT" },
      orderBy: [{ isSource: "desc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({
      subtitles: tracks.map((t) => ({
        id: t.id,
        language: t.language,
        label: t.label,
        isSource: t.isSource,
        provider: t.provider,
        model: t.model,
        editedByUser: t.editedByUser,
        cues: t.segmentsJson,
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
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

    const transcript = await db.transcript.findUnique({
      where: { videoId: video.id },
      include: { segments: { orderBy: { sequence: "asc" } } },
    });

    if (!transcript || transcript.segments.length === 0) {
      throw new AppError(
        "No transcript found. Generate a transcript before creating subtitles.",
        400,
        "TRANSCRIPT_REQUIRED"
      );
    }

    const cues = transcript.segments.map((seg, idx) => ({
      sequence: idx + 1,
      startTime: seg.startTime,
      endTime: Math.max(seg.startTime, seg.endTime),
      text: seg.text,
      speaker: seg.speaker,
    }));

    const vttContent = serializeToVtt(cues);
    const srtContent = serializeToSrt(cues);
    const language = transcript.language.toLowerCase();
    const label = getLanguageLabel(language);
    const segmentsJson = cues as unknown as Prisma.InputJsonValue;

    const created = await db.$transaction(async (tx) => {
      const vtt = await tx.subtitle.upsert({
        where: {
          videoId_language_format: { videoId: video.id, language, format: "VTT" },
        },
        create: {
          videoId: video.id,
          language,
          label,
          isSource: true,
          format: "VTT",
          content: vttContent,
          segmentsJson,
          provider: transcript.provider,
          model: transcript.model,
          editedByUser: false,
        },
        update: {
          label,
          isSource: true,
          content: vttContent,
          segmentsJson,
          provider: transcript.provider,
          model: transcript.model,
          editedByUser: false,
        },
      });

      await tx.subtitle.upsert({
        where: {
          videoId_language_format: { videoId: video.id, language, format: "SRT" },
        },
        create: {
          videoId: video.id,
          language,
          label,
          isSource: true,
          format: "SRT",
          content: srtContent,
          segmentsJson,
          provider: transcript.provider,
          model: transcript.model,
          editedByUser: false,
        },
        update: {
          label,
          isSource: true,
          content: srtContent,
          segmentsJson,
          provider: transcript.provider,
          model: transcript.model,
          editedByUser: false,
        },
      });

      return vtt;
    });

    return NextResponse.json(
      {
        subtitle: {
          id: created.id,
          language: created.language,
          label: created.label,
          isSource: created.isSource,
          provider: created.provider,
          model: created.model,
          editedByUser: created.editedByUser,
          cues,
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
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

    const body = await req.json();
    const parsed = PatchSubtitleSchema.parse(body);
    const language = parsed.language.toLowerCase();

    const existing = await db.subtitle.findFirst({
      where: { videoId: video.id, language, format: "VTT" },
    });
    if (!existing) throw notFound("Subtitle track not found.");

    const normalizedCues = parsed.cues
      .slice()
      .sort((a, b) => a.startTime - b.startTime)
      .map((cue, idx) => ({ ...cue, sequence: idx + 1 }));

    const vttContent = serializeToVtt(normalizedCues);
    const srtContent = serializeToSrt(normalizedCues);
    const segmentsJson = normalizedCues as unknown as Prisma.InputJsonValue;

    const updated = await db.$transaction(async (tx) => {
      const vtt = await tx.subtitle.update({
        where: { id: existing.id },
        data: {
          content: vttContent,
          segmentsJson,
          editedByUser: true,
        },
      });

      await tx.subtitle.upsert({
        where: {
          videoId_language_format: { videoId: video.id, language, format: "SRT" },
        },
        create: {
          videoId: video.id,
          language,
          label: existing.label,
          isSource: existing.isSource,
          format: "SRT",
          content: srtContent,
          segmentsJson,
          provider: existing.provider,
          model: existing.model,
          editedByUser: true,
        },
        update: {
          content: srtContent,
          segmentsJson,
          editedByUser: true,
        },
      });

      return vtt;
    });

    return NextResponse.json({
      subtitle: {
        id: updated.id,
        language: updated.language,
        label: updated.label,
        isSource: updated.isSource,
        provider: updated.provider,
        model: updated.model,
        editedByUser: updated.editedByUser,
        cues: normalizedCues,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
