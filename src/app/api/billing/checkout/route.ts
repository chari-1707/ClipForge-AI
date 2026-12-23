import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { BillingCheckoutSchema, PLAN_LIMITS } from "@clipforge/shared";
import { requireAuthenticatedContext, assertRole } from "@/modules/auth/session";
import { getServerEnv } from "@/config/env";
import { handleApiError, serviceUnavailable } from "@/lib/errors";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedContext();
    assertRole(ctx.workspace.role, "OWNER");

    const env = getServerEnv();
    if (!env.STRIPE_SECRET_KEY) {
      throw serviceUnavailable(
        "Stripe is not configured. Add STRIPE_SECRET_KEY (test mode is $0) in .env to enable checkout."
      );
    }

    const body = await req.json();
    const { planTier } = BillingCheckoutSchema.parse(body);
    const plan = PLAN_LIMITS[planTier];

    const stripe = new Stripe(env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: ctx.user.email,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `ClipForge AI ${plan.name}`,
              description: `${plan.monthlyCredits} processing credits / month`,
            },
            unit_amount: plan.priceMonthlyUsd * 100,
            recurring: { interval: "month" },
          },
          quantity: 1,
        },
      ],
      metadata: {
        workspaceId: ctx.workspace.id,
        planTier,
      },
      success_url: `${env.NEXT_PUBLIC_APP_URL}/billing?checkout=success`,
      cancel_url: `${env.NEXT_PUBLIC_APP_URL}/billing?checkout=cancelled`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    return handleApiError(error);
  }
}
