import Link from "next/link";
import { Upload } from "lucide-react";
import { isClerkConfigured, isCloudinaryConfigured, isDatabaseEnvConfigured } from "@/config/env";
import { SetupBanner } from "@/components/shared/setup-banner";
import { VideoLibraryClient } from "@/components/videos/video-library-client";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function VideosPage() {
  const missing: string[] = [];
  if (!isClerkConfigured()) missing.push("Clerk keys");
  if (!isDatabaseEnvConfigured()) missing.push("DATABASE_URL / DIRECT_URL");
  if (!isCloudinaryConfigured()) missing.push("Cloudinary credentials");

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
            Workspace Assets
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
            Video Library
          </h1>
        </div>
        <Button size="sm" asChild>
          <Link href="/upload">
            <Upload className="h-3.5 w-3.5" />
            Upload Video
          </Link>
        </Button>
      </div>

      <SetupBanner missing={missing} />

      <VideoLibraryClient enabled={missing.length === 0} />
    </div>
  );
}
