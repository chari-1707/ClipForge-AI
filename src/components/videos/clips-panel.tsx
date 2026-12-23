"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Download,
  Loader2,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes, formatDuration } from "@clipforge/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";

interface SuggestedHighlight {
  title: string;
  reason: string;
  startTime: number;
  endTime: number;
  durationSeconds: number;
}

interface ClipItem {
  id: string;
  title: string;
  reason: string | null;
  startTime: number;
  endTime: number;
  durationSeconds: number;
  fileSizeBytes: number | null;
  isGenerated: boolean;
  playbackUrl: string | null;
  downloadUrl: string | null;
  createdAt: string;
}

export function ClipsPanel({
  videoId,
  videoDuration,
  currentTime,
  onSeek,
}: {
  videoId: string;
  videoDuration: number;
  currentTime: number;
  onSeek: (seconds: number) => void;
}) {
  const queryClient = useQueryClient();
  const [targetDuration, setTargetDuration] = useState(45);
  const [suggestions, setSuggestions] = useState<SuggestedHighlight[]>([]);
  const [clipTitle, setClipTitle] = useState("");
  const [startSec, setStartSec] = useState("0");
  const [endSec, setEndSec] = useState(String(Math.min(30, Math.max(5, Math.floor(videoDuration || 30)))));

  const clipsQuery = useQuery<{ clips: ClipItem[] }>({
    queryKey: ["video-clips", videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/clips`);
      const json = (await res.json()) as { clips?: ClipItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load clips.");
      return { clips: json.clips ?? [] };
    },
    refetchInterval: (q) =>
      q.state.data?.clips.some((c) => !c.isGenerated) ? 3_000 : 15_000,
  });

  const suggestMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/highlights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetDurationSeconds: targetDuration, maxHighlights: 4 }),
      });
      const json = (await res.json()) as {
        highlights?: SuggestedHighlight[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Highlight detection failed.");
      return json.highlights ?? [];
    },
    onSuccess: (items) => {
      setSuggestions(items);
      toast.success(`Found ${items.length} transcript highlight(s)`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not find highlights."),
  });

  const createClipMutation = useMutation({
    mutationFn: async (input: {
      title: string;
      reason?: string;
      startTime: number;
      endTime: number;
    }) => {
      const res = await fetch(`/api/videos/${videoId}/clips`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to queue clip.");
      return json;
    },
    onSuccess: () => {
      setClipTitle("");
      toast.success("FFmpeg clip extraction queued");
      void queryClient.invalidateQueries({ queryKey: ["video-clips", videoId] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Clip creation failed."),
  });

  const deleteClipMutation = useMutation({
    mutationFn: async (clipId: string) => {
      const res = await fetch(`/api/videos/${videoId}/clips/${clipId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete clip.");
    },
    onSuccess: () => {
      toast.success("Clip deleted");
      void queryClient.invalidateQueries({ queryKey: ["video-clips", videoId] });
    },
  });

  const clips = clipsQuery.data?.clips ?? [];

  return (
    <div className="space-y-6">
      {/* Transcript Highlight Finder */}
      <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-semibold text-[#f4f4f5]">
            AI Highlight Detection & Short Clips
          </h3>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Suggests clip moments from transcript context (text-based) and slices frame-accurate MP4s with FFmpeg.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={targetDuration}
            onChange={(e) => setTargetDuration(Number(e.target.value))}
            aria-label="Target clip duration"
            className="h-9 rounded-lg border border-white/[0.1] bg-[#0a0a0e] px-3 text-xs text-[#f4f4f5]"
          >
            <option value={30}>~30s clips</option>
            <option value={45}>~45s clips</option>
            <option value={60}>~60s clips</option>
            <option value={90}>~90s clips</option>
          </select>
          <Button
            size="sm"
            onClick={() => suggestMutation.mutate()}
            disabled={suggestMutation.isPending}
          >
            {suggestMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Suggest Highlights
          </Button>
        </div>
      </div>

      {/* AI Suggested Highlights */}
      {suggestions.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {suggestions.map((h, idx) => (
            <div key={`${h.title}-${idx}`} className="studio-card rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-xs font-semibold text-[#f4f4f5]">{h.title}</h4>
                <Badge variant="accent" className="font-mono text-[10px]">
                  {formatDuration(h.durationSeconds)}
                </Badge>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#a1a1aa]">
                {h.reason}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={() => onSeek(h.startTime)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[#93c5fd] hover:underline cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  {formatDuration(h.startTime)} → {formatDuration(h.endTime)}
                </button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={createClipMutation.isPending}
                  onClick={() =>
                    createClipMutation.mutate({
                      title: h.title,
                      reason: h.reason,
                      startTime: h.startTime,
                      endTime: h.endTime,
                    })
                  }
                >
                  <Scissors className="h-3 w-3" />
                  Cut Clip
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manual Clip Creator */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const start = Number(startSec);
          const end = Number(endSec);
          if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
            toast.error("Enter valid start and end timestamps (end > start).");
            return;
          }
          createClipMutation.mutate({
            title: clipTitle.trim() || `Clip ${formatDuration(start)}–${formatDuration(end)}`,
            startTime: start,
            endTime: end,
          });
        }}
        className="studio-card grid gap-3 rounded-2xl p-5 sm:grid-cols-12 sm:items-end"
      >
        <div className="sm:col-span-5">
          <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
            Custom Clip Title
          </label>
          <Input
            value={clipTitle}
            onChange={(e) => setClipTitle(e.target.value)}
            placeholder="Key architecture insight"
          />
        </div>
        <div className="sm:col-span-2">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-[#71717a]">
            <span>START (S)</span>
            <button
              type="button"
              onClick={() => setStartSec(currentTime.toFixed(1))}
              className="text-[#60a5fa] hover:underline cursor-pointer"
            >
              now
            </button>
          </div>
          <Input
            type="number"
            step="0.1"
            min="0"
            value={startSec}
            onChange={(e) => setStartSec(e.target.value)}
            className="font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-[#71717a]">
            <span>END (S)</span>
            <button
              type="button"
              onClick={() => setEndSec(currentTime.toFixed(1))}
              className="text-[#60a5fa] hover:underline cursor-pointer"
            >
              now
            </button>
          </div>
          <Input
            type="number"
            step="0.1"
            min="0"
            value={endSec}
            onChange={(e) => setEndSec(e.target.value)}
            className="font-mono"
          />
        </div>
        <div className="sm:col-span-3">
          <Button type="submit" className="w-full" disabled={createClipMutation.isPending}>
            <Plus className="h-3.5 w-3.5" />
            Generate Clip
          </Button>
        </div>
      </form>

      {/* Generated Clips */}
      {clips.length === 0 ? (
        <EmptyState
          icon={<Scissors className="h-5 w-5" />}
          title="No clips created yet"
          description="Use Suggest Highlights above or enter a custom start/end range to extract downloadable short MP4 clips."
          className="py-16"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {clips.map((clip) => (
            <div key={clip.id} className="studio-card overflow-hidden rounded-2xl">
              {clip.isGenerated && clip.playbackUrl ? (
                <video
                  src={clip.playbackUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full bg-black"
                />
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-[#060608] text-xs text-[#71717a]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#60a5fa]" />
                  <span>Cutting clip via FFmpeg worker…</span>
                </div>
              )}

              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-[#f4f4f5]">
                      {clip.title}
                    </h4>
                    <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-[11px] text-[#71717a] tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatDuration(clip.startTime)} → {formatDuration(clip.endTime)}
                      {clip.fileSizeBytes ? ` · ${formatBytes(clip.fileSizeBytes)}` : ""}
                    </p>
                  </div>
                  <Badge variant={clip.isGenerated ? "success" : "warning"}>
                    {clip.isGenerated ? "Ready" : "Processing"}
                  </Badge>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  {clip.downloadUrl ? (
                    <Button variant="secondary" size="sm" asChild>
                      <a href={clip.downloadUrl} download>
                        <Download className="h-3 w-3" />
                        Download MP4
                      </a>
                    </Button>
                  ) : (
                    <span className="font-mono text-[10px] text-[#52525b]">
                      Waiting for worker
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteClipMutation.mutate(clip.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#71717a] hover:bg-[#ef4444]/15 hover:text-[#fca5a5] cursor-pointer"
                    aria-label={`Delete ${clip.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
