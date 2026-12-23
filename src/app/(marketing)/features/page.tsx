import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  Gauge,
  Globe2,
  Lock,
  MessageSquareText,
  Scissors,
  Sparkles,
  Subtitles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const SECTIONS = [
  {
    id: "compression",
    eyebrow: "Media Processing Engine",
    title: "Measured FFmpeg compression & stream verification",
    description:
      "Every encode runs inside an isolated worker using strict argument arrays — never shell string interpolation. Compare real output bytes and resolution before downloading.",
    items: [
      {
        icon: Gauge,
        title: "Four Encoding Presets",
        text: "Fast, Balanced, Maximum (H.265), and Custom with granular CRF, preset, max resolution, audio codec, and optional bitrate targets.",
      },
      {
        icon: Cpu,
        title: "FFprobe Verification",
        text: "Container, video codec, audio codec, FPS, bitrate, and duration are inspected directly from the uploaded asset instead of trusting browser metadata.",
      },
    ],
  },
  {
    id: "subtitles",
    eyebrow: "Transcription & Localization",
    title: "Frame-accurate subtitles across multiple languages",
    description:
      "Audio is extracted cleanly via FFmpeg and split with timestamp-aware segmentation so long files never lose segments.",
    items: [
      {
        icon: Subtitles,
        title: "Interactive Subtitle Editor",
        text: "Edit caption wording, adjust start/end timing, preview overlays live, export SRT/VTT, or burn captions directly into MP4 outputs.",
      },
      {
        icon: Globe2,
        title: "Contextual Batch Translation",
        text: "Translate subtitles in context-preserving batches while keeping segment sequence numbers and timestamps strictly intact.",
      },
    ],
  },
  {
    id: "intelligence",
    eyebrow: "Video Intelligence & Security",
    title: "Transcript-grounded RAG & workspace isolation",
    description:
      "Your video library is strictly partitioned by workspace membership. Every vector query filters by both workspaceId and videoId before context reaches the LLM.",
    items: [
      {
        icon: MessageSquareText,
        title: "Chat with Citations",
        text: "Semantic chunks stored in Neon pgvector (1536 dims, HNSW) retrieve relevant sections and return answers linked to real timestamps.",
      },
      {
        icon: Sparkles,
        title: "Summaries & Chapters",
        text: "Generate short and detailed summaries, key takeaways, topic tags, and timestamped chapters grounded in the real transcript.",
      },
      {
        icon: Scissors,
        title: "Highlight Clip Extraction",
        text: "Surface noteworthy sections from transcript context, configure clip duration, and export short clips using FFmpeg.",
      },
      {
        icon: Lock,
        title: "Signed Media Delivery",
        text: "Assets are stored with authenticated delivery types and accessed only after server-side ownership checks.",
      },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <Badge variant="accent" className="font-mono uppercase tracking-wider">
          Feature Architecture
        </Badge>
        <h1 className="mt-4 text-4xl font-semibold tracking-[-0.035em] text-[#f4f4f5] sm:text-5xl">
          Built like a real commercial video studio, not a wrapper.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#a1a1aa]">
          Every stage — from signed direct upload to FFmpeg transcoding, subtitle
          translation, and pgvector retrieval — is architected with clean module
          boundaries and strict authorization.
        </p>
      </div>

      <div className="mt-16 space-y-20">
        {SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24">
            <div className="border-t border-white/[0.07] pt-10">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#60a5fa]">
                {section.eyebrow}
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#f4f4f5] sm:text-3xl">
                {section.title}
              </h2>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#a1a1aa]">
                {section.description}
              </p>

              <div className="mt-8 grid gap-4 md:grid-cols-2">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="studio-card studio-card-hover rounded-xl p-6"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.1] bg-[#14141b] text-[#60a5fa]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="mt-4 text-sm font-semibold text-[#f4f4f5]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                        {item.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ))}
      </div>

      <div className="mt-20 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0e0e13] p-8 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-lg font-semibold text-[#f4f4f5]">
            Explore the studio workspace
          </h3>
          <p className="mt-1 text-sm text-[#a1a1aa]">
            Create a free workspace and inspect your real processing metrics.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard">
            Open Studio
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
