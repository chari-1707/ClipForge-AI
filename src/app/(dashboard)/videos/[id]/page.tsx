import { notFound } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/auth/session";
import { getWorkspaceVideoById } from "@/modules/videos/service";
import { VideoWorkspaceClient } from "@/components/videos/video-workspace-client";
import { AppError } from "@/lib/errors";
import { SetupBanner } from "@/components/shared/setup-banner";

export const dynamic = "force-dynamic";

export default async function VideoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let video;
  try {
    const ctx = await requireAuthenticatedContext();
    video = await getWorkspaceVideoById(ctx.workspace.id, id);
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 404) {
      notFound();
    }
    return (
      <div className="space-y-4">
        <SetupBanner missing={["Clerk authentication", "DATABASE_URL", "Cloudinary credentials"]} />
      </div>
    );
  }

  return <VideoWorkspaceClient initialVideo={video} />;
}
