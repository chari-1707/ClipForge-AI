import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { v2 as cloudinary } from "cloudinary";
import { randomBytes } from "node:crypto";
import type { WorkerEnv } from "../config/env";

let configured = false;

export function getWorkerCloudinary(env: WorkerEnv) {
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET
  ) {
    throw new Error(
      "Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are required in worker environment."
    );
  }

  if (!configured) {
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

export async function downloadAuthenticatedVideo(options: {
  env: WorkerEnv;
  publicId: string;
  deliveryType: string;
  format: string | null;
  destinationPath: string;
  signal?: AbortSignal;
}): Promise<void> {
  const client = getWorkerCloudinary(options.env);
  const type = options.deliveryType === "upload" ? "upload" : "authenticated";
  const format = options.format ?? "mp4";

  const signedUrl = client.url(options.publicId, {
    resource_type: "video",
    type,
    sign_url: type === "authenticated",
    secure: true,
    format,
  });

  const response = await fetch(signedUrl, { signal: options.signal });
  if (!response.ok || !response.body) {
    throw new Error(
      `Failed to download source video from Cloudinary (HTTP ${response.status}).`
    );
  }

  const nodeReadable = Readable.fromWeb(
    response.body as unknown as import("node:stream/web").ReadableStream
  );
  const writeStream = fs.createWriteStream(options.destinationPath);
  await pipeline(nodeReadable, writeStream, { signal: options.signal });
}

export interface UploadedDerivedAsset {
  publicId: string;
  assetId: string | null;
  bytes: number;
  format: string | null;
  width: number | null;
  height: number | null;
}

export async function uploadDerivedVideo(options: {
  env: WorkerEnv;
  filePath: string;
  workspaceId: string;
  videoId: string;
  prefix: string;
}): Promise<UploadedDerivedAsset> {
  const client = getWorkerCloudinary(options.env);
  const publicId = `clipforge/${options.workspaceId}/${options.videoId}/${options.prefix}-${Date.now()}-${randomBytes(4).toString("hex")}`;

  const result = await client.uploader.upload(options.filePath, {
    resource_type: "video",
    type: "authenticated",
    public_id: publicId,
    overwrite: false,
  });

  return {
    publicId: result.public_id,
    assetId: typeof result.asset_id === "string" ? result.asset_id : null,
    bytes: typeof result.bytes === "number" ? result.bytes : 0,
    format: typeof result.format === "string" ? result.format : "mp4",
    width: typeof result.width === "number" ? result.width : null,
    height: typeof result.height === "number" ? result.height : null,
  };
}
