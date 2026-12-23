import { HardDrive, Lock, ShieldCheck, Zap } from "lucide-react";
import { formatBytes } from "@clipforge/shared";
import { getServerEnv, isClerkConfigured, isCloudinaryConfigured, isDatabaseEnvConfigured } from "@/config/env";
import { VideoDropzone } from "@/components/upload/video-dropzone";
import { SetupBanner } from "@/components/shared/setup-banner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default function UploadPage() {
  const clerkOk = isClerkConfigured();
  const dbOk = isDatabaseEnvConfigured();
  const cloudinaryOk = isCloudinaryConfigured();
  const maxUploadBytes = getServerEnv().CLOUDINARY_MAX_UPLOAD_BYTES;

  const missing: string[] = [];
  if (!clerkOk) missing.push("Clerk keys");
  if (!dbOk) missing.push("DATABASE_URL / DIRECT_URL");
  if (!cloudinaryOk) missing.push("CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET");

  const readyToUpload = missing.length === 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
          Media Ingestion
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
          Upload Video
        </h1>
        <p className="mt-1.5 text-sm text-[#a1a1aa]">
          Upload MP4, MOV, or WebM files directly to Cloudinary with chunked streaming and server-side verification.
        </p>
      </div>

      <SetupBanner missing={missing} />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <VideoDropzone
            maxUploadBytes={maxUploadBytes}
            readyToUpload={readyToUpload}
          />
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Upload Pipeline</CardTitle>
              <CardDescription>
                Zero video bytes pass through serverless API routes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              {[
                {
                  icon: ShieldCheck,
                  title: "Signed Upload Ticket",
                  text: "Server validates workspace quotas and signs a scoped Cloudinary public_id.",
                },
                {
                  icon: Zap,
                  title: "Direct Chunked Stream",
                  text: "Files above 6 MB automatically stream in chunks with live progress and abort support.",
                },
                {
                  icon: Lock,
                  title: "Authenticated Storage",
                  text: "Assets are stored privately under your workspace folder and served only via signed URLs.",
                },
                {
                  icon: HardDrive,
                  title: "Server Metadata Check",
                  text: "Actual bytes, duration, dimensions, and codecs are verified via Cloudinary Admin API before saving.",
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#14141b] text-[#60a5fa]">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <p className="font-medium text-[#f4f4f5]">{step.title}</p>
                      <p className="mt-0.5 leading-relaxed text-[#71717a]">{step.text}</p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <div className="studio-card rounded-xl p-4 font-mono text-[11px] text-[#a1a1aa]">
            <div className="flex items-center justify-between">
              <span className="text-[#71717a]">Max file size</span>
              <span className="tabular-nums text-[#f4f4f5]">
                {formatBytes(maxUploadBytes, 0)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[#71717a]">Chunk threshold</span>
              <span className="tabular-nums text-[#f4f4f5]">6 MB</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[#71717a]">Formats</span>
              <span className="text-[#f4f4f5]">MP4 · MOV · WebM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
