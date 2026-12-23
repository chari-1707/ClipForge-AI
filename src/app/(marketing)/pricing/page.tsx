import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PLAN_LIMITS, formatBytes } from "@clipforge/shared";

const TIERS = [
  {
    key: "FREE" as const,
    highlighted: false,
    description: "Built for portfolio evaluation, personal projects, and testing real FFmpeg + AI pipelines.",
    features: [
      `Up to ${PLAN_LIMITS.FREE.maxVideos} videos`,
      `${formatBytes(PLAN_LIMITS.FREE.maxStorageBytes, 0)} workspace storage`,
      `${PLAN_LIMITS.FREE.monthlyCredits} processing credits / mo`,
      `${formatBytes(PLAN_LIMITS.FREE.maxVideoSizeBytes, 0)} max upload per video`,
      "FFmpeg compression (H.264 & H.265)",
      "Transcription, SRT/VTT editor & RAG chat",
    ],
    cta: "Start Free",
  },
  {
    key: "PRO" as const,
    highlighted: true,
    description: "Designed for solo creators and engineers running frequent batch transcoding and translation.",
    features: [
      `Up to ${PLAN_LIMITS.PRO.maxVideos} videos`,
      `${formatBytes(PLAN_LIMITS.PRO.maxStorageBytes, 0)} workspace storage`,
      `${PLAN_LIMITS.PRO.monthlyCredits.toLocaleString()} processing credits / mo`,
      `${formatBytes(PLAN_LIMITS.PRO.maxVideoSizeBytes, 0)} max upload per video`,
      `Up to ${PLAN_LIMITS.PRO.maxMembers} workspace members`,
      "Priority worker queue allocation",
    ],
    cta: "Select Pro",
  },
  {
    key: "BUSINESS" as const,
    highlighted: false,
    description: "Team-ready architecture with RBAC workspaces, higher quotas, and API key management.",
    features: [
      `Up to ${PLAN_LIMITS.BUSINESS.maxVideos.toLocaleString()} videos`,
      `${formatBytes(PLAN_LIMITS.BUSINESS.maxStorageBytes, 0)} workspace storage`,
      `${PLAN_LIMITS.BUSINESS.monthlyCredits.toLocaleString()} processing credits / mo`,
      `${formatBytes(PLAN_LIMITS.BUSINESS.maxVideoSizeBytes, 0)} max upload per video`,
      `Up to ${PLAN_LIMITS.BUSINESS.maxMembers} workspace members`,
      "Dedicated concurrency & audit trail",
    ],
    cta: "Select Studio",
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <Badge variant="neutral" className="font-mono uppercase tracking-wider">
          Pricing Architecture
        </Badge>
        <h1 className="mt-4 text-4xl font-semibold tracking-[-0.035em] text-[#f4f4f5] sm:text-5xl">
          Predictable tiers built on real usage metering.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#a1a1aa] sm:text-base">
          Quotas and credits are enforced server-side against your workspace ledger.
          Stripe billing integration arrives in Milestone 9 (test mode supported for \$0).
        </p>
      </div>

      <div className="mt-14 grid gap-5 lg:grid-cols-3">
        {TIERS.map((tier) => {
          const plan = PLAN_LIMITS[tier.key];
          return (
            <div
              key={tier.key}
              className={`studio-card flex flex-col justify-between rounded-2xl p-7 ${
                tier.highlighted
                  ? "border-[#3b82f6]/45 bg-[#101219] shadow-[0_0_0_1px_rgba(59,130,246,0.18),0_24px_60px_-24px_rgba(59,130,246,0.28)]"
                  : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#f4f4f5]">
                    {plan.name}
                  </h2>
                  {tier.highlighted && <Badge variant="accent">Recommended</Badge>}
                </div>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[#f4f4f5]">
                    ${plan.priceMonthlyUsd}
                  </span>
                  <span className="text-xs text-[#71717a]">/ month</span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#a1a1aa]">
                  {tier.description}
                </p>

                <ul className="mt-6 space-y-3 border-t border-white/[0.07] pt-6">
                  {tier.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-xs text-[#d4d4d8]"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#60a5fa]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                variant={tier.highlighted ? "accent" : "secondary"}
                className="mt-8 w-full"
                asChild
              >
                <Link href="/sign-up">
                  {tier.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
