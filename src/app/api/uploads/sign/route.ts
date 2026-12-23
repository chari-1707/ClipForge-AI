import { NextRequest, NextResponse } from "next/server";
import { UploadSignRequestSchema } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { assertWorkspaceUploadQuota } from "@/modules/videos/service";
import { generateVideoUploadSignature } from "@/modules/videos/cloudinary";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/errors";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();

    // Limit upload signature minting to 20 requests / minute per user
    await enforceDistributedRateLimit(`upload-sign:${ctx.user.id}`, 20, 60_000);

    const json = await req.json();
    const input = UploadSignRequestSchema.parse(json);

    const maxUploadBytes = await assertWorkspaceUploadQuota(
      ctx.workspace.id,
      ctx.workspace.planTier,
      ctx.workspace.storageUsedBytes,
      input.fileSizeBytes
    );

    const payload = generateVideoUploadSignature(ctx.workspace.id, maxUploadBytes);

    return NextResponse.json(payload);
  } catch (error) {
    return handleApiError(error);
  }
}
