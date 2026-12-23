import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { requireWorkspaceAccess } from "@/modules/auth/session";
import { AppError, handleApiError, notFound } from "@/lib/errors";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { id, memberId } = await context.params;
    const ctx = await requireWorkspaceAccess(id, "ADMIN");
    const db = getDb();

    const target = await db.workspaceMember.findFirst({
      where: { id: memberId, workspaceId: ctx.workspace.id },
    });
    if (!target) {
      throw notFound("Workspace member not found.");
    }

    if (target.role === "OWNER") {
      const owners = await db.workspaceMember.count({
        where: { workspaceId: ctx.workspace.id, role: "OWNER" },
      });
      if (owners <= 1) {
        throw new AppError(
          "Cannot remove the last OWNER of a workspace.",
          409,
          "LAST_OWNER"
        );
      }
    }

    await db.workspaceMember.delete({ where: { id: target.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
