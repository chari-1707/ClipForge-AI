"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Captions,
  Download,
  Flame,
  Globe2,
  Loader2,
  Play,
  Plus,
  Save,
  Subtitles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  SUPPORTED_SUBTITLE_LANGUAGES,
  formatDuration,
  type SubtitleCue,
} from "@clipforge/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export interface SubtitleTrackItem {
  id: string;
  language: string;
  label: string;
  isSource: boolean;
  provider: string | null;
  model: string | null;
  editedByUser: boolean;
  cues: SubtitleCue[];
  updatedAt: string;
}

interface BurnedAssetItem {
  id: string;
  kind: string;
  label: string | null;
  downloadUrl: string | null;
  createdAt: string;
}

interface JobItem {
  id: string;
  type: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  errorMessage: string | null;
}

export function SubtitlesPanel({
  videoId,
  currentTime,
  onSeek,
  onOverlayChange,
}: {
  videoId: string;
  currentTime: number;
  onSeek: (seconds: number) => void;
  onOverlayChange: (text: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const [selectedLang, setSelectedLang] = useState<string | null>(null);
  const [targetLang, setTargetLang] = useState("es");
  const [editedCues, setEditedCues] = useState<SubtitleCue[] | null>(null);
  const [showOverlay, setShowOverlay] = useState(true);

  const subtitlesQuery = useQuery<{ subtitles: SubtitleTrackItem[] }>({
    queryKey: ["video-subtitles", videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/subtitles`);
      const json = (await res.json()) as {
        subtitles?: SubtitleTrackItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load subtitles.");
      return { subtitles: json.subtitles ?? [] };
    },
  });

  const assetsQuery = useQuery<{ assets: BurnedAssetItem[] }>({
    queryKey: ["video-assets", videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/assets`);
      const json = (await res.json()) as { assets?: BurnedAssetItem[] };
      return { assets: json.assets ?? [] };
    },
  });

  const jobsQuery = useQuery<{ jobs: JobItem[]; activeCount: number }>({
    queryKey: ["video-jobs", videoId, "subtitles"],
    queryFn: async () => {
      const [tRes, bRes] = await Promise.all([
        fetch(`/api/jobs?videoId=${videoId}&type=TRANSLATION&limit=2`),
        fetch(`/api/jobs?videoId=${videoId}&type=SUBTITLE_BURN_IN&limit=2`),
      ]);
      const tJson = (await tRes.json()) as { jobs?: JobItem[]; activeCount?: number };
      const bJson = (await bRes.json()) as { jobs?: JobItem[]; activeCount?: number };
      const combined = [...(tJson.jobs ?? []), ...(bJson.jobs ?? [])];
      return {
        jobs: combined,
        activeCount: (tJson.activeCount ?? 0) + (bJson.activeCount ?? 0),
      };
    },
    refetchInterval: (q) => ((q.state.data?.activeCount ?? 0) > 0 ? 2_500 : 12_000),
  });

  const tracks = subtitlesQuery.data?.subtitles ?? [];
  const activeTrack = tracks.find((t) => t.language === selectedLang) ?? tracks[0] ?? null;
  const dirty = editedCues !== null;
  const draftCues = useMemo(
    () => editedCues ?? activeTrack?.cues ?? [],
    [editedCues, activeTrack]
  );

  // Push active cue text up to the live video player overlay
  useEffect(() => {
    if (!showOverlay || draftCues.length === 0) {
      onOverlayChange(null);
      return;
    }
    const active = draftCues.find(
      (c) => currentTime >= c.startTime && currentTime <= c.endTime + 0.05
    );
    onOverlayChange(active ? active.text : null);
  }, [currentTime, draftCues, showOverlay, onOverlayChange]);

  useEffect(() => {
    return () => onOverlayChange(null);
  }, [onOverlayChange]);

  const generateSourceMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/subtitles`, { method: "POST" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not generate subtitles.");
      return json;
    },
    onSuccess: () => {
      toast.success("Source subtitles generated from transcript");
      setEditedCues(null);
      void queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Generation failed."),
  });

  const saveEditsMutation = useMutation({
    mutationFn: async () => {
      if (!activeTrack) throw new Error("No track selected.");
      const res = await fetch(`/api/videos/${videoId}/subtitles`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: activeTrack.language,
          cues: draftCues,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not save edits.");
      return json;
    },
    onSuccess: () => {
      toast.success("Subtitle edits saved (SRT & VTT updated)");
      setEditedCues(null);
      void queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Save failed."),
  });

  const translateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          type: "TRANSLATION",
          config: {
            sourceLanguage: activeTrack?.language,
            targetLanguage: targetLang,
          },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not start translation.");
      return json;
    },
    onSuccess: () => {
      toast.success("Contextual translation job queued");
      void queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId, "subtitles"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Translation failed."),
  });

  const burnMutation = useMutation({
    mutationFn: async () => {
      if (!activeTrack) throw new Error("No track selected.");
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          type: "SUBTITLE_BURN_IN",
          config: { language: activeTrack.language },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not start burn-in job.");
      return json;
    },
    onSuccess: () => {
      toast.success("FFmpeg subtitle burn-in queued");
      void queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId, "subtitles"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Burn-in failed."),
  });

  const updateCue = (index: number, patch: Partial<SubtitleCue>) => {
    setEditedCues((prev) =>
      (prev ?? draftCues).map((c, i) => (i === index ? { ...c, ...patch } : c))
    );
  };

  const addCue = () => {
    const base = editedCues ?? draftCues;
    const last = base[base.length - 1];
    const start = last
      ? Math.round((last.endTime + 0.2) * 100) / 100
      : Math.round(currentTime * 100) / 100;
    setEditedCues([
      ...base,
      {
        sequence: base.length + 1,
        startTime: start,
        endTime: start + 2.5,
        text: "New caption line",
        speaker: null,
      },
    ]);
  };

  const removeCue = (index: number) => {
    setEditedCues((prev) =>
      (prev ?? draftCues)
        .filter((_, i) => i !== index)
        .map((c, i) => ({ ...c, sequence: i + 1 }))
    );
  };

  const burnedOutputs = (assetsQuery.data?.assets ?? []).filter(
    (a) => a.kind === "BURNED_SUBTITLE_VIDEO"
  );
  const latestJobs = (jobsQuery.data?.jobs ?? []).slice(0, 2);

  return (
    <div className="space-y-5">
      {/* Control Header */}
      <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div>
          <h3 className="text-sm font-semibold text-[#f4f4f5]">
            Subtitle Studio & Translation
          </h3>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Edit cues and timing, export SRT/VTT, translate in contextual batches, or burn directly into MP4.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => generateSourceMutation.mutate()}
            disabled={generateSourceMutation.isPending}
          >
            {generateSourceMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Subtitles className="h-3.5 w-3.5" />
            )}
            {tracks.length > 0 ? "Rebuild from Transcript" : "Generate Subtitles"}
          </Button>

          {activeTrack && (
            <>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                aria-label="Target translation language"
                className="h-8 rounded-md border border-white/[0.1] bg-[#0a0a0e] px-2.5 text-xs text-[#f4f4f5]"
              >
                {SUPPORTED_SUBTITLE_LANGUAGES.filter(
                  (l) => l.code !== activeTrack.language
                ).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                size="sm"
                onClick={() => translateMutation.mutate()}
                disabled={translateMutation.isPending}
              >
                {translateMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe2 className="h-3.5 w-3.5" />
                )}
                Translate
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Active Translation / Burn Jobs */}
      {latestJobs.map((job) => (
        <div key={job.id} className="studio-card rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-[10px]">
                {job.type}
              </Badge>
              <StatusBadge status={job.status} />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#a1a1aa]">
              {job.progress}%
            </span>
          </div>
          <Progress
            value={job.progress}
            className="mt-2.5"
            barClassName={
              job.status === "COMPLETED"
                ? "bg-[#10b981]"
                : job.status === "FAILED"
                  ? "bg-[#ef4444]"
                  : "bg-[#3b82f6]"
            }
          />
          {job.errorMessage && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-[#fca5a5]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{job.errorMessage}</span>
            </div>
          )}
        </div>
      ))}

      {!activeTrack ? (
        <EmptyState
          icon={<Subtitles className="h-5 w-5" />}
          title="No subtitle tracks yet"
          description="Generate a transcript first, then click Generate Subtitles to launch the cue editor."
          className="py-16"
        />
      ) : (
        <div className="studio-card space-y-4 rounded-2xl p-5">
          {/* Language Tabs + Actions */}
          <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] pb-4 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-1.5">
              {tracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    if (dirty && !window.confirm("Discard unsaved cue edits?")) return;
                    setEditedCues(null);
                    setSelectedLang(track.language);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    activeTrack.language === track.language
                      ? "border-[#3b82f6]/45 bg-[#3b82f6]/12 text-[#93c5fd]"
                      : "border-white/[0.08] bg-[#0b0b0f] text-[#a1a1aa] hover:text-[#f4f4f5]"
                  )}
                >
                  {track.label}
                  {track.isSource && (
                    <span className="font-mono text-[9px] uppercase text-[#71717a]">
                      SRC
                    </span>
                  )}
                  {track.editedByUser && (
                    <span className="font-mono text-[9px] text-[#f59e0b]">•</span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={showOverlay ? "secondary" : "outline"}
                size="sm"
                onClick={() => setShowOverlay((v) => !v)}
              >
                <Captions className="h-3.5 w-3.5" />
                {showOverlay ? "Overlay On" : "Overlay Off"}
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`/api/videos/${videoId}/subtitles/${activeTrack.id}/download?format=srt`}
                  download
                >
                  <Download className="h-3.5 w-3.5" />
                  SRT
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`/api/videos/${videoId}/subtitles/${activeTrack.id}/download?format=vtt`}
                  download
                >
                  <Download className="h-3.5 w-3.5" />
                  VTT
                </a>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => burnMutation.mutate()}
                disabled={burnMutation.isPending}
              >
                <Flame className="h-3.5 w-3.5" />
                Burn MP4
              </Button>
              <Button
                size="sm"
                onClick={() => saveEditsMutation.mutate()}
                disabled={!dirty || saveEditsMutation.isPending}
              >
                {saveEditsMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save
              </Button>
            </div>
          </div>

          {/* Editable Cue Rows */}
          <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
            {draftCues.map((cue, idx) => {
              const isActive =
                currentTime >= cue.startTime && currentTime <= cue.endTime + 0.05;
              return (
                <div
                  key={`${cue.sequence}-${idx}`}
                  className={cn(
                    "grid gap-2.5 rounded-xl border p-3 sm:grid-cols-12 sm:items-center",
                    isActive
                      ? "border-[#3b82f6]/40 bg-[#3b82f6]/[0.07]"
                      : "border-white/[0.07] bg-[#0a0a0e]"
                  )}
                >
                  <div className="flex items-center gap-1.5 sm:col-span-3">
                    <button
                      type="button"
                      onClick={() => onSeek(cue.startTime)}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.05] text-[#a1a1aa] hover:bg-[#3b82f6]/20 hover:text-[#93c5fd] cursor-pointer"
                      title={`Jump to ${formatDuration(cue.startTime)}`}
                    >
                      <Play className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={cue.startTime}
                      onChange={(e) =>
                        updateCue(idx, { startTime: Math.max(0, Number(e.target.value)) })
                      }
                      aria-label={`Cue ${idx + 1} start seconds`}
                      className="h-7 w-16 rounded border border-white/[0.09] bg-[#121218] px-1.5 font-mono text-[11px] tabular-nums text-[#e4e4e7]"
                    />
                    <span className="font-mono text-[10px] text-[#52525b]">→</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={cue.endTime}
                      onChange={(e) =>
                        updateCue(idx, { endTime: Math.max(0, Number(e.target.value)) })
                      }
                      aria-label={`Cue ${idx + 1} end seconds`}
                      className="h-7 w-16 rounded border border-white/[0.09] bg-[#121218] px-1.5 font-mono text-[11px] tabular-nums text-[#e4e4e7]"
                    />
                  </div>

                  <div className="sm:col-span-8">
                    <Input
                      value={cue.text}
                      onChange={(e) => updateCue(idx, { text: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeCue(idx)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717a] hover:bg-[#ef4444]/15 hover:text-[#fca5a5] cursor-pointer"
                      aria-label={`Delete cue ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
            <Button variant="ghost" size="sm" onClick={addCue}>
              <Plus className="h-3.5 w-3.5" />
              Add Cue
            </Button>
            <span className="font-mono text-[11px] text-[#71717a]">
              {draftCues.length} cues · {dirty ? "unsaved changes" : "synced"}
            </span>
          </div>
        </div>
      )}

      {/* Burned-in Video Exports */}
      {burnedOutputs.length > 0 && (
        <div className="studio-card rounded-xl p-4">
          <p className="text-xs font-semibold text-[#f4f4f5]">
            Burned-in Subtitle Exports
          </p>
          <div className="mt-3 divide-y divide-white/[0.06]">
            {burnedOutputs.map((out) => (
              <div key={out.id} className="flex items-center justify-between py-2.5 text-xs">
                <span className="text-[#d4d4d8]">{out.label ?? "Subtitled MP4"}</span>
                {out.downloadUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={out.downloadUrl} download>
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
