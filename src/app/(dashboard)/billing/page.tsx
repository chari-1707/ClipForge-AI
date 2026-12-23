import { isClerkConfigured, isDatabaseEnvConfigured } from "@/config/env";
import { SetupBanner } from "@/components/shared/setup-banner";
import { BillingClient } from "@/components/billing/billing-client";

export const dynamic = "force-dynamic";

export default function BillingPage() {
    const missing: string[] = [];
    if (!isClerkConfigured()) missing.push("Clerk keys");
    if (!isDatabaseEnvConfigured()) missing.push("DATABASE_URL");

    return (
        <div className="space-y-6">
            <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
                    Usage & Subscriptions
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
                    Billing & Credits
                </h1>
                <p className="mt-1.5 text-sm text-[#a1a1aa]">
                    Real workspace credit ledger, storage quotas, and verified Stripe checkout (test mode is \$0).
                </p>
            </div>

            <SetupBanner missing={missing} />
            <BillingClient enabled={missing.length === 0} />
        </div>
    );
}
