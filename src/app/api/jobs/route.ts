import { NextRequest, NextResponse } from "next/server";
import { CreateJobRequestSchema, ListJobsQuerySchema } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { createAndEnqueueJob, listWorkspaceJobs } from "@/modules/jobs/service";
import { enforceDistributedRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    const { searchParams } = new URL(req.url);

    const query = ListJobsQuerySchema.parse({
      videoId: searchParams.get("videoId") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      page: searchParams.get("page") ?? 1,
      limit: searchParams.get("limit") ?? 20,
    });

    const result = await listWorkspaceJobs(ctx.workspace.id, query);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    await enforceDistributedRateLimit(`job-create:${ctx.user.id}`, 30, 60_000);

    const json = await req.json();
    const input = CreateJobRequestSchema.parse(json);

    const result = await createAndEnqueueJob(ctx, input);
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
