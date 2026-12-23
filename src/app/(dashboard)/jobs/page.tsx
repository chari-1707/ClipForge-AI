import { isClerkConfigured, isDatabaseEnvConfigured } from "@/config/env";
import { SetupBanner } from "@/components/shared/setup-banner";
import { JobsMonitorClient } from "@/components/jobs/jobs-monitor-client";

export const dynamic = "force-dynamic";

export default function JobsPage() {
  const missing: string[] = [];
  if (!isClerkConfigured()) missing.push("Clerk keys");
  if (!isDatabaseEnvConfigured()) missing.push("DATABASE_URL / DIRECT_URL");

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
          Background Orchestration
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
          Processing Queue
        </h1>
        <p className="mt-1.5 text-sm text-[#a1a1aa]">
          Live BullMQ queue monitor with worker heartbeat, stage progress, retries, and cooperative cancellation.
        </p>
      </div>

      <SetupBanner missing={missing} />

      <JobsMonitorClient enabled={missing.length === 0} />
    </div>
  );
}
