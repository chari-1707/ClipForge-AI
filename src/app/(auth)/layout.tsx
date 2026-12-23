import type { ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/shared/logo";

const HIGHLIGHTS = [
  "Signed direct-to-Cloudinary video uploads",
  "Isolated BullMQ + FFmpeg worker pipeline",
  "pgvector-grounded RAG chat with timestamps",
  "Workspace-scoped authorization on every route",
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-[#09090b] lg:grid-cols-2">
      {/* Left Branded Obsidian Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.06] bg-[#0b0b0f] p-12 lg:flex">
        <div className="studio-dots pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_75%_65%_at_30%_30%,#000_35%,transparent_100%)]" />
        <div className="studio-hero-glow pointer-events-none absolute inset-x-0 top-0 h-96" />

        <div className="relative z-10">
          <Link href="/">
            <Logo showBadge />
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#60a5fa]">
            ClipForge Studio
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#f4f4f5]">
            Precision video processing and AI intelligence, engineered in one workspace.
          </h1>
          <ul className="mt-8 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-center gap-3 text-sm text-[#a1a1aa]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#60a5fa]" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 font-mono text-[11px] text-[#52525b]">
          Next.js 16 · Prisma 7 · Neon pgvector · FFmpeg n9.1
        </div>
      </div>

      {/* Right Auth Form Container */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="mb-8 lg:hidden">
          <Link href="/">
            <Logo showBadge />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
