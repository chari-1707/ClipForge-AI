"use client";

import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { Menu, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardTopbar({
  clerkEnabled,
  userEmail,
  onOpenMobile,
}: {
  clerkEnabled: boolean;
  userEmail: string | null;
  onOpenMobile: () => void;
}) {
  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b border-white/[0.06] bg-[#09090b]/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.09] text-[#a1a1aa] hover:text-[#f4f4f5] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <Link
          href="/videos"
          className="hidden items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#111116] px-3 py-1.5 text-xs text-[#71717a] transition-colors hover:border-white/[0.14] hover:text-[#a1a1aa] sm:flex sm:w-64 md:w-72"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search videos or jobs…</span>
          <kbd className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#71717a]">
            ⌘K
          </kbd>
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 rounded-full border border-white/[0.07] bg-[#101015] px-3 py-1 font-mono text-[10px] text-[#a1a1aa] md:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[#f59e0b]" />
          Worker: M3 Pending
        </div>

        <Button size="sm" asChild>
          <Link href="/upload">
            <Upload className="h-3.5 w-3.5" />
            Upload Video
          </Link>
        </Button>

        {clerkEnabled && userEmail ? (
          <UserButton
            appearance={{
              elements: {
                avatarBox: "h-8 w-8 ring-1 ring-white/[0.14]",
              },
            }}
          />
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
        )}
      </div>
    </header>
  );
}
