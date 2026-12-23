"use client";

import { useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  FileCode2,
  Gauge,
  MessageSquareText,
  Play,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

type TabId = "compression" | "subtitles" | "rag" | "pipeline";

const TABS: Array<{ id: TabId; label: string; icon: typeof Gauge }> = [
  { id: "compression", label: "Compression Lab", icon: Gauge },
  { id: "subtitles", label: "Subtitle Studio", icon: Subtitles },
  { id: "rag", label: "RAG Video Chat", icon: MessageSquareText },
  { id: "pipeline", label: "Worker Pipeline", icon: Activity },
];

const PREVIEW_CUES = [
  { id: 1, start: "00:00:12.40", end: "00:00:17.10", speaker: "S1", text: "Direct browser uploads bypass serverless body limits entirely." },
  { id: 2, start: "00:00:17.25", end: "00:00:22.80", speaker: "S1", text: "Once stored, FFprobe verifies the real container and video streams." },
  { id: 3, start: "00:00:23.00", end: "00:00:28.50", speaker: "S1", text: "BullMQ dispatches heavy encoding jobs to an isolated worker." },
  { id: 4, start: "00:00:28.75", end: "00:00:34.20", speaker: "S1", text: "Transcripts are chunked with timestamps for grounded vector retrieval." },
];

const PIPELINE_STAGES = [
  { queue: "media-probe", label: "FFprobe Container Verification", progress: 100, status: "COMPLETED", time: "1.4s" },
  { queue: "video-ffmpeg", label: "H.265 CRF 28 Two-Pass Encode", progress: 100, status: "COMPLETED", time: "38.2s" },
  { queue: "ai-pipeline", label: "Whisper Speech-to-Text + Diarize", progress: 76, status: "TRANSCRIBING", time: "running" },
  { queue: "ai-pipeline", label: "Chunk Embeddings → pgvector HNSW", progress: 0, status: "QUEUED", time: "waiting" },
];

export function StudioWorkbenchPreview() {
  const [activeTab, setActiveTab] = useState<TabId>("compression");
  const [splitPercent, setSplitPercent] = useState(52);
  const [selectedCue, setSelectedCue] = useState(2);
  const [selectedCitation, setSelectedCitation] = useState("00:23");

  return (
    <div className="relative mx-auto w-full max-w-6xl">
      {/* Subtle bottom ground shadow */}
      <div className="pointer-events-none absolute -inset-x-6 -bottom-6 h-24 rounded-full bg-[#3b82f6]/[0.06] blur-3xl" />

      <div className="studio-card relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0b0f] shadow-[0_32px_90px_-30px_rgba(0,0,0,0.95)]">
        {/* Window Chrome Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0e0e13] px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-white/[0.12]" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/[0.12]" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/[0.12]" />
            </div>
            <div className="h-4 w-px bg-white/[0.08]" />
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#a1a1aa]">
              <FileCode2 className="h-3.5 w-3.5 text-[#71717a]" />
              <span className="text-[#f4f4f5]">system-design-walkthrough.mp4</span>
              <span className="hidden text-[#52525b] sm:inline">· 1920×1080 · 29.97 fps</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px] uppercase tracking-wider">
              Interactive Preview
            </Badge>
            <Badge variant="success" className="font-mono text-[10px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
              FFmpeg n9.1
            </Badge>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="flex overflow-x-auto border-b border-white/[0.06] bg-[#0c0c10] px-2">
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
                {active && (
                  <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#3b82f6]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content Panels */}
        <div className="min-h-[380px] p-4 sm:p-6">
          {activeTab === "compression" && (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Split Visual Compare Frame */}
              <div className="lg:col-span-8">
                <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-white/[0.08] bg-[#060608] select-none">
                  {/* Simulated Frame Base (Compressed) */}
                  <div className="studio-grid absolute inset-0 bg-gradient-to-br from-[#141720] via-[#0c0d12] to-[#08090c]">
                    <div className="absolute inset-0 flex flex-col justify-between p-5">
                      <div className="flex items-center justify-between">
                        <span className="rounded-md border border-white/[0.1] bg-black/55 px-2.5 py-1 font-mono text-[10px] text-[#a1a1aa] backdrop-blur">
                          ORIGINAL · H.264 · 84.6 MB
                        </span>
                        <span className="rounded-md border border-[#3b82f6]/35 bg-[#3b82f6]/15 px-2.5 py-1 font-mono text-[10px] text-[#93c5fd] backdrop-blur">
                          COMPRESSED · H.265 CRF 28 · 26.8 MB
                        </span>
                      </div>

                      {/* Architectural schematic visual inside frame */}
                      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.05] text-[#f4f4f5] backdrop-blur">
                          <Play className="ml-0.5 h-5 w-5" />
                        </div>
                        <div className="flex w-full items-center gap-2">
                          {Array.from({ length: 28 }).map((_, i) => {
                            const h = 10 + ((i * 19 + 7) % 28);
                            return (
                              <span
                                key={i}
                                className={cn(
                                  "flex-1 rounded-full",
                                  i < 16 ? "bg-[#3b82f6]/75" : "bg-white/[0.14]"
                                )}
                                style={{ height: `${h}px` }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between font-mono text-[10px] text-[#71717a]">
                        <span>00:17.24 / 04:12.08</span>
                        <span>SSIM 0.974 · BT.709</span>
                      </div>
                    </div>
                  </div>

                  {/* Overlay Split Tint */}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 border-r border-[#60a5fa] bg-[#f4f4f5]/[0.025]"
                    style={{ width: `${splitPercent}%` }}
                  />

                  {/* Interactive Drag Slider Handle */}
                  <div
                    className="pointer-events-none absolute inset-y-0 flex items-center"
                    style={{ left: `${splitPercent}%` }}
                  >
                    <div className="-translate-x-1/2 rounded-full border border-[#60a5fa]/60 bg-[#0e0e12] p-1.5 shadow-xl">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#60a5fa]" />
                    </div>
                  </div>

                  <input
                    type="range"
                    min={15}
                    max={85}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    aria-label="Compare original and compressed frame"
                    className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                  />
                </div>

                {/* Timeline Scrubber Bar */}
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0f0f14] px-3 py-2 font-mono text-[11px] text-[#71717a]">
                  <span className="text-[#f4f4f5]">Drag split</span>
                  <Progress value={splitPercent} className="h-1 flex-1" />
                  <span className="tabular-nums text-[#a1a1aa]">{splitPercent}%</span>
                </div>
              </div>

              {/* Right Metrics Inspector */}
              <div className="flex flex-col gap-3 lg:col-span-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717a]">
                      Measured Savings
                    </span>
                    <Badge variant="success">−68.3%</Badge>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#f4f4f5]">
                      26.8
                    </span>
                    <span className="font-mono text-xs text-[#71717a]">
                      MB from 84.6 MB
                    </span>
                  </div>
                  <Progress value={32} className="mt-3" barClassName="bg-[#10b981]" />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { k: "Video Codec", v: "libx265" },
                    { k: "CRF Quality", v: "28 / slow" },
                    { k: "Audio", v: "AAC 96k" },
                    { k: "Encode Time", v: "38.2s" },
                  ].map((spec) => (
                    <div
                      key={spec.k}
                      className="rounded-lg border border-white/[0.07] bg-[#0f0f14] p-3"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-[#71717a]">
                        {spec.k}
                      </p>
                      <p className="mt-1 font-mono text-xs font-medium text-[#f4f4f5] tabular-nums">
                        {spec.v}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-auto rounded-lg border border-white/[0.06] bg-[#0e0e13] px-3.5 py-2.5 font-mono text-[11px] text-[#71717a]">
                  <span className="text-[#60a5fa]">ffmpeg</span> -c:v libx265 -crf 28 -preset slow -c:a aac -b:a 96k
                </div>
              </div>
            </div>
          )}

          {activeTab === "subtitles" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="flex flex-col gap-2 lg:col-span-7">
                {PREVIEW_CUES.map((cue) => {
                  const active = selectedCue === cue.id;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => setSelectedCue(cue.id)}
                      className={cn(
                        "rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                        active
                          ? "border-[#3b82f6]/40 bg-[#3b82f6]/[0.08]"
                          : "border-white/[0.07] bg-[#0f0f14] hover:border-white/[0.14]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className={active ? "text-[#93c5fd]" : "text-[#71717a]"}>
                          {cue.start} → {cue.end}
                        </span>
                        <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-[#a1a1aa]">
                          {cue.speaker}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#e4e4e7]">
                        {cue.text}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#101016] p-5 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#f4f4f5]">
                      Live Caption Overlay
                    </span>
                    <div className="flex gap-1.5 font-mono text-[10px]">
                      <span className="rounded border border-white/[0.1] bg-white/[0.05] px-2 py-0.5 text-[#f4f4f5]">EN</span>
                      <span className="rounded border border-white/[0.07] px-2 py-0.5 text-[#71717a]">ES</span>
                      <span className="rounded border border-white/[0.07] px-2 py-0.5 text-[#71717a]">HI</span>
                      <span className="rounded border border-white/[0.07] px-2 py-0.5 text-[#71717a]">FR</span>
                    </div>
                  </div>
                  <div className="mt-4 flex aspect-video items-end justify-center rounded-lg border border-white/[0.07] bg-gradient-to-t from-black via-[#121218] to-[#0a0a0e] p-4">
                    <p className="max-w-xs rounded bg-black/80 px-3 py-1.5 text-center text-xs font-medium text-[#f4f4f5] backdrop-blur">
                      {PREVIEW_CUES.find((c) => c.id === selectedCue)?.text}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3.5 text-xs text-[#71717a]">
                  <span>Export formats</span>
                  <span className="font-mono text-[#a1a1aa]">SRT · VTT · Burned MP4</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === "rag" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="flex flex-col gap-3 lg:col-span-7">
                <div className="ml-auto max-w-md rounded-xl border border-white/[0.1] bg-[#16161d] px-4 py-3 text-xs text-[#f4f4f5]">
                  Why aren&apos;t video encodings executed directly inside Next.js API routes?
                </div>
                <div className="max-w-lg rounded-xl border border-[#3b82f6]/25 bg-[#3b82f6]/[0.06] p-4 text-xs leading-relaxed text-[#e4e4e7]">
                  <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#93c5fd]">
                    <Sparkles className="h-3 w-3" />
                    Grounded in 2 transcript chunks · pgvector cosine search
                  </div>
                  Heavy FFmpeg encoding exceeds serverless request limits, so ClipForge
                  streams uploads straight to Cloudinary, verifies media metadata via
                  FFprobe, and dispatches encoding tasks through BullMQ to an isolated
                  worker process.
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["00:12", "00:23"].map((ts) => (
                      <button
                        key={ts}
                        type="button"
                        onClick={() => setSelectedCitation(ts)}
                        className={cn(
                          "rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer",
                          selectedCitation === ts
                            ? "border-[#3b82f6]/50 bg-[#3b82f6]/20 text-[#93c5fd]"
                            : "border-white/[0.1] bg-white/[0.04] text-[#a1a1aa] hover:text-[#f4f4f5]"
                        )}
                      >
                        ↗ Jump to {ts}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4 lg:col-span-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717a]">
                  Retrieved Context · {selectedCitation}
                </p>
                <div className="mt-3 space-y-2.5">
                  <div className="rounded-lg border border-white/[0.07] bg-[#0c0c10] p-3">
                    <div className="flex justify-between font-mono text-[10px] text-[#71717a]">
                      <span>chunk #02 · {selectedCitation === "00:12" ? "00:12–00:22" : "00:23–00:34"}</span>
                      <span className="text-[#10b981]">sim 0.892</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#a1a1aa]">
                      {selectedCitation === "00:12"
                        ? "Direct browser uploads bypass serverless body limits entirely. Once stored, FFprobe verifies the real container and video streams."
                        : "BullMQ dispatches heavy encoding jobs to an isolated worker. Transcripts are chunked with timestamps for grounded vector retrieval."}
                    </p>
                  </div>
                  <p className="font-mono text-[10px] text-[#52525b]">
                    vector(1536) · HNSW · workspace-scoped WHERE clause
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "pipeline" && (
            <div className="space-y-3">
              {PIPELINE_STAGES.map((stage, idx) => (
                <div
                  key={stage.label}
                  className="rounded-xl border border-white/[0.07] bg-[#0f0f14] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.09] bg-white/[0.03] font-mono text-[11px] text-[#a1a1aa]">
                        0{idx + 1}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-[#f4f4f5]">
                          {stage.label}
                        </p>
                        <p className="font-mono text-[10px] text-[#71717a]">
                          queue: {stage.queue}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] text-[#71717a] tabular-nums">
                        {stage.time}
                      </span>
                      {stage.status === "COMPLETED" ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Done
                        </Badge>
                      ) : stage.status === "TRANSCRIBING" ? (
                        <Badge variant="accent">
                          <Cpu className="h-3 w-3 animate-pulse" />
                          76%
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Queued</Badge>
                      )}
                    </div>
                  </div>
                  <Progress
                    value={stage.progress}
                    className="mt-3"
                    barClassName={
                      stage.status === "COMPLETED" ? "bg-[#10b981]" : "bg-[#3b82f6]"
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
