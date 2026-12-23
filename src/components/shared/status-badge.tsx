import { Badge } from "@/components/ui/badge";

const STATUS_MAP: Record<
    string,
    { label: string; variant: "neutral" | "accent" | "success" | "warning" | "danger"; dot: string }
> = {
    READY: { label: "Ready", variant: "success", dot: "bg-[#10b981]" },
    COMPLETED: { label: "Completed", variant: "success", dot: "bg-[#10b981]" },
    UPLOADED: { label: "Uploaded", variant: "neutral", dot: "bg-[#a1a1aa]" },
    UPLOADING: { label: "Uploading", variant: "accent", dot: "bg-[#3b82f6] animate-pulse" },
    QUEUED: { label: "Queued", variant: "neutral", dot: "bg-[#a1a1aa]" },
    DOWNLOADING: { label: "Downloading", variant: "accent", dot: "bg-[#3b82f6] animate-pulse" },
    PROCESSING: { label: "Processing", variant: "warning", dot: "bg-[#f59e0b] animate-pulse" },
    COMPRESSING: { label: "Compressing", variant: "accent", dot: "bg-[#3b82f6] animate-pulse" },
    TRANSCRIBING: { label: "Transcribing", variant: "accent", dot: "bg-[#3b82f6] animate-pulse" },
    GENERATING_OUTPUTS: { label: "Finalizing", variant: "warning", dot: "bg-[#f59e0b] animate-pulse" },
    FAILED: { label: "Failed", variant: "danger", dot: "bg-[#ef4444]" },
    CANCELLED: { label: "Cancelled", variant: "neutral", dot: "bg-[#71717a]" },
};

export function StatusBadge({ status }: { status: string }) {
    const cfg = STATUS_MAP[status] ?? {
        label: status,
        variant: "neutral" as const,
        dot: "bg-[#71717a]",
    };

    return (
        <Badge variant={cfg.variant}>
            <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
        </Badge>
    );
}
