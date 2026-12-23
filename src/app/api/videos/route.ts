import { NextRequest, NextResponse } from "next/server";
import { CreateVideoSchema, ListVideosQuerySchema } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import {
  listWorkspaceVideos,
  registerUploadedVideo,
} from "@/modules/videos/service";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { searchParams } = new URL(req.url);

    const query = ListVideosQuerySchema.parse({
      q: searchParams.get("q") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      page: searchParams.get("page") ?? 1,
      limit: searchParams.get("limit") ?? 12,
    });

    const result = await listWorkspaceVideos(ctx.workspace.id, query);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    await enforceDistributedRateLimit(`video-create:${ctx.user.id}`, 20, 60_000);

    const json = await req.json();
    const input = CreateVideoSchema.parse(json);

    const video = await registerUploadedVideo(ctx, input);
    return NextResponse.json({ video }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
