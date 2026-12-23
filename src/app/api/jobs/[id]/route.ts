import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { getWorkspaceJobById } from "@/modules/jobs/service";
import { handleApiError } from "@/lib/errors";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id } = await context.params;
    const job = await getWorkspaceJobById(ctx.workspace.id, id);
    return NextResponse.json({ job });
  } catch (error) {
    return handleApiError(error);
  }
}
