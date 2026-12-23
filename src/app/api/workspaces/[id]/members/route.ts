import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { AddWorkspaceMemberSchema, PLAN_LIMITS } from "@clipforge/shared";
import { requireWorkspaceAccess } from "@/modules/auth/session";
import { AppError, handleApiError, notFound } from "@/lib/errors";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireWorkspaceAccess(id, "MEMBER");

    const members = await getDb().workspaceMember.findMany({
      where: { workspaceId: ctx.workspace.id },
      include: {
        user: { select: { id: true, email: true, name: true, avatarUrl: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      members: members.map((m) => ({
        id: m.id,
        role: m.role,
        userId: m.user.id,
        email: m.user.email,
        name: m.user.name,
        avatarUrl: m.user.avatarUrl,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireWorkspaceAccess(id, "ADMIN");
    const json = await req.json();
    const input = AddWorkspaceMemberSchema.parse(json);
    const db = getDb();

    const maxMembers = PLAN_LIMITS[ctx.workspace.planTier].maxMembers;
    const memberCount = await db.workspaceMember.count({
      where: { workspaceId: ctx.workspace.id },
    });

    if (memberCount >= maxMembers) {
      throw new AppError(
        `Member limit (${maxMembers}) reached for the ${PLAN_LIMITS[ctx.workspace.planTier].name} plan.`,
        403,
        "MEMBER_LIMIT_REACHED"
      );
    }

    const user = await db.user.findUnique({
      where: { email: input.email.toLowerCase() },
      select: { id: true, email: true, name: true, avatarUrl: true },
    });

    if (!user) {
      throw notFound(
        "No ClipForge account found for that email. Ask them to sign in once first."
      );
    }

    const member = await db.workspaceMember.upsert({
      where: {
        workspaceId_userId: { workspaceId: ctx.workspace.id, userId: user.id },
      },
      create: {
        workspaceId: ctx.workspace.id,
        userId: user.id,
        role: input.role,
      },
      update: {
        role: input.role,
      },
    });

    return NextResponse.json(
      {
        member: {
          id: member.id,
          role: member.role,
          userId: user.id,
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
          createdAt: member.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
