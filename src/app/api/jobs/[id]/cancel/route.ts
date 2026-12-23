import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { cancelWorkspaceJob } from "@/modules/jobs/service";
import { handleApiError } from "@/lib/errors";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { id } = await context.params;
    const job = await cancelWorkspaceJob(ctx, id);
    return NextResponse.json({ job });
  } catch (error) {
    return handleApiError(error);
  }
}
