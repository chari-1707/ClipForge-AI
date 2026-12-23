"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { WorkerHeartbeat } from "@clipforge/shared";

interface WorkerStatusResponse {
  redisConfigured: boolean;
  online: boolean;
  heartbeat: WorkerHeartbeat | null;
}

export function WorkerStatusBadge() {
  const { data } = useQuery<WorkerStatusResponse>({
    queryKey: ["worker-status"],
    queryFn: async () => {
      const res = await fetch("/api/worker/status");
      if (!res.ok) throw new Error("Failed to check worker status");
      return (await res.json()) as WorkerStatusResponse;
    },
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  const dotColor = !data
    ? "bg-[#71717a]"
    : data.online
      ? "bg-[#10b981]"
      : data.redisConfigured
        ? "bg-[#f59e0b]"
        : "bg-[#71717a]";

  const label = !data
    ? "Checking worker…"
    : data.online
      ? "Worker Online"
      : data.redisConfigured
        ? "Worker Offline"
        : "Redis Not Set";

  return (
    <Link
      href="/jobs"
      className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#101015] px-3 py-1 font-mono text-[10px] text-[#a1a1aa] transition-colors hover:border-white/[0.16] hover:text-[#f4f4f5] md:flex"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      {label}
    </Link>
  );
}
