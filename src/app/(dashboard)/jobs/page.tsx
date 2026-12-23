import { Activity } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";

export default function JobsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
            Background Orchestration
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5]">
            Processing Queue
          </h1>
        </div>
        <Badge variant="outline" className="font-mono">
          Milestone 3
        </Badge>
      </div>

      <EmptyState
        icon={<Activity className="h-5 w-5" />}
        title="BullMQ worker monitor ready"
        description="In Milestone 3 we will connect Redis + BullMQ queues (media-probe, video-ffmpeg, ai-pipeline, video-clips) with live progress polling, retries, exponential backoff, and cancellation."
        className="py-20"
      />
    </div>
  );
}
