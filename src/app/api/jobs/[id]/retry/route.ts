import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { retryWorkspaceJob } from "@/modules/jobs/service";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/errors";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    await enforceDistributedRateLimit(`job-retry:${ctx.user.id}`, 20, 60_000);
    const { id } = await context.params;
    const job = await retryWorkspaceJob(ctx, id);
    return NextResponse.json({ job });
  } catch (error) {
    return handleApiError(error);
  }
}
