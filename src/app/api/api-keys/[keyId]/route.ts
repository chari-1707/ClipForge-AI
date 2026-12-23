import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { requireAuthenticatedContext, assertRole } from "@/modules/auth/session";
import { handleApiError, notFound } from "@/lib/errors";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ keyId: string }> }
) {
  try {
    const ctx = await requireAuthenticatedContext();
    assertRole(ctx.workspace.role, "ADMIN");
    const { keyId } = await context.params;

    const existing = await getDb().apiKey.findFirst({
      where: { id: keyId, workspaceId: ctx.workspace.id, revokedAt: null },
    });
    if (!existing) throw notFound("API key not found.");

    await getDb().apiKey.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return NextResponse.json({ revoked: true });
  } catch (error) {
    return handleApiError(error);
  }
}
