import { NextResponse } from "next/server";
import { getDb } from "@clipforge/db";
import { PLAN_LIMITS } from "@clipforge/shared";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { handleApiError } from "@/lib/errors";

export async function GET() {
  try {
    const ctx = await requireAuthenticatedContext();
    const db = getDb();

    const [videoCount, subscription, usage] = await Promise.all([
      db.video.count({ where: { workspaceId: ctx.workspace.id } }),
      db.subscription.findUnique({ where: { workspaceId: ctx.workspace.id } }),
      db.usageRecord.findMany({
        where: { workspaceId: ctx.workspace.id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const limits = PLAN_LIMITS[ctx.workspace.planTier];

    return NextResponse.json({
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      workspace: {
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        planTier: ctx.workspace.planTier,
        creditBalance: ctx.workspace.creditBalance,
        monthlyCreditCap: ctx.workspace.monthlyCreditCap,
        storageUsedBytes: Number(ctx.workspace.storageUsedBytes),
        maxStorageBytes: limits.maxStorageBytes,
        videoCount,
        maxVideos: limits.maxVideos,
        processingMinutes: Math.round((ctx.workspace.processingSeconds / 60) * 10) / 10,
      },
      subscription: subscription
        ? {
            status: subscription.status,
            planTier: subscription.planTier,
            currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          }
        : null,
      usageRecords: usage.map((u) => ({
        id: u.id,
        metric: u.metric,
        quantity: u.quantity,
        creditsCharged: u.creditsCharged,
        metadataJson: u.metadataJson,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
