"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PLAN_LIMITS, formatBytes } from "@clipforge/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/shared/empty-state";

interface BillingSummary {
  stripeConfigured: boolean;
  workspace: {
    id: string;
    name: string;
    planTier: "FREE" | "PRO" | "BUSINESS";
    creditBalance: number;
    monthlyCreditCap: number;
    storageUsedBytes: number;
    maxStorageBytes: number;
    videoCount: number;
    maxVideos: number;
    processingMinutes: number;
  };
  usageRecords: Array<{
    id: string;
    metric: string;
    quantity: number;
    creditsCharged: number;
    createdAt: string;
  }>;
}

export function BillingClient({ enabled }: { enabled: boolean }) {
  const summaryQuery = useQuery<BillingSummary>({
    queryKey: ["billing-summary"],
    enabled,
    queryFn: async () => {
      const res = await fetch("/api/billing/summary");
      const json = (await res.json()) as BillingSummary & { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load billing summary.");
      return json;
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async (planTier: "PRO" | "BUSINESS") => {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planTier }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Could not start Stripe checkout.");
      }
      return json.url;
    },
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Checkout failed."),
  });

  if (!enabled) {
    return (
      <EmptyState
        icon={<CreditCard className="h-5 w-5" />}
        title="Configure Clerk & Neon to view billing & usage"
        description="Real credit balances, storage quotas, and idempotent usage ledger records load directly from PostgreSQL."
        className="py-16"
      />
    );
  }

  const data = summaryQuery.data;
  if (!data) {
    return (
      <div className="studio-card rounded-2xl p-8 text-center text-xs text-[#71717a]">
        Loading usage ledger…
      </div>
    );
  }

  const { workspace, usageRecords, stripeConfigured } = data;
  const creditPct =
    workspace.monthlyCreditCap > 0
      ? Math.round((workspace.creditBalance / workspace.monthlyCreditCap) * 100)
      : 0;
  const storagePct =
    workspace.maxStorageBytes > 0
      ? Math.min(100, Math.round((workspace.storageUsedBytes / workspace.maxStorageBytes) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Live Quotas */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="studio-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#a1a1aa]">Credit Balance</span>
            <Badge variant="accent" className="font-mono">
              {workspace.planTier}
            </Badge>
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#f4f4f5]">
            {workspace.creditBalance} / {workspace.monthlyCreditCap}
          </p>
          <Progress value={creditPct} className="mt-3" />
        </div>

        <div className="studio-card rounded-2xl p-5">
          <span className="text-xs text-[#a1a1aa]">Storage Quota</span>
          <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#f4f4f5]">
            {formatBytes(workspace.storageUsedBytes)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#71717a]">
            of {formatBytes(workspace.maxStorageBytes, 0)} ({workspace.videoCount}/{workspace.maxVideos} videos)
          </p>
          <Progress value={storagePct} className="mt-2.5" />
        </div>

        <div className="studio-card rounded-2xl p-5">
          <span className="text-xs text-[#a1a1aa]">Processing Minutes</span>
          <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#f4f4f5]">
            {workspace.processingMinutes.toFixed(1)} min
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#71717a]">
            Atomic ledger enforced server-side
          </p>
        </div>
      </div>

      {/* Upgrade Plans (Real Stripe Test Mode only) */}
      <div className="grid gap-4 md:grid-cols-2">
        {(["PRO", "BUSINESS"] as const).map((tier) => {
          const plan = PLAN_LIMITS[tier];
          const isCurrent = workspace.planTier === tier;
          return (
            <div key={tier} className="studio-card flex items-center justify-between gap-4 rounded-xl p-5">
              <div>
                <h3 className="text-sm font-semibold text-[#f4f4f5]">
                  {plan.name} — ${plan.priceMonthlyUsd}/mo
                </h3>
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  {plan.monthlyCredits.toLocaleString()} credits · {formatBytes(plan.maxStorageBytes, 0)} · up to {plan.maxMembers} members
                </p>
              </div>
              <Button
                size="sm"
                variant={isCurrent ? "outline" : "default"}
                disabled={isCurrent || !stripeConfigured || checkoutMutation.isPending}
                onClick={() => checkoutMutation.mutate(tier)}
              >
                {checkoutMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                )}
                {isCurrent
                  ? "Current"
                  : stripeConfigured
                    ? "Upgrade"
                    : "Stripe Not Set"}
              </Button>
            </div>
          );
        })}
      </div>

      {/* Usage Ledger */}
      <div className="studio-card overflow-x-auto rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-[#f4f4f5]">Usage Ledger</h3>
        <p className="mt-0.5 text-xs text-[#71717a]">
          Negative credits represent automatic refunds on failed dispatch or queued cancellations.
        </p>

        {usageRecords.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#71717a]">
            No ledger records yet.
          </p>
        ) : (
          <table className="mt-4 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                <th className="pb-2.5 pr-4">Metric</th>
                <th className="pb-2.5 pr-4">Qty</th>
                <th className="pb-2.5 pr-4">Credits</th>
                <th className="pb-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {usageRecords.map((rec) => (
                <tr key={rec.id}>
                  <td className="py-2.5 pr-4 font-mono text-[#e4e4e7]">{rec.metric}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-[#a1a1aa]">
                    {rec.quantity}
                  </td>
                  <td
                    className={`py-2.5 pr-4 font-mono tabular-nums ${
                      rec.creditsCharged < 0 ? "text-[#10b981]" : "text-[#d4d4d8]"
                    }`}
                  >
                    {rec.creditsCharged > 0 ? `−${rec.creditsCharged}` : rec.creditsCharged < 0 ? `+${Math.abs(rec.creditsCharged)}` : "0"}
                  </td>
                  <td className="py-2.5 font-mono text-[#71717a]">
                    {new Date(rec.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
