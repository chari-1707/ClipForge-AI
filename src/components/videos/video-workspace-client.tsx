"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  Gauge,
  Loader2,
  MessageSquareText,
  Pencil,
  Scissors,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes, formatDuration } from "@clipforge/shared";
import type { SerializedVideo } from "@/modules/videos/service";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CompressionPanel } from "./compression-panel";
import { TranscriptPanel } from "./transcript-panel";
import { SubtitlesPanel } from "./subtitles-panel";

type WorkspaceTab =
  | "overview"
  | "compression"
  | "transcript"
  | "subtitles"
  | "intelligence"
  | "clips";

const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof FileText; milestone?: string }> = [
  { id: "overview", label: "Overview", icon: FileText },
  { id: "compression", label: "Compression", icon: Gauge },
  { id: "transcript", label: "Transcript", icon: Sparkles },
  { id: "subtitles", label: "Subtitles", icon: Subtitles },
  { id: "intelligence", label: "Summary & Chat", icon: MessageSquareText, milestone: "M7" },
  { id: "clips", label: "Clips", icon: Scissors, milestone: "M8" },
];

export function VideoWorkspaceClient({ initialVideo }: { initialVideo: SerializedVideo }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [video, setVideo] = useState<SerializedVideo>(initialVideo);
  const [currentTime, setCurrentTime] = useState(0);
  const [captionOverlay, setCaptionOverlay] = useState<string | null>(null);

  const handleSeek = (seconds: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = seconds;
    void el.play().catch(() => {});
  };
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialVideo.title);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [verifyingMeta, setVerifyingMeta] = useState(false);

  const handleVerifyMetadata = async () => {
    setVerifyingMeta(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: video.id,
          type: "METADATA_EXTRACTION",
          config: {},
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to queue metadata check.");
      toast.success("FFprobe verification job queued", {
        description: "Check Processing Queue for live status.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not queue verification.");
    } finally {
      setVerifyingMeta(false);
    }
  };

  const handleSaveTitle = async () => {
    const trimmed = titleDraft.trim();
    if (trimmed.length < 2) {
      toast.error("Title must be at least 2 characters.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      const json = (await res.json()) as { video?: SerializedVideo; error?: string };
      if (!res.ok || !json.video) {
        throw new Error(json.error || "Failed to update title.");
      }
      setVideo(json.video);
      setEditing(false);
      toast.success("Video title updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${video.title}" permanently from your workspace and Cloudinary?`)) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Delete failed.");
      }
      toast.success("Video deleted");
      router.push("/videos");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed.");
      setDeleting(false);
    }
  };

  const metadataRows = [
    { label: "Original File", value: video.originalFilename },
    { label: "Container", value: video.format ? video.format.toUpperCase() : "Pending FFprobe" },
    { label: "File Size", value: formatBytes(video.fileSizeBytes) },
    { label: "Duration", value: formatDuration(video.durationSeconds) },
    {
      label: "Resolution",
      value: video.width && video.height ? `${video.width} × ${video.height}` : "—",
    },
    { label: "Frame Rate", value: video.fps ? `${video.fps} fps` : "—" },
    { label: "Video Codec", value: video.videoCodec ?? "—" },
    { label: "Audio Codec", value: video.audioCodec ?? "—" },
    { label: "Bitrate", value: video.bitrateKbps ? `${video.bitrateKbps} kbps` : "—" },
    { label: "Delivery", value: video.deliveryType === "authenticated" ? "Signed Private" : "Public" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-2">
          <Link
            href="/videos"
            className="inline-flex items-center gap-1.5 text-xs text-[#71717a] transition-colors hover:text-[#f4f4f5]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Library
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            {editing ? (
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <Input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="max-w-md"
                  autoFocus
                />
                <Button size="sm" onClick={handleSaveTitle} disabled={saving}>
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditing(false);
                    setTitleDraft(video.title);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <>
                <h1 className="truncate text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5]">
                  {video.title}
                </h1>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] text-[#71717a] hover:bg-white/[0.06] hover:text-[#f4f4f5] cursor-pointer"
                  aria-label="Rename video"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <StatusBadge status={video.status} />
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {video.downloadUrl && (
            <Button variant="secondary" size="sm" asChild>
              <a href={video.downloadUrl} download>
                <Download className="h-3.5 w-3.5" />
                Download Original
              </a>
            </Button>
          )}
          <Button
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            Delete
          </Button>
        </div>
      </div>

      {/* Main Studio Player + Metadata Rail */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="studio-card overflow-hidden rounded-2xl bg-[#050507] lg:col-span-8">
          <div className="relative aspect-video w-full bg-black">
            {video.playbackUrl ? (
              <video
                ref={videoRef}
                src={video.playbackUrl}
                poster={video.thumbnailUrl ?? undefined}
                controls
                playsInline
                preload="metadata"
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#71717a]">
                Signed playback URL unavailable. Verify Cloudinary credentials.
              </div>
            )}
            {captionOverlay && (
              <div className="pointer-events-none absolute inset-x-4 bottom-12 flex justify-center">
                <p className="max-w-xl rounded-md bg-black/80 px-3.5 py-1.5 text-center text-sm font-medium text-[#f4f4f5] backdrop-blur-sm">
                  {captionOverlay}
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0d0d12] px-4 py-2.5 font-mono text-[11px] text-[#71717a]">
            <span className="inline-flex items-center gap-1.5 text-[#a1a1aa]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10b981]" />
              Authenticated signed stream
            </span>
            <span className="tabular-nums">
              {video.width && video.height ? `${video.width}×${video.height} · ` : ""}
              {formatDuration(video.durationSeconds)} · {formatBytes(video.fileSizeBytes)}
            </span>
          </div>
        </div>

        {/* Metadata Inspector */}
        <div className="studio-card flex flex-col rounded-2xl p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#f4f4f5]">Media Inspector</h2>
            <Badge variant={video.metadataVerified ? "success" : "warning"}>
              {video.metadataVerified ? "FFprobe Verified" : "Cloudinary Meta"}
            </Badge>
          </div>
          {!video.metadataVerified && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={handleVerifyMetadata}
              disabled={verifyingMeta}
            >
              {verifyingMeta ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              Verify with FFprobe
            </Button>
          )}
          <div className="mt-4 divide-y divide-white/[0.05] text-xs">
            {metadataRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-2">
                <span className="text-[#71717a]">{row.label}</span>
                <span className="truncate font-mono text-[11px] text-[#e4e4e7] tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Studio Tabs */}
      <div className="space-y-4">
        <div className="flex overflow-x-auto border-b border-white/[0.07]">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex shrink-0 items-center gap-2 px-4 py-3 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "text-[#f4f4f5]"
                    : "text-[#71717a] hover:text-[#d4d4d8]"
                )}
              >
                <Icon className={cn("h-3.5 w-3.5", active && "text-[#60a5fa]")} />
                {tab.label}
                {tab.milestone && (
                  <span className="rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] text-[#71717a]">
                    {tab.milestone}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#3b82f6]" />
                )}
              </button>
            );
          })}
        </div>

        {activeTab === "overview" && (
          <div className="studio-card rounded-xl p-5">
            <h3 className="text-sm font-semibold text-[#f4f4f5]">Asset Summary</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
              {video.description || "No notes added yet. This video is securely stored in Cloudinary and registered inside your workspace database."}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-white/[0.07] bg-[#0a0a0e] p-3.5">
                <p className="text-[10px] uppercase tracking-wider text-[#71717a]">Stored Assets</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#f4f4f5]">
                  {video.assetsCount}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-[#0a0a0e] p-3.5">
                <p className="text-[10px] uppercase tracking-wider text-[#71717a]">Processing Jobs</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#f4f4f5]">
                  {video.jobsCount}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-[#0a0a0e] p-3.5">
                <p className="text-[10px] uppercase tracking-wider text-[#71717a]">Uploaded</p>
                <p className="mt-1 font-mono text-xs font-medium text-[#f4f4f5]">
                  {new Date(video.createdAt).toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "compression" && <CompressionPanel video={video} />}

        {activeTab === "transcript" && (
          <TranscriptPanel
            videoId={video.id}
            videoTitle={video.title}
            currentTime={currentTime}
            onSeek={handleSeek}
          />
        )}

        {activeTab === "subtitles" && (
          <SubtitlesPanel
            videoId={video.id}
            currentTime={currentTime}
            onSeek={handleSeek}
            onOverlayChange={setCaptionOverlay}
          />
        )}

        {activeTab === "intelligence" && (
          <EmptyState
            icon={<MessageSquareText className="h-5 w-5" />}
            title="Summaries, chapters & RAG chat arrive in Milestone 7"
            description="Generate summaries and timestamped chapters, embed transcript chunks into Neon pgvector, and ask grounded questions."
          />
        )}

        {activeTab === "clips" && (
          <EmptyState
            icon={<Scissors className="h-5 w-5" />}
            title="Highlight clip extraction arrives in Milestone 8"
            description="Surface interesting moments from the transcript and slice downloadable short clips via FFmpeg."
          />
        )}
      </div>
    </div>
  );
}
