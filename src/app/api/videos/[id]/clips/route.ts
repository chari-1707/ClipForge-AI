import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { CreateClipRequestSchema } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { getSignedVideoDeliveryUrl } from "@/modules/videos/cloudinary";
import { createAndEnqueueJob } from "@/modules/jobs/service";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { AppError, handleApiError, notFound } from "@/lib/errors";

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

    const clips = await db.videoClip.findMany({
      where: { videoId: video.id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      clips: clips.map((clip) => {
        const cleanName = clip.title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "clip";
        return {
          id: clip.id,
          title: clip.title,
          reason: clip.reason,
          startTime: clip.startTime,
          endTime: clip.endTime,
          durationSeconds: clip.durationSeconds,
          fileSizeBytes: clip.fileSizeBytes ? Number(clip.fileSizeBytes) : null,
          isGenerated: clip.isGenerated,
          playbackUrl: clip.cloudinaryPublicId
            ? getSignedVideoDeliveryUrl(clip.cloudinaryPublicId, {
                deliveryType: clip.deliveryType,
                format: "mp4",
              })
            : null,
          downloadUrl: clip.cloudinaryPublicId
            ? getSignedVideoDeliveryUrl(clip.cloudinaryPublicId, {
                deliveryType: clip.deliveryType,
                format: "mp4",
                downloadFilename: cleanName,
              })
            : null,
          createdAt: clip.createdAt.toISOString(),
        };
      }),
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
    await enforceDistributedRateLimit(`clip-create:${ctx.user.id}`, 15, 60_000);

    const { id } = await context.params;
    const body = await req.json();
    const input = CreateClipRequestSchema.parse(body);
    const db = getDb();

    const video = await db.video.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true, durationSeconds: true },
    });
    if (!video) throw notFound("Video not found in your active workspace.");

    if (video.durationSeconds > 0 && input.startTime >= video.durationSeconds) {
      throw new AppError(
        "Clip start time exceeds the video duration.",
        400,
        "INVALID_TIME_RANGE"
      );
    }

    const clampedEnd =
      video.durationSeconds > 0
        ? Math.min(video.durationSeconds, input.endTime)
        : input.endTime;

    const clip = await db.videoClip.create({
      data: {
        videoId: video.id,
        title: input.title,
        reason: input.reason ?? null,
        startTime: input.startTime,
        endTime: clampedEnd,
        durationSeconds: Math.round((clampedEnd - input.startTime) * 100) / 100,
        isGenerated: false,
      },
    });

    const jobResult = await createAndEnqueueJob(ctx, {
      videoId: video.id,
      type: "CLIP_EXTRACTION",
      config: { clipId: clip.id },
    });

    return NextResponse.json(
      {
        clip: {
          id: clip.id,
          title: clip.title,
          reason: clip.reason,
          startTime: clip.startTime,
          endTime: clip.endTime,
          durationSeconds: clip.durationSeconds,
          isGenerated: false,
          playbackUrl: null,
          downloadUrl: null,
          createdAt: clip.createdAt.toISOString(),
        },
        job: jobResult.job,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
