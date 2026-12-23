import Link from "next/link";
import {
    Activity,
    ArrowRight,
    CheckCircle2,
    Clock,
    Film,
    Gauge,
    HardDrive,
    MessageSquareText,
    Sparkles,
    Subtitles,
    Upload,
} from "lucide-react";
import { formatBytes, formatDuration } from "@clipforge/shared";
import { getDashboardSnapshot } from "@/modules/dashboard/queries";
import { MetricCard } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/shared/empty-state";
import { SetupBanner } from "@/components/shared/setup-banner";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export const dynamic = "force-dynamic";

const QUICK_ACTIONS = [
    {
        title: "Upload Video",
        description: "Direct signed Cloudinary upload (MP4, MOV, WebM)",
        href: "/upload",
        icon: Upload,
        badge: "M2",
    },
    {
        title: "Compress Media",
        description: "H.264 / H.265 presets with measured byte savings",
        href: "/videos",
        icon: Gauge,
        badge: "M4",
    },
    {
        title: "Subtitles & Translate",
        description: "AI transcription, cue editing & contextual batches",
        href: "/ai-tools",
        icon: Subtitles,
        badge: "M5–M6",
    },
    {
        title: "Chat with Video",
        description: "Grounded pgvector RAG with clickable timecodes",
        href: "/ai-tools",
        icon: MessageSquareText,
        badge: "M7",
    },
];

export default async function DashboardPage() {
    const snapshot = await getDashboardSnapshot();

    const missing: string[] = [];
    if (!snapshot.configured.clerk) missing.push("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY");
    if (!snapshot.configured.database) missing.push("DATABASE_URL / DIRECT_URL");

    const creditBalance = snapshot.workspace?.creditBalance ?? 0;
    const monthlyCap = snapshot.workspace?.monthlyCreditCap ?? 120;
    const creditPercent = monthlyCap > 0 ? Math.round((creditBalance / monthlyCap) * 100) : 0;

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
                        {snapshot.workspace ? snapshot.workspace.name : "Studio Control Plane"}
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
                        {snapshot.user ? `Welcome back, ${snapshot.user.name}` : "Overview"}
                    </h1>
                </div>
                <div className="flex items-center gap-2.5">
                    <Button variant="secondary" size="sm" asChild>
                        <Link href="/jobs">
                            <Activity className="h-3.5 w-3.5" />
                            Queue Monitor
                        </Link>
                    </Button>
                    <Button size="sm" asChild>
                        <Link href="/upload">
                            <Upload className="h-3.5 w-3.5" />
                            Upload Video
                        </Link>
                    </Button>
                </div>
            </div>

            <SetupBanner missing={missing} />

            {/* Real Database KPI Row */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                    label="Total Videos"
                    value={snapshot.stats.totalVideos.toLocaleString()}
                    sublabel={
                        snapshot.authenticated
                            ? "Stored in workspace database"
                            : "Connect Clerk & Neon to load live counts"
                    }
                    icon={<Film className="h-4 w-4" />}
                />
                <MetricCard
                    label="Processed Outputs"
                    value={snapshot.stats.processedVideos.toLocaleString()}
                    sublabel="Videos marked READY after pipeline"
                    icon={<CheckCircle2 className="h-4 w-4" />}
                />
                <MetricCard
                    label="Storage Used"
                    value={formatBytes(snapshot.stats.storageUsedBytes)}
                    sublabel="Tracked across originals & processed assets"
                    icon={<HardDrive className="h-4 w-4" />}
                />
                <MetricCard
                    label="Processing Minutes"
                    value={snapshot.stats.processingMinutes.toFixed(1)}
                    sublabel={`${snapshot.stats.activeJobs} active job(s) in queue`}
                    icon={<Clock className="h-4 w-4" />}
                />
            </div>

            {/* Quick Studio Actions */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {QUICK_ACTIONS.map(action => {
                    const Icon = action.icon;
                    return (
                        <Link
                            key={action.title}
                            href={action.href}
                            className="studio-card studio-card-hover group flex flex-col justify-between rounded-xl p-4"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.09] bg-[#14141b] text-[#60a5fa]">
                                    <Icon className="h-4 w-4" />
                                </div>
                                <Badge variant="outline" className="font-mono text-[10px]">
                                    {action.badge}
                                </Badge>
                            </div>
                            <div className="mt-4">
                                <div className="flex items-center justify-between">
                                    <p className="text-xs font-semibold text-[#f4f4f5]">{action.title}</p>
                                    <ArrowRight className="h-3 w-3 text-[#52525b] transition-transform group-hover:translate-x-0.5 group-hover:text-[#f4f4f5]" />
                                </div>
                                <p className="mt-1 text-[11px] leading-relaxed text-[#71717a]">{action.description}</p>
                            </div>
                        </Link>
                    );
                })}
            </div>

            {/* Main Content Grid */}
            <div className="grid gap-5 lg:grid-cols-12">
                {/* Recent Videos */}
                <Card className="lg:col-span-7">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle>Recent Videos</CardTitle>
                            <CardDescription>Latest assets uploaded to your active workspace.</CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" asChild>
                            <Link href="/videos">
                                View all
                                <ArrowRight className="h-3 w-3" />
                            </Link>
                        </Button>
                    </CardHeader>
                    <CardContent>
                        {snapshot.recentVideos.length === 0 ? (
                            <EmptyState
                                icon={<Film className="h-5 w-5" />}
                                title="No videos uploaded yet"
                                description="Signed direct-to-Cloudinary video uploads will be wired in Milestone 2. Your real library will appear here."
                                action={
                                    <Button size="sm" variant="secondary" asChild>
                                        <Link href="/upload">
                                            <Upload className="h-3.5 w-3.5" />
                                            Go to Upload
                                        </Link>
                                    </Button>
                                }
                            />
                        ) : (
                            <div className="divide-y divide-white/[0.06]">
                                {snapshot.recentVideos.map(video => (
                                    <Link
                                        key={video.id}
                                        href={`/videos/${video.id}`}
                                        className="flex items-center justify-between gap-4 py-3 transition-colors hover:bg-white/[0.02]"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-xs font-medium text-[#f4f4f5]">{video.title}</p>
                                            <p className="mt-0.5 font-mono text-[11px] text-[#71717a] tabular-nums">
                                                {formatDuration(video.durationSeconds)} ·{" "}
                                                {formatBytes(video.fileSizeBytes)}
                                                {video.width && video.height ? ` · ${video.width}×${video.height}` : ""}
                                            </p>
                                        </div>
                                        <StatusBadge status={video.status} />
                                    </Link>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Credits + Recent Processing Jobs */}
                <div className="space-y-5 lg:col-span-5">
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle>Available Credits</CardTitle>
                                <Badge variant="accent" className="font-mono">
                                    {snapshot.workspace?.planTier ?? "FREE"}
                                </Badge>
                            </div>
                            <CardDescription>Server-enforced workspace credit balance.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-baseline justify-between">
                                <span className="font-mono text-2xl font-semibold tabular-nums text-[#f4f4f5]">
                                    {snapshot.authenticated ? creditBalance : "—"}
                                </span>
                                <span className="font-mono text-xs text-[#71717a] tabular-nums">
                                    / {snapshot.authenticated ? monthlyCap : "—"} monthly
                                </span>
                            </div>
                            <Progress value={snapshot.authenticated ? creditPercent : 0} className="mt-3" />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Processing Queue</CardTitle>
                                <CardDescription>Recent BullMQ worker jobs.</CardDescription>
                            </div>
                            <Button variant="ghost" size="sm" asChild>
                                <Link href="/jobs">Monitor</Link>
                            </Button>
                        </CardHeader>
                        <CardContent>
                            {snapshot.recentJobs.length === 0 ? (
                                <EmptyState
                                    icon={<Sparkles className="h-4 w-4" />}
                                    title="Queue is idle"
                                    description="Compression, transcription, embedding, and clip extraction jobs will stream progress here."
                                    className="py-8"
                                />
                            ) : (
                                <div className="space-y-3">
                                    {snapshot.recentJobs.map(job => (
                                        <div
                                            key={job.id}
                                            className="rounded-lg border border-white/[0.07] bg-[#0b0b0f] p-3"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="truncate text-xs font-medium text-[#f4f4f5]">
                                                        {job.videoTitle}
                                                    </p>
                                                    <p className="font-mono text-[10px] text-[#71717a]">{job.type}</p>
                                                </div>
                                                <StatusBadge status={job.status} />
                                            </div>
                                            <Progress value={job.progress} className="mt-2.5" />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Recent Activity */}
            <Card>
                <CardHeader>
                    <CardTitle>Recent Usage Activity</CardTitle>
                    <CardDescription>
                        Auditable usage ledger records written idempotently per operation.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {snapshot.recentActivity.length === 0 ? (
                        <p className="rounded-lg border border-white/[0.06] bg-[#0b0b0f] px-4 py-6 text-center text-xs text-[#71717a]">
                            No usage events recorded yet. Upload and processing activity will populate this ledger
                            automatically.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead>
                                    <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                                        <th className="pb-2.5 pr-4">Metric</th>
                                        <th className="pb-2.5 pr-4">Quantity</th>
                                        <th className="pb-2.5 pr-4">Credits</th>
                                        <th className="pb-2.5">Recorded</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/[0.05]">
                                    {snapshot.recentActivity.map(item => (
                                        <tr key={item.id}>
                                            <td className="py-2.5 pr-4 font-mono text-[#e4e4e7]">{item.metric}</td>
                                            <td className="py-2.5 pr-4 font-mono tabular-nums text-[#a1a1aa]">
                                                {item.quantity}
                                            </td>
                                            <td className="py-2.5 pr-4 font-mono tabular-nums text-[#a1a1aa]">
                                                {item.creditsCharged}
                                            </td>
                                            <td className="py-2.5 font-mono text-[#71717a]">
                                                {new Date(item.createdAt).toLocaleString()}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
