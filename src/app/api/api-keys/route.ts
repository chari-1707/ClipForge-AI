import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { CreateApiKeySchema } from "@clipforge/shared";
import { requireAuthenticatedContext, assertRole } from "@/modules/auth/session";
import { encryptSecret, generateApiKey } from "@/lib/crypto";
import { handleApiError } from "@/lib/errors";

export async function GET() {
  try {
    const ctx = await requireAuthenticatedContext();
    const keys = await getDb().apiKey.findMany({
      where: { workspaceId: ctx.workspace.id, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      apiKeys: keys.map((k) => ({
        ...k,
        lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
        createdAt: k.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    assertRole(ctx.workspace.role, "ADMIN");

    const json = await req.json();
    const { name } = CreateApiKeySchema.parse(json);
    const { rawKey, keyPrefix, keyHash } = generateApiKey();
    const encKey = process.env.ENCRYPTION_KEY?.trim();

    const created = await getDb().apiKey.create({
      data: {
        workspaceId: ctx.workspace.id,
        createdById: ctx.user.id,
        name,
        keyPrefix,
        keyHash,
        encryptedKey: encKey ? encryptSecret(rawKey, encKey) : null,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        createdAt: true,
      },
    });

    // Return plaintext key ONCE on creation; never stored unencrypted
    return NextResponse.json(
      {
        apiKey: {
          ...created,
          createdAt: created.createdAt.toISOString(),
        },
        secretKey: rawKey,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
