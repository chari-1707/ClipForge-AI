import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { getDashboardSnapshot } from "@/modules/dashboard/queries";
import { PLAN_LIMITS } from "@clipforge/shared";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const snapshot = await getDashboardSnapshot();

  return (
    <DashboardShell
      clerkEnabled={snapshot.configured.clerk}
      userEmail={snapshot.user?.email ?? null}
      workspaceName={snapshot.workspace?.name ?? "ClipForge Workspace"}
      planTier={snapshot.workspace?.planTier ?? "FREE"}
      creditBalance={snapshot.workspace?.creditBalance ?? PLAN_LIMITS.FREE.monthlyCredits}
      monthlyCreditCap={snapshot.workspace?.monthlyCreditCap ?? PLAN_LIMITS.FREE.monthlyCredits}
    >
      {children}
    </DashboardShell>
  );
}
