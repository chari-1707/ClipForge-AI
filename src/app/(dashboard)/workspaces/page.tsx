import { isClerkConfigured, isDatabaseEnvConfigured } from "@/config/env";
import { SetupBanner } from "@/components/shared/setup-banner";
import { WorkspacesClient } from "@/components/workspaces/workspaces-client";

export const dynamic = "force-dynamic";

export default function WorkspacesPage() {
  const missing: string[] = [];
  if (!isClerkConfigured()) missing.push("Clerk keys");
  if (!isDatabaseEnvConfigured()) missing.push("DATABASE_URL");

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
          Multi-Tenancy & RBAC
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
          Workspaces
        </h1>
        <p className="mt-1.5 text-sm text-[#a1a1aa]">
          Manage personal and team workspaces with role-based permissions (OWNER, ADMIN, MEMBER).
        </p>
      </div>

      <SetupBanner missing={missing} />
      <WorkspacesClient enabled={missing.length === 0} />
    </div>
  );
}
