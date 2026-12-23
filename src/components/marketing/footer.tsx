import Link from "next/link";
import { Logo } from "@/components/shared/logo";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/features" },
      { label: "Compression Lab", href: "/features#compression" },
      { label: "Subtitle Studio", href: "/features#subtitles" },
      { label: "RAG Video Chat", href: "/features#intelligence" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Platform",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Upload Video", href: "/upload" },
      { label: "Video Library", href: "/videos" },
      { label: "Processing Queue", href: "/jobs" },
      { label: "Workspaces", href: "/workspaces" },
    ],
  },
  {
    title: "Architecture",
    links: [
      { label: "Pipeline Overview", href: "/#pipeline" },
      { label: "FFmpeg Worker", href: "/features#compression" },
      { label: "pgvector RAG", href: "/features#intelligence" },
      { label: "API Health", href: "/api/health" },
    ],
  },
] as const;

export function MarketingFooter() {
  return (
    <footer className="border-t border-white/[0.06] bg-[#070709]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#71717a]">
              Production-grade video compression, transcription, subtitle engineering,
              and transcript-grounded AI intelligence — built with a modular monolith
              and isolated FFmpeg workers.
            </p>
            <div className="mt-5 flex items-center gap-2 font-mono text-[11px] text-[#71717a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
              Next.js · Prisma · pgvector · BullMQ · FFmpeg
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#a1a1aa]">
                  {col.title}
                </h4>
                <ul className="mt-3.5 space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-sm text-[#71717a] transition-colors hover:text-[#f4f4f5]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/[0.06] pt-6 sm:flex-row sm:items-center">
          <p className="text-xs text-[#71717a]">
            © {new Date().getFullYear()} ClipForge AI. Engineered for precision media workflows.
          </p>
          <p className="font-mono text-[11px] text-[#52525b]">
            v0.1.0 · MILESTONE 1
          </p>
        </div>
      </div>
    </footer>
  );
}
