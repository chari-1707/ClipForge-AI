import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { getSignedVideoDeliveryUrl } from "@/modules/videos/cloudinary";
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
      select: { id: true, title: true },
    });

    if (!video) {
      throw notFound("Video not found in your active workspace.");
    }

    const assets = await db.videoAsset.findMany({
      where: { videoId: video.id },
      orderBy: { createdAt: "desc" },
    });

    const baseName = video.title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "clip";

    return NextResponse.json({
      assets: assets.map((asset) => {
        const isOriginalSuffix = asset.cloudinaryPublicId.endsWith(":original");
        const realPublicId = isOriginalSuffix
          ? asset.cloudinaryPublicId.slice(0, -":original".length)
          : asset.cloudinaryPublicId;

        const kindSuffix = asset.kind.toLowerCase();
        return {
          id: asset.id,
          jobId: asset.jobId,
          kind: asset.kind,
          label: asset.label,
          mimeType: asset.mimeType,
          format: asset.format,
          fileSizeBytes: Number(asset.fileSizeBytes),
          width: asset.width,
          height: asset.height,
          videoCodec: asset.videoCodec,
          audioCodec: asset.audioCodec,
          crf: asset.crf,
          encodingPreset: asset.encodingPreset,
          savingsPercent: asset.savingsPercent,
          processingMs: asset.processingMs,
          settingsJson: asset.settingsJson,
          createdAt: asset.createdAt.toISOString(),
          playbackUrl: getSignedVideoDeliveryUrl(realPublicId, {
            deliveryType: asset.deliveryType,
            format: asset.format ?? "mp4",
          }),
          downloadUrl: getSignedVideoDeliveryUrl(realPublicId, {
            deliveryType: asset.deliveryType,
            format: asset.format ?? "mp4",
            downloadFilename: `${baseName}-${kindSuffix}`,
          }),
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
