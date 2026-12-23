"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Gauge,
  Loader2,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  COMPRESSION_PRESETS,
  formatBytes,
  type CompressionPreset,
  type CompressionSettings,
} from "@clipforge/shared";
import type { SerializedVideo } from "@/modules/videos/service";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface AssetItem {
  id: string;
  kind: string;
  label: string | null;
  format: string | null;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  crf: number | null;
  encodingPreset: string | null;
  savingsPercent: number | null;
  processingMs: number | null;
  createdAt: string;
  playbackUrl: string | null;
  downloadUrl: string | null;
}

interface VideoJobItem {
  id: string;
  type: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  errorMessage: string | null;
  createdAt: string;
}

const PRESET_CARDS: Array<{
  key: CompressionPreset;
  title: string;
  summary: string;
  meta: string;
}> = [
  {
    key: "FAST",
    title: "Fast",
    summary: "Quick H.264 encode with low CPU load. Ideal for fast previews.",
    meta: "H.264 · CRF 26 · veryfast",
  },
  {
    key: "BALANCED",
    title: "Balanced",
    summary: "Best quality-to-size ratio for web delivery and everyday streaming.",
    meta: "H.264 · CRF 23 · medium",
  },
  {
    key: "MAXIMUM",
    title: "Maximum",
    summary: "Smallest output using H.265. Slower encode, highest byte savings.",
    meta: "H.265 · CRF 28 · slow · 720p",
  },
  {
    key: "CUSTOM",
    title: "Custom",
    summary: "Full control over codec, CRF, preset, resolution, and bitrate.",
    meta: "Manual tuning",
  },
];

const RESOLUTION_OPTIONS = [
  { label: "Source / Max 4K", w: null, h: null },
  { label: "1080p (1920×1080)", w: 1920, h: 1080 },
  { label: "720p (1280×720)", w: 1280, h: 720 },
  { label: "480p (854×480)", w: 854, h: 480 },
] as const;

export function CompressionPanel({ video }: { video: SerializedVideo }) {
  const queryClient = useQueryClient();
  const [selectedPreset, setSelectedPreset] = useState<CompressionPreset>("BALANCED");
  const [custom, setCustom] = useState<CompressionSettings>({
    ...COMPRESSION_PRESETS.BALANCED,
    preset: "CUSTOM",
  });
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const assetsQuery = useQuery<{ assets: AssetItem[] }>({
    queryKey: ["video-assets", video.id],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${video.id}/assets`);
      const json = (await res.json()) as { assets?: AssetItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load outputs.");
      return { assets: json.assets ?? [] };
    },
  });

  const jobsQuery = useQuery<{ jobs: VideoJobItem[]; activeCount: number }>({
    queryKey: ["video-jobs", video.id, "COMPRESSION"],
    queryFn: async () => {
      const res = await fetch(`/api/jobs?videoId=${video.id}&type=COMPRESSION&limit=5`);
      const json = (await res.json()) as {
        jobs?: VideoJobItem[];
        activeCount?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load jobs.");
      return { jobs: json.jobs ?? [], activeCount: json.activeCount ?? 0 };
    },
    refetchInterval: (q) => ((q.state.data?.activeCount ?? 0) > 0 ? 2_500 : 12_000),
  });

  const startCompressionMutation = useMutation({
    mutationFn: async () => {
      const config =
        selectedPreset === "CUSTOM"
          ? { ...custom, preset: "CUSTOM" as const }
          : COMPRESSION_PRESETS[selectedPreset];

      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: video.id,
          type: "COMPRESSION",
          config,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to start compression job.");
      return json;
    },
    onSuccess: () => {
      toast.success("Compression job queued", {
        description: "Worker will encode and upload the output automatically.",
      });
      void queryClient.invalidateQueries({ queryKey: ["video-jobs", video.id] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not queue job.");
    },
  });

  const compressedAssets = (assetsQuery.data?.assets ?? []).filter(
    (a) => a.kind === "COMPRESSED"
  );
  const activeOutput =
    compressedAssets.find((a) => a.id === selectedAssetId) ?? compressedAssets[0] ?? null;

  const latestJob = jobsQuery.data?.jobs[0] ?? null;
  const activeSettings =
    selectedPreset === "CUSTOM" ? custom : COMPRESSION_PRESETS[selectedPreset];

  return (
    <div className="space-y-6">
      {/* Preset Picker */}
      <div className="studio-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-[#f4f4f5]">
              Compression Engine
            </h3>
            <p className="mt-0.5 text-xs text-[#a1a1aa]">
              Lower CRF = higher visual quality and larger file. Higher CRF = smaller file.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => startCompressionMutation.mutate()}
            disabled={startCompressionMutation.isPending}
          >
            {startCompressionMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            Compress Video
          </Button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PRESET_CARDS.map((card) => {
            const active = selectedPreset === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => setSelectedPreset(card.key)}
                className={cn(
                  "rounded-xl border p-4 text-left transition-all cursor-pointer",
                  active
                    ? "border-[#3b82f6]/50 bg-[#3b82f6]/[0.09]"
                    : "border-white/[0.08] bg-[#0b0b0f] hover:border-white/[0.16]"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#f4f4f5]">
                    {card.title}
                  </span>
                  {active && <CheckCircle2 className="h-3.5 w-3.5 text-[#60a5fa]" />}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[#a1a1aa]">
                  {card.summary}
                </p>
                <p className="mt-3 font-mono text-[10px] text-[#71717a]">
                  {card.meta}
                </p>
              </button>
            );
          })}
        </div>

        {/* Custom Controls */}
        {selectedPreset === "CUSTOM" && (
          <div className="mt-5 grid gap-4 rounded-xl border border-white/[0.08] bg-[#0a0a0e] p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                Video Codec
              </label>
              <select
                value={custom.videoCodec}
                onChange={(e) =>
                  setCustom((prev) => ({
                    ...prev,
                    videoCodec: e.target.value as "libx264" | "libx265",
                  }))
                }
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#121218] px-3 text-xs text-[#f4f4f5]"
              >
                <option value="libx264">H.264 (libx264 — best compatibility)</option>
                <option value="libx265">H.265 / HEVC (libx265 — smaller size)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                Encoding Preset
              </label>
              <select
                value={custom.encodingPreset}
                onChange={(e) =>
                  setCustom((prev) => ({
                    ...prev,
                    encodingPreset: e.target.value as CompressionSettings["encodingPreset"],
                  }))
                }
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#121218] px-3 text-xs text-[#f4f4f5]"
              >
                {["ultrafast", "veryfast", "fast", "medium", "slow", "slower"].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                Max Resolution
              </label>
              <select
                value={`${custom.maxWidth ?? "src"}x${custom.maxHeight ?? "src"}`}
                onChange={(e) => {
                  const chosen = RESOLUTION_OPTIONS.find(
                    (r) => `${r.w ?? "src"}x${r.h ?? "src"}` === e.target.value
                  );
                  if (chosen) {
                    setCustom((prev) => ({
                      ...prev,
                      maxWidth: chosen.w,
                      maxHeight: chosen.h,
                    }));
                  }
                }}
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#121218] px-3 text-xs text-[#f4f4f5]"
              >
                {RESOLUTION_OPTIONS.map((r) => (
                  <option key={r.label} value={`${r.w ?? "src"}x${r.h ?? "src"}`}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                <span>CRF Quality</span>
                <span className="tabular-nums text-[#f4f4f5]">{custom.crf}</span>
              </div>
              <input
                type="range"
                min={16}
                max={40}
                value={custom.crf}
                onChange={(e) =>
                  setCustom((prev) => ({ ...prev, crf: Number(e.target.value) }))
                }
                className="w-full accent-[#3b82f6]"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-[#52525b]">
                <span>Higher quality</span>
                <span>Smaller file</span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                Audio Codec
              </label>
              <select
                value={custom.audioCodec}
                onChange={(e) =>
                  setCustom((prev) => ({
                    ...prev,
                    audioCodec: e.target.value as CompressionSettings["audioCodec"],
                  }))
                }
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#121218] px-3 text-xs text-[#f4f4f5]"
              >
                <option value="aac">AAC (recommended)</option>
                <option value="libopus">Opus</option>
                <option value="copy">Copy original audio</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                Target Video Bitrate (optional kbps)
              </label>
              <input
                type="number"
                min={200}
                max={25000}
                placeholder="Leave blank for CRF mode"
                value={custom.targetVideoBitrateKbps ?? ""}
                onChange={(e) =>
                  setCustom((prev) => ({
                    ...prev,
                    targetVideoBitrateKbps: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#121218] px-3 font-mono text-xs text-[#f4f4f5]"
              />
            </div>
          </div>
        )}

        {/* Active Command Preview */}
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-[#0a0a0e] px-3.5 py-2.5 font-mono text-[11px] text-[#71717a]">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#60a5fa]" />
          <span>
            {activeSettings.videoCodec} ·{" "}
            {activeSettings.targetVideoBitrateKbps
              ? `${activeSettings.targetVideoBitrateKbps} kbps`
              : `CRF ${activeSettings.crf}`}{" "}
            · {activeSettings.encodingPreset} · {activeSettings.audioCodec}
            {activeSettings.maxHeight ? ` · max ${activeSettings.maxHeight}p` : ""}
          </span>
        </div>
      </div>

      {/* Latest Job Live Progress */}
      {latestJob && (
        <div className="studio-card rounded-xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Gauge className="h-4 w-4 text-[#60a5fa]" />
              <span className="text-xs font-semibold text-[#f4f4f5]">
                Latest Compression Job
              </span>
              <StatusBadge status={latestJob.status} />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#a1a1aa]">
              {latestJob.progress}%
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[#71717a]">
            {latestJob.stageLabel ?? latestJob.status}
          </p>
          <Progress
            value={latestJob.progress}
            className="mt-2.5"
            barClassName={
              latestJob.status === "COMPLETED"
                ? "bg-[#10b981]"
                : latestJob.status === "FAILED"
                  ? "bg-[#ef4444]"
                  : "bg-[#3b82f6]"
            }
          />
          {latestJob.errorMessage && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#ef4444]/25 bg-[#ef4444]/[0.07] p-2.5 text-xs text-[#fca5a5]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{latestJob.errorMessage}</span>
            </div>
          )}
        </div>
      )}

      {/* Comparison View & Compressed Outputs */}
      {compressedAssets.length > 0 && activeOutput ? (
        <div className="studio-card space-y-5 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#f4f4f5]">
                Compression Comparison
              </h3>
              <p className="mt-0.5 text-xs text-[#a1a1aa]">
                Measured directly from FFprobe output bytes — never estimated.
              </p>
            </div>
            {activeOutput.downloadUrl && (
              <Button size="sm" asChild>
                <a href={activeOutput.downloadUrl} download>
                  <Download className="h-3.5 w-3.5" />
                  Download Compressed
                </a>
              </Button>
            )}
          </div>

          {/* Output Selector Pills */}
          {compressedAssets.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {compressedAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setSelectedAssetId(asset.id)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 font-mono text-[11px] transition-colors cursor-pointer",
                    activeOutput.id === asset.id
                      ? "border-[#3b82f6]/45 bg-[#3b82f6]/12 text-[#93c5fd]"
                      : "border-white/[0.08] bg-[#0c0c10] text-[#a1a1aa] hover:text-[#f4f4f5]"
                  )}
                >
                  {asset.label ?? "Compressed"}
                </button>
              ))}
            </div>
          )}

          {/* Measured Metrics Strip */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/[0.07] bg-[#0a0a0e] p-3.5">
              <p className="text-[10px] uppercase tracking-wider text-[#71717a]">
                Original Size
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#f4f4f5]">
                {formatBytes(video.fileSizeBytes)}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0a0a0e] p-3.5">
              <p className="text-[10px] uppercase tracking-wider text-[#71717a]">
                Compressed Size
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#f4f4f5]">
                {formatBytes(activeOutput.fileSizeBytes)}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0a0a0e] p-3.5">
              <p className="text-[10px] uppercase tracking-wider text-[#71717a]">
                Measured Change
              </p>
              <p
                className={cn(
                  "mt-1 font-mono text-base font-semibold tabular-nums",
                  (activeOutput.savingsPercent ?? 0) >= 0
                    ? "text-[#10b981]"
                    : "text-[#f59e0b]"
                )}
              >
                {(activeOutput.savingsPercent ?? 0) >= 0
                  ? `−${activeOutput.savingsPercent}%`
                  : `+${Math.abs(activeOutput.savingsPercent ?? 0)}%`}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0a0a0e] p-3.5">
              <p className="text-[10px] uppercase tracking-wider text-[#71717a]">
                Encode Time
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#f4f4f5]">
                {activeOutput.processingMs
                  ? `${(activeOutput.processingMs / 1000).toFixed(1)}s`
                  : "—"}
              </p>
            </div>
          </div>

          {/* Side-by-Side Players */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black">
              <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#0d0d12] px-3 py-2 font-mono text-[10px] text-[#a1a1aa]">
                <span>ORIGINAL</span>
                <span>
                  {video.width && video.height ? `${video.width}×${video.height} · ` : ""}
                  {video.videoCodec ?? "source"}
                </span>
              </div>
              {video.playbackUrl ? (
                <video
                  src={video.playbackUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center text-xs text-[#71717a]">
                  <Play className="mr-1.5 h-3.5 w-3.5" /> Original URL unavailable
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-[#3b82f6]/30 bg-black">
              <div className="flex items-center justify-between border-b border-[#3b82f6]/20 bg-[#0d1018] px-3 py-2 font-mono text-[10px] text-[#93c5fd]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3 w-3" />
                  COMPRESSED
                </span>
                <span>
                  {activeOutput.width && activeOutput.height
                    ? `${activeOutput.width}×${activeOutput.height} · `
                    : ""}
                  {activeOutput.videoCodec ?? "mp4"}
                </span>
              </div>
              {activeOutput.playbackUrl ? (
                <video
                  src={activeOutput.playbackUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center text-xs text-[#71717a]">
                  Compressed URL unavailable
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#71717a]">
            <Badge variant="outline">{activeOutput.label ?? "Compressed"}</Badge>
            <span>
              {activeOutput.width && activeOutput.height
                ? `${activeOutput.width}×${activeOutput.height}`
                : "—"}
            </span>
            <span>·</span>
            <span>{activeOutput.videoCodec ?? "—"} / {activeOutput.audioCodec ?? "—"}</span>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0b0b0f]/70 px-6 py-10 text-center text-xs text-[#71717a]">
          No compressed variants generated yet. Choose a preset above and click{" "}
          <span className="text-[#d4d4d8]">Compress Video</span> (ensure the Docker/local worker is running).
        </div>
      )}
    </div>
  );
}
