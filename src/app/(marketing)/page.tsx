import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  Database,
  Film,
  Gauge,
  Globe2,
  Layers,
  MessageSquareText,
  Scissors,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StudioWorkbenchPreview } from "@/components/marketing/studio-workbench-preview";

const BENTO_FEATURES = [
  {
    icon: Gauge,
    eyebrow: "FFmpeg Engine",
    title: "Lossless-feeling compression with real metrics",
    description:
      "Fast, Balanced, Maximum, and Custom presets across H.264 & H.265. Tune CRF, encoding preset, resolution, and bitrate — then inspect original vs. compressed side by side.",
    spec: "CRF 16–40 · H.264 / H.265",
    span: "lg:col-span-7",
  },
  {
    icon: Subtitles,
    eyebrow: "Speech-to-Text",
    title: "Timestamped subtitles you can edit",
    description:
      "Automatic audio extraction, duration-aware chunking, editable SRT/VTT cue studio, and burned-in FFmpeg exports.",
    spec: "SRT · VTT · Burn-in MP4",
    span: "lg:col-span-5",
  },
  {
    icon: Globe2,
    eyebrow: "Contextual Batches",
    title: "Multilingual translation",
    description:
      "Translate entire subtitle tracks in contextual LLM batches so phrasing stays coherent while preserving exact segment ordering and timecodes.",
    spec: "Context-window batched",
    span: "lg:col-span-4",
  },
  {
    icon: MessageSquareText,
    eyebrow: "Grounded RAG",
    title: "Chat with every spoken second",
    description:
      "Transcripts are semantically chunked and embedded into Neon pgvector. Every answer cites clickable timestamps and abstains when unsupported.",
    spec: "vector(1536) · HNSW index",
    span: "lg:col-span-4",
  },
  {
    icon: Scissors,
    eyebrow: "Clip Extraction",
    title: "Highlights & short clips",
    description:
      "Identify compelling transcript moments, configure target duration, cut precise clips via FFmpeg, and preview or download immediately.",
    spec: "FFmpeg stream slicing",
    span: "lg:col-span-4",
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    icon: Upload,
    title: "Signed Direct Upload",
    detail: "Browser streams MP4/MOV/WebM straight to Cloudinary with zero serverless body overhead.",
  },
  {
    step: "02",
    icon: Film,
    title: "FFprobe Verification",
    detail: "Worker verifies container, codecs, resolution, bitrate, and duration directly from media bytes.",
  },
  {
    step: "03",
    icon: Cpu,
    title: "BullMQ Worker Pool",
    detail: "Dedicated Redis queues isolate CPU-heavy FFmpeg encodes from fast I/O AI pipelines.",
  },
  {
    step: "04",
    icon: Sparkles,
    title: "AI Intelligence",
    detail: "Provider-agnostic STT, summaries, chapters, translations, and highlight discovery.",
  },
  {
    step: "05",
    icon: Database,
    title: "pgvector & Export",
    detail: "PostgreSQL stores truth, vectors enable RAG search, and outputs stream via signed URLs.",
  },
];

const STACK_STRIP = [
  "Next.js 16",
  "TypeScript",
  "Neon PostgreSQL",
  "pgvector",
  "Prisma 7",
  "Cloudinary",
  "Redis + BullMQ",
  "FFmpeg n9.1",
  "Clerk Auth",
];

export default function LandingPage() {
  return (
    <div className="relative overflow-hidden">
      {/* Subtle Ambient Hero Backdrop */}
      <div className="studio-hero-glow pointer-events-none absolute inset-x-0 top-0 h-[680px]" />
      <div className="studio-dots pointer-events-none absolute inset-x-0 top-0 h-[560px] [mask-image:radial-gradient(ellipse_65%_55%_at_50%_15%,#000_35%,transparent_100%)]" />

      {/* HERO SECTION */}
      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-20 sm:px-6 sm:pt-28 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111116]/90 px-3.5 py-1 text-xs text-[#d4d4d8] shadow-sm backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3b82f6]" />
            <span>Modular Video Engine + Grounded AI Studio</span>
          </div>

          <h1 className="text-balance text-4xl font-semibold tracking-[-0.035em] text-[#f4f4f5] sm:text-6xl sm:leading-[1.06]">
            Engineer, transcribe, and interrogate every frame.
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-relaxed text-[#a1a1aa] sm:text-lg">
            ClipForge AI combines an isolated FFmpeg compression and clipping worker
            with timestamped transcription, multilingual subtitles, summaries, and
            pgvector-grounded chat inside one obsidian studio dashboard.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/dashboard">
                Launch Studio
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/features">Explore Capabilities</Link>
            </Button>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-[11px] text-[#71717a]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10b981]" />
              Workspace-isolated auth
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-[#60a5fa]" />
              Retryable BullMQ jobs
            </span>
            <span>Zero mock processing</span>
          </div>
        </div>

        {/* Heavy Interactive Workbench Preview */}
        <div className="mt-14 sm:mt-16">
          <StudioWorkbenchPreview />
        </div>
      </section>

      {/* TECH STACK STRIP */}
      <section className="border-y border-white/[0.06] bg-[#0c0c10]/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-6 sm:px-6 lg:px-8">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#52525b]">
            Built on
          </span>
          {STACK_STRIP.map((tech) => (
            <span
              key={tech}
              className="font-mono text-xs font-medium text-[#a1a1aa]"
            >
              {tech}
            </span>
          ))}
        </div>
      </section>

      {/* BENTO FEATURE GRID */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge variant="accent" className="font-mono uppercase tracking-wider">
            Capabilities
          </Badge>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-4xl">
            Every media operation behind one unified control plane.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#a1a1aa] sm:text-base">
            No fragmented scripts or manual FFmpeg flags. Upload once, track every
            background stage, and export verified outputs from a single workspace.
          </p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-12">
          {BENTO_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className={`studio-card studio-card-hover flex flex-col justify-between rounded-2xl p-6 sm:p-7 ${feat.span}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-[#14141b] text-[#f4f4f5]">
                      <Icon className="h-4.5 w-4.5 text-[#60a5fa]" />
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717a]">
                      {feat.eyebrow}
                    </span>
                  </div>
                  <h3 className="mt-6 text-lg font-semibold tracking-tight text-[#f4f4f5]">
                    {feat.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#a1a1aa]">
                    {feat.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-4">
                  <span className="font-mono text-[11px] text-[#71717a]">
                    {feat.spec}
                  </span>
                  <Link
                    href="/features"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#d4d4d8] transition-colors hover:text-white"
                  >
                    Details
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ARCHITECTURE PIPELINE */}
      <section
        id="pipeline"
        className="border-t border-white/[0.06] bg-[#0b0b0f]/80 py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <Badge variant="neutral" className="font-mono uppercase tracking-wider">
                System Architecture
              </Badge>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-4xl">
                Designed to stay reliable under heavy video workloads.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#a1a1aa]">
              Web traffic runs on Vercel serverless while heavy FFmpeg and batch AI
              pipelines run independently inside Dockerized workers.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-5">
            {PIPELINE_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="studio-card relative flex flex-col rounded-xl p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-medium text-[#60a5fa]">
                      {item.step}
                    </span>
                    <Icon className="h-4 w-4 text-[#71717a]" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-[#f4f4f5]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="studio-card relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0e0e13] px-6 py-16 text-center sm:px-12">
          <div className="studio-hero-glow pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-4xl">
              Ready to run your first video through ClipForge?
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#a1a1aa] sm:text-base">
              Start on the free workspace tier with signed direct uploads, full
              metadata tracking, and provider-agnostic AI pipelines.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="lg" asChild>
                <Link href="/sign-up">
                  Create Free Studio
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link href="/pricing">View Plans</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
