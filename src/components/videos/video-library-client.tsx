"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Film,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes, formatDuration } from "@clipforge/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface VideoListItem {
  id: string;
  title: string;
  originalFilename: string;
  format: string | null;
  fileSizeBytes: number;
  durationSeconds: number;
  width: number | null;
  height: number | null;
  status: string;
  thumbnailUrl: string | null;
  createdAt: string;
  assetsCount: number;
  jobsCount: number;
}

interface ListVideosResponse {
  videos: VideoListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const STATUS_FILTERS = ["ALL", "UPLOADED", "PROCESSING", "READY", "FAILED"] as const;

export function VideoLibraryClient({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);

  const query = useQuery<ListVideosResponse>({
    queryKey: ["videos", { q: search.trim(), status: statusFilter, page }],
    enabled,
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (search.trim()) sp.set("q", search.trim());
      if (statusFilter !== "ALL") sp.set("status", statusFilter);
      sp.set("page", String(page));
      sp.set("limit", "12");

      const res = await fetch(`/api/videos?${sp.toString()}`);
      const json = (await res.json()) as ListVideosResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load videos.");
      return json;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (videoId: string) => {
      const res = await fetch(`/api/videos/${videoId}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Failed to delete video.");
      }
    },
    onSuccess: () => {
      toast.success("Video removed from workspace");
      void queryClient.invalidateQueries({ queryKey: ["videos"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    },
  });

  if (!enabled) {
    return (
      <EmptyState
        icon={<Film className="h-5 w-5" />}
        title="Connect services to view your library"
        description="Configure Clerk, Neon PostgreSQL, and Cloudinary in .env to upload and browse real workspace videos."
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/settings">Check Integration Readiness</Link>
          </Button>
        }
        className="py-20"
      />
    );
  }

  const videos = query.data?.videos ?? [];
  const pagination = query.data?.pagination;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717a]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or filename…"
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer",
                  statusFilter === status
                    ? "border-[#3b82f6]/40 bg-[#3b82f6]/15 text-[#93c5fd]"
                    : "border-white/[0.08] bg-[#101015] text-[#71717a] hover:text-[#d4d4d8]"
                )}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#101015] p-1 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer",
              viewMode === "grid"
                ? "bg-white/[0.09] text-[#f4f4f5]"
                : "text-[#71717a] hover:text-[#d4d4d8]"
            )}
            aria-label="Grid view"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer",
              viewMode === "list"
                ? "bg-white/[0.09] text-[#f4f4f5]"
                : "text-[#71717a] hover:text-[#d4d4d8]"
            )}
            aria-label="List view"
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Loading Skeletons */}
      {query.isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="studio-card overflow-hidden rounded-xl">
              <Skeleton className="aspect-video w-full rounded-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {query.isError && (
        <div className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/[0.08] p-6 text-center text-xs text-[#fca5a5]">
          {query.error instanceof Error ? query.error.message : "Could not load videos."}
        </div>
      )}

      {/* Empty State */}
      {!query.isLoading && !query.isError && videos.length === 0 && (
        <EmptyState
          icon={<Film className="h-5 w-5" />}
          title={search || statusFilter !== "ALL" ? "No matching videos" : "No videos uploaded yet"}
          description={
            search || statusFilter !== "ALL"
              ? "Try adjusting your search query or status filter."
              : "Upload your first MP4, MOV, or WebM video to start inspecting metadata and running AI tools."
          }
          action={
            <Button size="sm" asChild>
              <Link href="/upload">
                <Upload className="h-3.5 w-3.5" />
                Upload Video
              </Link>
            </Button>
          }
          className="py-20"
        />
      )}

      {/* Grid View */}
      {!query.isLoading && videos.length > 0 && viewMode === "grid" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((video) => (
            <div
              key={video.id}
              className="studio-card studio-card-hover group flex flex-col overflow-hidden rounded-xl"
            >
              <Link
                href={`/videos/${video.id}`}
                className="relative aspect-video overflow-hidden bg-[#060608]"
              >
                {video.thumbnailUrl ? (
                  // Signed Cloudinary URL rendered with native img to avoid Next image proxy signature quirks
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="studio-grid flex h-full w-full items-center justify-center text-[#52525b]">
                    <Film className="h-8 w-8" />
                  </div>
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur">
                    <Play className="ml-0.5 h-4 w-4" />
                  </span>
                </div>

                <span className="absolute bottom-2.5 right-2.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#f4f4f5] backdrop-blur">
                  {formatDuration(video.durationSeconds)}
                </span>
              </Link>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/videos/${video.id}`}
                      className="truncate text-sm font-semibold text-[#f4f4f5] hover:text-[#60a5fa]"
                    >
                      {video.title}
                    </Link>
                    <StatusBadge status={video.status} />
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[#71717a] tabular-nums">
                    {formatBytes(video.fileSizeBytes)}
                    {video.width && video.height ? ` · ${video.width}×${video.height}` : ""}
                    {video.format ? ` · ${video.format.toUpperCase()}` : ""}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <span className="font-mono text-[10px] text-[#52525b]">
                    {new Date(video.createdAt).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete "${video.title}" permanently?`)) {
                        deleteMutation.mutate(video.id);
                      }
                    }}
                    disabled={deleteMutation.isPending}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717a] transition-colors hover:bg-[#ef4444]/15 hover:text-[#fca5a5] cursor-pointer"
                    aria-label={`Delete ${video.title}`}
                  >
                    {deleteMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* List View */}
      {!query.isLoading && videos.length > 0 && viewMode === "list" && (
        <div className="studio-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                <th className="px-4 py-3">Video</th>
                <th className="px-4 py-3">Resolution</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {videos.map((video) => (
                <tr key={video.id} className="transition-colors hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/videos/${video.id}`}
                      className="font-medium text-[#f4f4f5] hover:text-[#60a5fa]"
                    >
                      {video.title}
                    </Link>
                    <p className="mt-0.5 font-mono text-[10px] text-[#71717a]">
                      {video.originalFilename}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#a1a1aa]">
                    {video.width && video.height ? `${video.width}×${video.height}` : "—"}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#a1a1aa]">
                    {formatDuration(video.durationSeconds)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#a1a1aa]">
                    {formatBytes(video.fileSizeBytes)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={video.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/videos/${video.id}`}>Open</Link>
                      </Button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete "${video.title}" permanently?`)) {
                            deleteMutation.mutate(video.id);
                          }
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717a] hover:bg-[#ef4444]/15 hover:text-[#fca5a5] cursor-pointer"
                        aria-label={`Delete ${video.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-[#71717a]">
          <span className="font-mono tabular-nums">
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
