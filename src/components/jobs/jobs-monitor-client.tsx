"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  Ban,
  Cpu,
  Loader2,
  RefreshCw,
  RotateCcw,
  Server,
} from "lucide-react";
import { toast } from "sonner";
import { QueueNames, type WorkerHeartbeat } from "@clipforge/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface JobTaskItem {
  id: string;
  name: string;
  sequence: number;
  status: string;
  progress: number;
  errorMessage: string | null;
}

interface JobItem {
  id: string;
  videoId: string;
  videoTitle: string;
  type: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  queueName: string;
  attempts: number;
  maxAttempts: number;
  errorMessage: string | null;
  cancelRequested: boolean;
  createdAt: string;
  tasks: JobTaskItem[];
}

interface ListJobsResponse {
  jobs: JobItem[];
  activeCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface WorkerStatusResponse {
  redisConfigured: boolean;
  online: boolean;
  heartbeat: WorkerHeartbeat | null;
}

const STATUS_FILTERS = ["ALL", "QUEUED", "PROCESSING", "COMPLETED", "FAILED", "CANCELLED"] as const;

export function JobsMonitorClient({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");

  const workerQuery = useQuery<WorkerStatusResponse>({
    queryKey: ["worker-status"],
    queryFn: async () => {
      const res = await fetch("/api/worker/status");
      if (!res.ok) throw new Error("Could not fetch worker status.");
      return (await res.json()) as WorkerStatusResponse;
    },
    refetchInterval: 10_000,
  });

  const jobsQuery = useQuery<ListJobsResponse>({
    queryKey: ["jobs", { status: statusFilter }],
    enabled,
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (statusFilter !== "ALL") sp.set("status", statusFilter);
      sp.set("limit", "25");

      const res = await fetch(`/api/jobs?${sp.toString()}`);
      const json = (await res.json()) as ListJobsResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load processing jobs.");
      return json;
    },
    refetchInterval: (query) =>
      (query.state.data?.activeCount ?? 0) > 0 ? 3_000 : 15_000,
  });

  const retryMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const res = await fetch(`/api/jobs/${jobId}/retry`, { method: "POST" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Retry failed.");
    },
    onSuccess: () => {
      toast.success("Job re-queued for execution");
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not retry job.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const res = await fetch(`/api/jobs/${jobId}/cancel`, { method: "POST" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Cancel failed.");
    },
    onSuccess: () => {
      toast.info("Cancellation requested");
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not cancel job.");
    },
  });

  const worker = workerQuery.data;
  const jobs = jobsQuery.data?.jobs ?? [];

  return (
    <div className="space-y-6">
      {/* Live Worker Heartbeat Card */}
      <div className="studio-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3.5">
            <div
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                worker?.online
                  ? "border-[#10b981]/30 bg-[#10b981]/10 text-[#6ee7b7]"
                  : "border-white/[0.1] bg-[#14141b] text-[#a1a1aa]"
              )}
            >
              <Server className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-sm font-semibold text-[#f4f4f5]">
                  Background Worker Status
                </h2>
                <Badge variant={worker?.online ? "success" : "warning"}>
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      worker?.online ? "bg-[#10b981]" : "bg-[#f59e0b]"
                    )}
                  />
                  {worker?.online
                    ? "Online"
                    : worker?.redisConfigured
                      ? "Offline — waiting for worker"
                      : "Redis Not Configured"}
                </Badge>
              </div>

              <p className="mt-1 font-mono text-[11px] text-[#71717a]">
                {worker?.heartbeat
                  ? `${worker.heartbeat.workerId} · FFmpeg ${worker.heartbeat.ffmpegVersion ?? "not found"} · concurrency FFmpeg=${worker.heartbeat.concurrencyFfmpeg}, AI=${worker.heartbeat.concurrencyAi}`
                  : "Run `docker compose up` or `npm run worker:dev` with REDIS_URL and DATABASE_URL to connect."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.values(QueueNames).map((q) => (
              <span
                key={q}
                className="rounded-md border border-white/[0.08] bg-[#0a0a0e] px-2.5 py-1 font-mono text-[10px] text-[#a1a1aa]"
              >
                {q}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Filters + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={cn(
                "rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer",
                statusFilter === status
                  ? "border-[#3b82f6]/40 bg-[#3b82f6]/15 text-[#93c5fd]"
                  : "border-white/[0.08] bg-[#101015] text-[#71717a] hover:text-[#d4d4d8]"
              )}
            >
              {status}
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void workerQuery.refetch();
            void jobsQuery.refetch();
          }}
          disabled={jobsQuery.isFetching}
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", jobsQuery.isFetching && "animate-spin")}
          />
          Refresh
        </Button>
      </div>

      {!enabled && (
        <EmptyState
          icon={<Cpu className="h-5 w-5" />}
          title="Configure Clerk, Neon, and Redis to inspect live jobs"
          description="ProcessingJob records and BullMQ queue telemetry require DATABASE_URL and REDIS_URL in .env."
          action={
            <Button variant="secondary" size="sm" asChild>
              <Link href="/settings">Check Integration Readiness</Link>
            </Button>
          }
          className="py-16"
        />
      )}

      {enabled && jobsQuery.isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="studio-card rounded-xl p-5">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="mt-3 h-2 w-full" />
            </div>
          ))}
        </div>
      )}

      {enabled && jobsQuery.isError && (
        <div className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/[0.08] p-5 text-xs text-[#fca5a5]">
          {jobsQuery.error instanceof Error ? jobsQuery.error.message : "Could not load jobs."}
        </div>
      )}

      {enabled && !jobsQuery.isLoading && !jobsQuery.isError && jobs.length === 0 && (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="No processing jobs yet"
          description="Compression, transcription, subtitle burn-in, embedding, and clip extraction jobs queued from any video will appear here with real-time progress."
          action={
            <Button variant="secondary" size="sm" asChild>
              <Link href="/videos">Open Video Library</Link>
            </Button>
          }
          className="py-16"
        />
      )}

      {/* Job Cards */}
      {enabled && jobs.length > 0 && (
        <div className="space-y-3">
          {jobs.map((job) => {
            const canRetry = job.status === "FAILED" || job.status === "CANCELLED";
            const canCancel =
              job.status === "QUEUED" ||
              job.status === "DOWNLOADING" ||
              job.status === "PROCESSING" ||
              job.status === "COMPRESSING" ||
              job.status === "TRANSCRIBING" ||
              job.status === "GENERATING_OUTPUTS";

            return (
              <div key={job.id} className="studio-card rounded-xl p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/videos/${job.videoId}`}
                        className="truncate text-sm font-semibold text-[#f4f4f5] hover:text-[#60a5fa]"
                      >
                        {job.videoTitle}
                      </Link>
                      <StatusBadge status={job.status} />
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {job.type}
                      </Badge>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#71717a] tabular-nums">
                      queue: {job.queueName} · attempt {job.attempts}/{job.maxAttempts} ·{" "}
                      {new Date(job.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {canRetry && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => retryMutation.mutate(job.id)}
                        disabled={retryMutation.isPending}
                      >
                        {retryMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        Retry
                      </Button>
                    )}
                    {canCancel && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => cancelMutation.mutate(job.id)}
                        disabled={cancelMutation.isPending || job.cancelRequested}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {job.cancelRequested ? "Cancelling…" : "Cancel"}
                      </Button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-[#a1a1aa]">
                      {job.stageLabel ?? job.status}
                    </span>
                    <span className="font-mono tabular-nums text-[#d4d4d8]">
                      {job.progress}%
                    </span>
                  </div>
                  <Progress
                    value={job.progress}
                    barClassName={
                      job.status === "COMPLETED"
                        ? "bg-[#10b981]"
                        : job.status === "FAILED"
                          ? "bg-[#ef4444]"
                          : "bg-[#3b82f6]"
                    }
                  />
                </div>

                {/* Stage Tasks */}
                {job.tasks.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {job.tasks.map((task) => (
                      <span
                        key={task.id}
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-[10px]",
                          task.status === "COMPLETED"
                            ? "border-[#10b981]/25 bg-[#10b981]/10 text-[#6ee7b7]"
                            : task.status === "FAILED"
                              ? "border-[#ef4444]/25 bg-[#ef4444]/10 text-[#fca5a5]"
                              : task.status === "PROCESSING" || task.status === "DOWNLOADING"
                                ? "border-[#3b82f6]/30 bg-[#3b82f6]/10 text-[#93c5fd]"
                                : "border-white/[0.07] bg-white/[0.03] text-[#71717a]"
                        )}
                      >
                        {task.sequence}. {task.name}
                      </span>
                    ))}
                  </div>
                )}

                {job.errorMessage && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#ef4444]/25 bg-[#ef4444]/[0.07] p-3 text-xs text-[#fca5a5]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="leading-relaxed">{job.errorMessage}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
