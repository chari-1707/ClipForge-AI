import { getDb, type Prisma } from "@clipforge/db";
import {
  PLAN_LIMITS,
  formatBytes,
  isPublicIdScopedToWorkspace,
  type CreateVideoInput,
  type UpdateVideoInput,
} from "@clipforge/shared";
import { getServerEnv } from "@/config/env";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { hasRequiredRole, type AuthenticatedContext } from "@/modules/auth/session";
import {
  deleteCloudinaryVideoAsset,
  getSignedVideoDeliveryUrl,
  getSignedVideoThumbnailUrl,
  verifyUploadedVideoAsset,
} from "./cloudinary";

export function computeEffectiveMaxUploadBytes(
  planTier: "FREE" | "PRO" | "BUSINESS"
): number {
  const envCap = getServerEnv().CLOUDINARY_MAX_UPLOAD_BYTES;
  const planCap = PLAN_LIMITS[planTier].maxVideoSizeBytes;
  return Math.min(envCap, planCap);
}

export async function assertWorkspaceUploadQuota(
  workspaceId: string,
  planTier: "FREE" | "PRO" | "BUSINESS",
  storageUsedBytes: bigint,
  incomingBytes: number
): Promise<number> {
  const limits = PLAN_LIMITS[planTier];
  const effectiveMaxFileBytes = computeEffectiveMaxUploadBytes(planTier);

  if (incomingBytes > effectiveMaxFileBytes) {
    throw new AppError(
      `File size exceeds the ${formatBytes(effectiveMaxFileBytes, 0)} upload limit for your workspace.`,
      413,
      "FILE_TOO_LARGE",
      { maxUploadBytes: effectiveMaxFileBytes }
    );
  }

  const videoCount = await getDb().video.count({ where: { workspaceId } });
  if (videoCount >= limits.maxVideos) {
    throw new AppError(
      `Workspace has reached the limit of ${limits.maxVideos} videos on the ${limits.name} plan.`,
      403,
      "VIDEO_LIMIT_REACHED"
    );
  }

  if (Number(storageUsedBytes) + incomingBytes > limits.maxStorageBytes) {
    throw new AppError(
      `Uploading this file would exceed your ${formatBytes(limits.maxStorageBytes, 0)} storage quota.`,
      403,
      "STORAGE_LIMIT_REACHED"
    );
  }

  return effectiveMaxFileBytes;
}

export interface SerializedVideo {
  id: string;
  workspaceId: string;
  uploadedById: string;
  title: string;
  description: string | null;
  originalFilename: string;
  mimeType: string;
  format: string | null;
  fileSizeBytes: number;
  durationSeconds: number;
  width: number | null;
  height: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  bitrateKbps: number | null;
  cloudinaryPublicId: string;
  deliveryType: string;
  status: string;
  metadataVerified: boolean;
  thumbnailUrl: string | null;
  playbackUrl: string | null;
  downloadUrl: string | null;
  createdAt: string;
  updatedAt: string;
  assetsCount: number;
  jobsCount: number;
}

function serializeVideo(
  video: {
    id: string;
    workspaceId: string;
    uploadedById: string;
    title: string;
    description: string | null;
    originalFilename: string;
    mimeType: string;
    format: string | null;
    fileSizeBytes: bigint;
    durationSeconds: number;
    width: number | null;
    height: number | null;
    fps: number | null;
    videoCodec: string | null;
    audioCodec: string | null;
    bitrateKbps: number | null;
    cloudinaryPublicId: string;
    deliveryType: string;
    status: string;
    metadataVerified: boolean;
    createdAt: Date;
    updatedAt: Date;
    _count?: { assets: number; jobs: number };
  },
  includePlaybackUrls = false
): SerializedVideo {
  const cleanName = video.title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || "video";

  return {
    id: video.id,
    workspaceId: video.workspaceId,
    uploadedById: video.uploadedById,
    title: video.title,
    description: video.description,
    originalFilename: video.originalFilename,
    mimeType: video.mimeType,
    format: video.format,
    fileSizeBytes: Number(video.fileSizeBytes),
    durationSeconds: video.durationSeconds,
    width: video.width,
    height: video.height,
    fps: video.fps,
    videoCodec: video.videoCodec,
    audioCodec: video.audioCodec,
    bitrateKbps: video.bitrateKbps,
    cloudinaryPublicId: video.cloudinaryPublicId,
    deliveryType: video.deliveryType,
    status: video.status,
    metadataVerified: video.metadataVerified,
    thumbnailUrl: getSignedVideoThumbnailUrl(video.cloudinaryPublicId, video.deliveryType),
    playbackUrl: includePlaybackUrls
      ? getSignedVideoDeliveryUrl(video.cloudinaryPublicId, {
          deliveryType: video.deliveryType,
          format: video.format ?? "mp4",
        })
      : null,
    downloadUrl: includePlaybackUrls
      ? getSignedVideoDeliveryUrl(video.cloudinaryPublicId, {
          deliveryType: video.deliveryType,
          format: video.format ?? "mp4",
          downloadFilename: cleanName,
        })
      : null,
    createdAt: video.createdAt.toISOString(),
    updatedAt: video.updatedAt.toISOString(),
    assetsCount: video._count?.assets ?? 0,
    jobsCount: video._count?.jobs ?? 0,
  };
}

export async function registerUploadedVideo(
  ctx: AuthenticatedContext,
  input: CreateVideoInput
): Promise<SerializedVideo> {
  if (!isPublicIdScopedToWorkspace(input.cloudinaryPublicId, ctx.workspace.id)) {
    throw forbidden("Uploaded asset does not belong to your active workspace.");
  }

  const db = getDb();

  // Prevent duplicate registration of the same Cloudinary asset
  const existing = await db.video.findUnique({
    where: { cloudinaryPublicId: input.cloudinaryPublicId },
    include: { _count: { select: { assets: true, jobs: true } } },
  });

  if (existing) {
    if (existing.workspaceId !== ctx.workspace.id) {
      throw forbidden("This media asset belongs to another workspace.");
    }
    return serializeVideo(existing, true);
  }

  // Server-side verification directly against Cloudinary Admin API
  let verified;
  try {
    verified = await verifyUploadedVideoAsset(input.cloudinaryPublicId);
  } catch {
    throw new AppError(
      "Could not verify the uploaded video asset on Cloudinary. Please retry the upload.",
      400,
      "UPLOAD_VERIFICATION_FAILED"
    );
  }

  if (verified.bytes <= 0) {
    throw new AppError("Uploaded video asset appears empty or invalid.", 400, "INVALID_ASSET");
  }

  await assertWorkspaceUploadQuota(
    ctx.workspace.id,
    ctx.workspace.planTier,
    ctx.workspace.storageUsedBytes,
    verified.bytes
  );

  const created = await db.$transaction(async (tx) => {
    const video = await tx.video.create({
      data: {
        workspaceId: ctx.workspace.id,
        uploadedById: ctx.user.id,
        title: input.title,
        description: input.description ?? null,
        originalFilename: input.originalFilename,
        mimeType: input.mimeType,
        format: verified.format,
        fileSizeBytes: BigInt(verified.bytes),
        durationSeconds: verified.duration,
        width: verified.width,
        height: verified.height,
        fps: verified.fps,
        videoCodec: verified.videoCodec,
        audioCodec: verified.audioCodec,
        bitrateKbps: verified.bitrateKbps,
        cloudinaryPublicId: verified.publicId,
        cloudinaryAssetId: verified.assetId ?? input.cloudinaryAssetId ?? null,
        deliveryType: "authenticated",
        status: "UPLOADED",
        metadataVerified: false, // Full FFprobe verification occurs in Milestone 3/4 worker
      },
      include: { _count: { select: { assets: true, jobs: true } } },
    });

    await tx.videoAsset.create({
      data: {
        videoId: video.id,
        kind: "ORIGINAL",
        label: "Original Upload",
        cloudinaryPublicId: `${verified.publicId}:original`,
        cloudinaryAssetId: verified.assetId,
        deliveryType: "authenticated",
        mimeType: input.mimeType,
        format: verified.format,
        fileSizeBytes: BigInt(verified.bytes),
        width: verified.width,
        height: verified.height,
        videoCodec: verified.videoCodec,
        audioCodec: verified.audioCodec,
      },
    });

    await tx.workspace.update({
      where: { id: ctx.workspace.id },
      data: {
        storageUsedBytes: { increment: BigInt(verified.bytes) },
      },
    });

    await tx.usageRecord.createMany({
      data: [
        {
          workspaceId: ctx.workspace.id,
          userId: ctx.user.id,
          videoId: video.id,
          metric: "VIDEO_UPLOAD",
          quantity: 1,
          creditsCharged: 0,
          idempotencyKey: `upload:${video.id}:count`,
          metadataJson: { format: verified.format, bytes: verified.bytes },
        },
        {
          workspaceId: ctx.workspace.id,
          userId: ctx.user.id,
          videoId: video.id,
          metric: "STORAGE_BYTES",
          quantity: verified.bytes,
          creditsCharged: 0,
          idempotencyKey: `upload:${video.id}:storage`,
        },
      ],
      skipDuplicates: true,
    });

    return video;
  });

  return serializeVideo(created, true);
}

export async function listWorkspaceVideos(
  workspaceId: string,
  params: {
    q?: string;
    status?: "UPLOADING" | "UPLOADED" | "PROCESSING" | "READY" | "FAILED";
    page: number;
    limit: number;
  }
) {
  const db = getDb();
  const where: Prisma.VideoWhereInput = {
    workspaceId,
    ...(params.status ? { status: params.status } : {}),
    ...(params.q
      ? {
          OR: [
            { title: { contains: params.q, mode: "insensitive" } },
            { originalFilename: { contains: params.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (params.page - 1) * params.limit;

  const [total, rows] = await Promise.all([
    db.video.count({ where }),
    db.video.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: params.limit,
      include: { _count: { select: { assets: true, jobs: true } } },
    }),
  ]);

  return {
    videos: rows.map((row) => serializeVideo(row, false)),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getWorkspaceVideoById(
  workspaceId: string,
  videoId: string
): Promise<SerializedVideo> {
  const video = await getDb().video.findFirst({
    where: { id: videoId, workspaceId },
    include: { _count: { select: { assets: true, jobs: true } } },
  });

  if (!video) {
    throw notFound("Video not found in your active workspace.");
  }

  return serializeVideo(video, true);
}

export async function updateWorkspaceVideo(
  ctx: AuthenticatedContext,
  videoId: string,
  input: UpdateVideoInput
): Promise<SerializedVideo> {
  const db = getDb();
  const existing = await db.video.findFirst({
    where: { id: videoId, workspaceId: ctx.workspace.id },
  });

  if (!existing) {
    throw notFound("Video not found in your active workspace.");
  }

  const updated = await db.video.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
    },
    include: { _count: { select: { assets: true, jobs: true } } },
  });

  return serializeVideo(updated, true);
}

export async function deleteWorkspaceVideo(
  ctx: AuthenticatedContext,
  videoId: string
): Promise<void> {
  const db = getDb();
  const existing = await db.video.findFirst({
    where: { id: videoId, workspaceId: ctx.workspace.id },
    include: { assets: true },
  });

  if (!existing) {
    throw notFound("Video not found in your active workspace.");
  }

  const isOwnerOfVideo = existing.uploadedById === ctx.user.id;
  if (!isOwnerOfVideo && !hasRequiredRole(ctx.workspace.role, "ADMIN")) {
    throw forbidden("Only the uploader or a workspace admin can delete this video.");
  }

  await db.$transaction(async (tx) => {
    await tx.video.delete({ where: { id: existing.id } });

    const nextStorage = existing.workspaceId
      ? Math.max(0, Number(ctx.workspace.storageUsedBytes) - Number(existing.fileSizeBytes))
      : 0;

    await tx.workspace.update({
      where: { id: ctx.workspace.id },
      data: {
        storageUsedBytes: BigInt(nextStorage),
      },
    });
  });

  // Delete source and derived assets from Cloudinary (best-effort cleanup)
  await deleteCloudinaryVideoAsset(existing.cloudinaryPublicId, existing.deliveryType);
  for (const asset of existing.assets) {
    if (asset.kind !== "ORIGINAL") {
      await deleteCloudinaryVideoAsset(asset.cloudinaryPublicId, asset.deliveryType);
    }
  }
}
