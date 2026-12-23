import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { getDb } from "@clipforge/db";
import { PLAN_LIMITS, type PlanTier } from "@clipforge/shared";
import { getServerEnv } from "@/config/env";
import { handleApiError, serviceUnavailable } from "@/lib/errors";
import { logger } from "@/lib/logger";

export async function POST(req: NextRequest) {
  try {
    const env = getServerEnv();
    if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
      throw serviceUnavailable("Stripe webhook secrets are not configured.");
    }

    const sig = req.headers.get("stripe-signature");
    if (!sig) {
      return NextResponse.json(
        { error: "Missing stripe-signature header", code: "INVALID_SIGNATURE" },
        { status: 400 }
      );
    }

    const body = await req.text();
    const stripe = new Stripe(env.STRIPE_SECRET_KEY);

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(body, sig, env.STRIPE_WEBHOOK_SECRET);
    } catch {
      return NextResponse.json(
        { error: "Invalid Stripe webhook signature", code: "INVALID_SIGNATURE" },
        { status: 400 }
      );
    }

    const db = getDb();

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const workspaceId = session.metadata?.workspaceId;
      const planTier = session.metadata?.planTier as PlanTier | undefined;

      if (workspaceId && (planTier === "PRO" || planTier === "BUSINESS")) {
        const plan = PLAN_LIMITS[planTier];
        await db.$transaction([
          db.workspace.update({
            where: { id: workspaceId },
            data: {
              planTier,
              monthlyCreditCap: plan.monthlyCredits,
              creditBalance: plan.monthlyCredits,
            },
          }),
          db.subscription.upsert({
            where: { workspaceId },
            create: {
              workspaceId,
              planTier,
              status: "ACTIVE",
              stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
              stripeSubscriptionId:
                typeof session.subscription === "string" ? session.subscription : null,
            },
            update: {
              planTier,
              status: "ACTIVE",
              stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
              stripeSubscriptionId:
                typeof session.subscription === "string" ? session.subscription : null,
            },
          }),
        ]);
      }
    } else if (event.type === "customer.subscription.deleted") {
      const sub = event.data.object as Stripe.Subscription;
      const existing = await db.subscription.findUnique({
        where: { stripeSubscriptionId: sub.id },
      });
      if (existing) {
        const free = PLAN_LIMITS.FREE;
        await db.$transaction([
          db.subscription.update({
            where: { id: existing.id },
            data: { planTier: "FREE", status: "CANCELLED" },
          }),
          db.workspace.update({
            where: { id: existing.workspaceId },
            data: {
              planTier: "FREE",
              monthlyCreditCap: free.monthlyCredits,
            },
          }),
        ]);
      }
    }

    logger.info("Processed verified Stripe webhook", { type: event.type });
    return NextResponse.json({ received: true });
  } catch (error) {
    return handleApiError(error);
  }
}
