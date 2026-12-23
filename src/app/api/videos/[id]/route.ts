import { NextRequest, NextResponse } from "next/server";
import { UpdateVideoSchema } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import {
  deleteWorkspaceVideo,
  getWorkspaceVideoById,
  updateWorkspaceVideo,
} from "@/modules/videos/service";
import { handleApiError } from "@/lib/errors";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id } = await context.params;
    const video = await getWorkspaceVideoById(ctx.workspace.id, id);
    return NextResponse.json({ video });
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
    const json = await req.json();
    const input = UpdateVideoSchema.parse(json);
    const video = await updateWorkspaceVideo(ctx, id, input);
    return NextResponse.json({ video });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id } = await context.params;
    await deleteWorkspaceVideo(ctx, id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
