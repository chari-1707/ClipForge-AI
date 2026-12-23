import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getDb } from "@clipforge/db";
import { CreateWorkspaceSchema, PLAN_LIMITS, slugifyWorkspaceName } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { handleApiError } from "@/lib/errors";

export async function GET() {
  try {
    const ctx = await requireAuthenticatedContext();
    const memberships = await getDb().workspaceMember.findMany({
      where: { userId: ctx.user.id },
      include: {
        workspace: {
          include: {
            _count: { select: { videos: true, members: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      workspaces: memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        slug: m.workspace.slug,
        isPersonal: m.workspace.isPersonal,
        planTier: m.workspace.planTier,
        role: m.role,
        creditBalance: m.workspace.creditBalance,
        monthlyCreditCap: m.workspace.monthlyCreditCap,
        storageUsedBytes: Number(m.workspace.storageUsedBytes),
        videoCount: m.workspace._count.videos,
        memberCount: m.workspace._count.members,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    const json = await req.json();
    const parsed = CreateWorkspaceSchema.parse(json);

    const slug = `${slugifyWorkspaceName(parsed.name) || "workspace"}-${randomBytes(3).toString("hex")}`;
    const freePlan = PLAN_LIMITS.FREE;

    const workspace = await getDb().$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: parsed.name,
          slug,
          isPersonal: false,
          planTier: "FREE",
          creditBalance: freePlan.monthlyCredits,
          monthlyCreditCap: freePlan.monthlyCredits,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: ws.id,
          userId: ctx.user.id,
          role: "OWNER",
        },
      });

      await tx.subscription.create({
        data: {
          workspaceId: ws.id,
          planTier: "FREE",
          status: "ACTIVE",
        },
      });

      return ws;
    });

    return NextResponse.json(
      {
        workspace: {
          id: workspace.id,
          name: workspace.name,
          slug: workspace.slug,
          isPersonal: workspace.isPersonal,
          planTier: workspace.planTier,
          creditBalance: workspace.creditBalance,
          monthlyCreditCap: workspace.monthlyCreditCap,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
