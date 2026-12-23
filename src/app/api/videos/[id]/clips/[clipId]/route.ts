import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { deleteCloudinaryVideoAsset } from "@/modules/videos/cloudinary";
import { handleApiError, notFound } from "@/lib/errors";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; clipId: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id, clipId } = await context.params;
    const db = getDb();

    const clip = await db.videoClip.findFirst({
      where: {
        id: clipId,
        videoId: id,
        video: { workspaceId: ctx.workspace.id },
      },
    });

    if (!clip) {
      throw notFound("Clip not found in your active workspace.");
    }

    await db.$transaction(async (tx) => {
      await tx.videoClip.delete({ where: { id: clip.id } });
      if (clip.fileSizeBytes && Number(clip.fileSizeBytes) > 0) {
        const nextBytes = Math.max(
          0,
          Number(ctx.workspace.storageUsedBytes) - Number(clip.fileSizeBytes)
        );
        await tx.workspace.update({
          where: { id: ctx.workspace.id },
          data: { storageUsedBytes: BigInt(nextBytes) },
        });
      }
    });

    if (clip.cloudinaryPublicId) {
      await deleteCloudinaryVideoAsset(clip.cloudinaryPublicId, clip.deliveryType);
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
