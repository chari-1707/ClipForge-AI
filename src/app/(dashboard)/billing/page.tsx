import { CreditCard } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";

export default function BillingPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
            Usage & Subscriptions
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5]">
            Billing & Credits
          </h1>
        </div>
        <Badge variant="outline" className="font-mono">
          Milestone 9
        </Badge>
      </div>

      <EmptyState
        icon={<CreditCard className="h-5 w-5" />}
        title="Usage metering & Stripe test mode"
        description="Subscription and UsageRecord tables are already defined in Prisma. Verified Stripe webhook integration arrives in Milestone 9 once core video & AI features are complete."
        className="py-20"
      />
    </div>
  );
}
