"use client";

import { useState, type ReactNode } from "react";
import { DashboardSidebar } from "./sidebar";
import { DashboardTopbar } from "./topbar";

export function DashboardShell({
  clerkEnabled,
  userEmail,
  workspaceName,
  planTier,
  creditBalance,
  monthlyCreditCap,
  children,
}: {
  clerkEnabled: boolean;
  userEmail: string | null;
  workspaceName: string;
  planTier: string;
  creditBalance: number;
  monthlyCreditCap: number;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#09090b]">
      <DashboardSidebar
        workspaceName={workspaceName}
        planTier={planTier}
        creditBalance={creditBalance}
        monthlyCreditCap={monthlyCreditCap}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopbar
          clerkEnabled={clerkEnabled}
          userEmail={userEmail}
          onOpenMobile={() => setMobileOpen(true)}
        />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
