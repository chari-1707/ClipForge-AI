"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Copy,
  Download,
  Loader2,
  Mic,
  Play,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { formatDuration } from "@clipforge/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface TranscriptSegmentItem {
  id: string;
  sequence: number;
  startTime: number;
  endTime: number;
  text: string;
  speaker: string | null;
}

interface TranscriptData {
  id: string;
  language: string;
  provider: string;
  model: string;
  fullText: string;
  wordCount: number;
  durationSeconds: number;
  segments: TranscriptSegmentItem[];
}

interface VideoJobItem {
  id: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  errorMessage: string | null;
}

const LANGUAGES = [
  { code: "", label: "Auto-detect" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "hi", label: "Hindi" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ja", label: "Japanese" },
  { code: "pt", label: "Portuguese" },
] as const;

export function TranscriptPanel({
  videoId,
  videoTitle,
  currentTime,
  onSeek,
}: {
  videoId: string;
  videoTitle: string;
  currentTime: number;
  onSeek: (seconds: number) => void;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [language, setLanguage] = useState("");

  const transcriptQuery = useQuery<{ transcript: TranscriptData | null }>({
    queryKey: ["video-transcript", videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/transcript`);
      const json = (await res.json()) as {
        transcript?: TranscriptData | null;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load transcript.");
      return { transcript: json.transcript ?? null };
    },
  });

  const jobsQuery = useQuery<{ jobs: VideoJobItem[]; activeCount: number }>({
    queryKey: ["video-jobs", videoId, "TRANSCRIPTION"],
    queryFn: async () => {
      const res = await fetch(`/api/jobs?videoId=${videoId}&type=TRANSCRIPTION&limit=3`);
      const json = (await res.json()) as {
        jobs?: VideoJobItem[];
        activeCount?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load transcription jobs.");
      return { jobs: json.jobs ?? [], activeCount: json.activeCount ?? 0 };
    },
    refetchInterval: (q) => ((q.state.data?.activeCount ?? 0) > 0 ? 2_500 : 12_000),
  });

  const transcribeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          type: "TRANSCRIPTION",
          config: language ? { language } : {},
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to queue transcription.");
      return json;
    },
    onSuccess: () => {
      toast.success("Transcription job queued", {
        description: "Audio extraction and Whisper STT will run on the worker.",
      });
      void queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not start transcription.");
    },
  });

  const transcript = transcriptQuery.data?.transcript ?? null;
  const latestJob = jobsQuery.data?.jobs[0] ?? null;

  const filteredSegments = useMemo(() => {
    const segs = transcript?.segments ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return segs;
    return segs.filter(
      (s) =>
        s.text.toLowerCase().includes(q) ||
        (s.speaker && s.speaker.toLowerCase().includes(q))
    );
  }, [transcript, search]);

  const handleCopy = async () => {
    if (!transcript) return;
    await navigator.clipboard.writeText(transcript.fullText);
    toast.success("Full transcript copied to clipboard");
  };

  const handleDownloadTxt = () => {
    if (!transcript) return;
    const lines = transcript.segments.map(
      (s) => `[${formatDuration(s.startTime)}] ${s.speaker ? `${s.speaker}: ` : ""}${s.text}`
    );
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${videoTitle.replace(/[^a-zA-Z0-9_-]/g, "_") || "transcript"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-semibold text-[#f4f4f5]">AI Transcription</h3>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Extracts mono 16 kHz audio via FFmpeg and generates timestamped segments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Source audio language"
            className="h-9 rounded-lg border border-white/[0.1] bg-[#0a0a0e] px-3 text-xs text-[#f4f4f5]"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.label} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            onClick={() => transcribeMutation.mutate()}
            disabled={transcribeMutation.isPending}
          >
            {transcribeMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
            {transcript ? "Re-transcribe" : "Generate Transcript"}
          </Button>
        </div>
      </div>

      {/* Live Job Progress */}
      {latestJob && latestJob.status !== "COMPLETED" && (
        <div className="studio-card rounded-xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-[#60a5fa]" />
              <span className="text-xs font-semibold text-[#f4f4f5]">
                Transcription Job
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
            barClassName={latestJob.status === "FAILED" ? "bg-[#ef4444]" : "bg-[#3b82f6]"}
          />
          {latestJob.errorMessage && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#ef4444]/25 bg-[#ef4444]/[0.07] p-2.5 text-xs text-[#fca5a5]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{latestJob.errorMessage}</span>
            </div>
          )}
        </div>
      )}

      {/* Loading State */}
      {transcriptQuery.isLoading && (
        <div className="studio-card space-y-3 rounded-2xl p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!transcriptQuery.isLoading && !transcript && (
        <EmptyState
          icon={<Mic className="h-5 w-5" />}
          title="No transcript generated yet"
          description="Click Generate Transcript above to run audio extraction and Whisper speech-to-text (defaults to $0 Groq free tier)."
          className="py-16"
        />
      )}

      {/* Synced Transcript Viewer */}
      {transcript && (
        <div className="studio-card rounded-2xl p-5">
          <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] pb-4 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent" className="font-mono">
                {transcript.provider} · {transcript.model}
              </Badge>
              <Badge variant="neutral" className="font-mono uppercase">
                {transcript.language}
              </Badge>
              <span className="font-mono text-[11px] tabular-nums text-[#71717a]">
                {transcript.wordCount.toLocaleString()} words · {transcript.segments.length} cues
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleCopy}>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
              <Button variant="secondary" size="sm" onClick={handleDownloadTxt}>
                <Download className="h-3.5 w-3.5" />
                TXT
              </Button>
            </div>
          </div>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717a]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search spoken words or speakers…"
              className="pl-9"
            />
          </div>

          <div className="mt-4 max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
            {filteredSegments.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#71717a]">
                No transcript segments match &ldquo;{search}&rdquo;.
              </p>
            ) : (
              filteredSegments.map((seg) => {
                const isActive =
                  currentTime >= seg.startTime && currentTime < seg.endTime + 0.05;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => onSeek(seg.startTime)}
                    className={cn(
                      "group relative flex w-full items-start gap-3.5 rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer",
                      isActive
                        ? "border-[#3b82f6]/40 bg-[#3b82f6]/[0.09]"
                        : "border-transparent hover:border-white/[0.08] hover:bg-white/[0.03]"
                    )}
                  >
                    {isActive && (
                      <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-[#3b82f6]" />
                    )}
                    <span
                      className={cn(
                        "mt-0.5 inline-flex shrink-0 items-center gap-1 rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
                        isActive ? "bg-[#3b82f6]/20 text-[#93c5fd]" : "text-[#a1a1aa]"
                      )}
                    >
                      <Play className="h-2.5 w-2.5 opacity-70" />
                      {formatDuration(seg.startTime)}
                    </span>
                    <div className="min-w-0 flex-1">
                      {seg.speaker && (
                        <span className="mr-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#60a5fa]">
                          {seg.speaker}
                        </span>
                      )}
                      <span className="text-xs leading-relaxed text-[#e4e4e7]">
                        {seg.text}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
