"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  CreditCard,
  Film,
  Layers,
  LayoutDashboard,
  Settings,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Progress } from "@/components/ui/progress";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

const ICONS = {
  "layout-dashboard": LayoutDashboard,
  upload: Upload,
  film: Film,
  sparkles: Sparkles,
  activity: Activity,
  layers: Layers,
  "credit-card": CreditCard,
  settings: Settings,
} as const;

export interface SidebarProps {
  workspaceName: string;
  planTier: string;
  creditBalance: number;
  monthlyCreditCap: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function DashboardSidebar({
  workspaceName,
  planTier,
  creditBalance,
  monthlyCreditCap,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const creditPercent =
    monthlyCreditCap > 0 ? Math.round((creditBalance / monthlyCreditCap) * 100) : 0;

  const content = (
    <div className="flex h-full flex-col bg-[#0b0b0f]">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-white/[0.06] px-5">
        <Link href="/" onClick={onCloseMobile}>
          <Logo showBadge />
        </Link>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Workspace Card */}
      <div className="px-3 pt-4">
        <Link
          href="/workspaces"
          onClick={onCloseMobile}
          className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#111116] px-3 py-2.5 transition-colors hover:border-white/[0.14]"
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#f4f4f5]">
              {workspaceName}
            </p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
              {planTier} PLAN
            </p>
          </div>
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#10b981]" />
        </Link>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Dashboard">
        {siteConfig.navigation.dashboard.map((group) => (
          <div key={group.group}>
            <p className="mb-2 px-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#52525b]">
              {group.group}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active =
                  item.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-white/[0.07] text-[#f4f4f5]"
                        : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f4f4f5]"
                    )}
                  >
                    {active && (
                      <span className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-[#3b82f6]" />
                    )}
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        active
                          ? "text-[#60a5fa]"
                          : "text-[#71717a] group-hover:text-[#a1a1aa]"
                      )}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Credit Meter */}
      <div className="border-t border-white/[0.06] p-3">
        <div className="rounded-lg border border-white/[0.07] bg-[#101015] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#d4d4d8]">Credits</span>
            <span className="font-mono text-[11px] tabular-nums text-[#a1a1aa]">
              {creditBalance} / {monthlyCreditCap}
            </span>
          </div>
          <Progress value={creditPercent} className="mt-2.5" />
          <div className="mt-2.5 flex items-center justify-between">
            <span className="font-mono text-[10px] text-[#71717a]">
              {creditPercent}% remaining
            </span>
            <Link
              href="/billing"
              className="text-[11px] font-medium text-[#60a5fa] hover:text-[#93c5fd]"
            >
              Manage
            </Link>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-white/[0.06] lg:block">
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-64 border-r border-white/[0.08]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
