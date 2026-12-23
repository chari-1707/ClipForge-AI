import { v2 as cloudinary } from "cloudinary";
import { randomBytes } from "node:crypto";
import { CLOUDINARY_CHUNK_SIZE_BYTES } from "@clipforge/shared";
import { getServerEnv, isCloudinaryConfigured } from "@/config/env";
import { serviceUnavailable } from "@/lib/errors";
import { logger } from "@/lib/logger";

let configured = false;

function getConfiguredCloudinary() {
  if (!isCloudinaryConfigured()) {
    throw serviceUnavailable(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env."
    );
  }

  if (!configured) {
    const env = getServerEnv();
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }

  return cloudinary;
}

export interface SignedUploadPayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  resourceType: "video";
  type: "authenticated";
  allowedFormats: string;
  uploadUrl: string;
  chunkSizeBytes: number;
  maxUploadBytes: number;
}

export function generateVideoUploadSignature(
  workspaceId: string,
  maxUploadBytes: number
): SignedUploadPayload {
  const client = getConfiguredCloudinary();
  const env = getServerEnv();
  const cloudName = env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = env.CLOUDINARY_API_KEY!;
  const apiSecret = env.CLOUDINARY_API_SECRET!;

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `clipforge/${workspaceId}`;
  const fileToken = `${timestamp}-${randomBytes(6).toString("hex")}`;
  const publicId = `${folder}/${fileToken}`;
  const allowedFormats = "mp4,mov,webm";

  // Parameters signed MUST exactly match fields sent in FormData by the client
  const paramsToSign: Record<string, string | number> = {
    allowed_formats: allowedFormats,
    public_id: publicId,
    timestamp,
    type: "authenticated",
  };

  const signature = client.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder,
    publicId,
    resourceType: "video",
    type: "authenticated",
    allowedFormats,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
    chunkSizeBytes: CLOUDINARY_CHUNK_SIZE_BYTES,
    maxUploadBytes,
  };
}

export interface VerifiedCloudinaryVideo {
  publicId: string;
  assetId: string | null;
  format: string | null;
  bytes: number;
  duration: number;
  width: number | null;
  height: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  bitrateKbps: number | null;
}

interface CloudinaryResourceResponse {
  public_id: string;
  asset_id?: string;
  format?: string;
  bytes?: number;
  duration?: number;
  width?: number;
  height?: number;
  frame_rate?: number;
  bit_rate?: number;
  video?: { codec?: string; bit_rate?: number | string };
  audio?: { codec?: string };
}

export async function verifyUploadedVideoAsset(
  publicId: string
): Promise<VerifiedCloudinaryVideo> {
  const client = getConfiguredCloudinary();

  const resource = (await client.api.resource(publicId, {
    resource_type: "video",
    type: "authenticated",
    image_metadata: false,
  })) as CloudinaryResourceResponse;

  const rawBitrate =
    typeof resource.bit_rate === "number"
      ? resource.bit_rate
      : typeof resource.video?.bit_rate === "number"
        ? resource.video.bit_rate
        : typeof resource.video?.bit_rate === "string"
          ? Number(resource.video.bit_rate)
          : NaN;

  return {
    publicId: resource.public_id,
    assetId: resource.asset_id ?? null,
    format: resource.format ?? null,
    bytes: typeof resource.bytes === "number" && resource.bytes > 0 ? resource.bytes : 0,
    duration: typeof resource.duration === "number" && resource.duration >= 0 ? resource.duration : 0,
    width: typeof resource.width === "number" ? resource.width : null,
    height: typeof resource.height === "number" ? resource.height : null,
    fps:
      typeof resource.frame_rate === "number" && Number.isFinite(resource.frame_rate)
        ? Math.round(resource.frame_rate * 100) / 100
        : null,
    videoCodec: resource.video?.codec ?? null,
    audioCodec: resource.audio?.codec ?? null,
    bitrateKbps: Number.isFinite(rawBitrate) && rawBitrate > 0 ? Math.round(rawBitrate / 1000) : null,
  };
}

export function getSignedVideoDeliveryUrl(
  publicId: string,
  options?: {
    deliveryType?: string;
    format?: string | null;
    downloadFilename?: string;
  }
): string | null {
  if (!isCloudinaryConfigured()) return null;
  const client = getConfiguredCloudinary();

  const deliveryType = options?.deliveryType === "upload" ? "upload" : "authenticated";
  const format = options?.format ?? "mp4";

  return client.url(publicId, {
    resource_type: "video",
    type: deliveryType,
    sign_url: deliveryType === "authenticated",
    secure: true,
    format,
    ...(options?.downloadFilename
      ? { flags: `attachment:${options.downloadFilename.replace(/[^a-zA-Z0-9_-]/g, "_")}` }
      : {}),
  });
}

export function getSignedVideoThumbnailUrl(
  publicId: string,
  deliveryType = "authenticated"
): string | null {
  if (!isCloudinaryConfigured()) return null;
  const client = getConfiguredCloudinary();
  const type = deliveryType === "upload" ? "upload" : "authenticated";

  return client.url(publicId, {
    resource_type: "video",
    type,
    sign_url: type === "authenticated",
    secure: true,
    format: "jpg",
    transformation: [
      { width: 640, height: 360, crop: "fill", gravity: "auto" },
      { quality: "auto", start_offset: "auto" },
    ],
  });
}

export async function deleteCloudinaryVideoAsset(
  publicId: string,
  deliveryType = "authenticated"
): Promise<void> {
  if (!isCloudinaryConfigured()) return;
  const client = getConfiguredCloudinary();

  try {
    await client.uploader.destroy(publicId, {
      resource_type: "video",
      type: deliveryType === "upload" ? "upload" : "authenticated",
      invalidate: true,
    });
  } catch (error) {
    logger.warn("Failed to delete Cloudinary video asset", {
      publicId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
