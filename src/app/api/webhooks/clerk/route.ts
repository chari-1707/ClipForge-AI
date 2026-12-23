import { NextRequest, NextResponse } from "next/server";
import { Webhook } from "svix";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@clipforge/db";
import { upsertUserWithPersonalWorkspace } from "@/modules/auth/session";
import { handleApiError, serviceUnavailable } from "@/lib/errors";
import { logger } from "@/lib/logger";

const ClerkWebhookEventSchema = z.object({
  type: z.string(),
  data: z.object({
    id: z.string(),
    email_addresses: z
      .array(
        z.object({
          id: z.string(),
          email_address: z.string(),
        })
      )
      .optional(),
    primary_email_address_id: z.string().nullable().optional(),
    first_name: z.string().nullable().optional(),
    last_name: z.string().nullable().optional(),
    username: z.string().nullable().optional(),
    image_url: z.string().nullable().optional(),
  }),
});

export async function POST(req: NextRequest) {
  try {
    const webhookSecret = process.env.CLERK_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      throw serviceUnavailable("CLERK_WEBHOOK_SECRET is not configured.");
    }
    if (!isDatabaseConfigured()) {
      throw serviceUnavailable("DATABASE_URL is not configured.");
    }

    const svixId = req.headers.get("svix-id");
    const svixTimestamp = req.headers.get("svix-timestamp");
    const svixSignature = req.headers.get("svix-signature");

    if (!svixId || !svixTimestamp || !svixSignature) {
      return NextResponse.json(
        { error: "Missing Svix webhook headers", code: "INVALID_SIGNATURE" },
        { status: 400 }
      );
    }

    const body = await req.text();
    const verifier = new Webhook(webhookSecret);

    try {
      verifier.verify(body, {
        "svix-id": svixId,
        "svix-timestamp": svixTimestamp,
        "svix-signature": svixSignature,
      });
    } catch {
      return NextResponse.json(
        { error: "Invalid webhook signature", code: "INVALID_SIGNATURE" },
        { status: 400 }
      );
    }

    const event = ClerkWebhookEventSchema.parse(JSON.parse(body));

    if (event.type === "user.created" || event.type === "user.updated") {
      const email =
        event.data.email_addresses?.find(
          (e) => e.id === event.data.primary_email_address_id
        )?.email_address ?? event.data.email_addresses?.[0]?.email_address;

      if (email) {
        const name = [event.data.first_name, event.data.last_name]
          .filter(Boolean)
          .join(" ")
          .trim();

        await upsertUserWithPersonalWorkspace({
          clerkUserId: event.data.id,
          email,
          name: name.length > 0 ? name : event.data.username ?? null,
          avatarUrl: event.data.image_url ?? null,
        });
      }
    } else if (event.type === "user.deleted") {
      await getDb().user.deleteMany({
        where: { clerkUserId: event.data.id },
      });
    }

    logger.info("Processed Clerk webhook event", { type: event.type });
    return NextResponse.json({ received: true });
  } catch (error) {
    return handleApiError(error);
  }
}
