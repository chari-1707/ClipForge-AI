"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Play, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { formatDuration } from "@clipforge/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";

interface SearchHit {
  videoId: string;
  videoTitle: string;
  chunkIndex: number;
  startTime: number;
  endTime: number;
  content: string;
  similarity: number;
}

export function SemanticSearchClient({ enabled }: { enabled: boolean }) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchHit[] | null>(null);
  const [providerMeta, setProviderMeta] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&limit=12`);
      const json = (await res.json()) as {
        results?: SearchHit[];
        provider?: string;
        model?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Semantic search failed.");
      setResults(json.results ?? []);
      setProviderMeta(`${json.provider ?? "ai"} · ${json.model ?? ""}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  if (!enabled) {
    return (
      <EmptyState
        icon={<Sparkles className="h-5 w-5" />}
        title="Configure database & AI keys to enable semantic search"
        description="Set DATABASE_URL, Clerk keys, and GEMINI_API_KEY (free tier) or OPENAI_API_KEY in .env to query across all indexed videos."
        className="py-16"
      />
    );
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSearch}
        className="studio-card flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717a]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search spoken concepts across your entire video library…"
            className="h-11 pl-10 text-sm"
          />
        </div>
        <Button type="submit" size="lg" disabled={loading || query.trim().length < 2}>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Search Vectors
        </Button>
      </form>

      {providerMeta && (
        <div className="flex items-center justify-between font-mono text-[11px] text-[#71717a]">
          <span>{results?.length ?? 0} matching transcript chunk(s)</span>
          <Badge variant="outline">{providerMeta}</Badge>
        </div>
      )}

      {results === null ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="Ask in natural language"
          description="Matches meaning — not just exact keywords — using Neon pgvector cosine similarity scoped strictly to your workspace."
          className="py-16"
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No indexed video matches found"
          description="Open any transcribed video and click 'Index for Chat' under Summary & Chat to add it to vector search."
          className="py-16"
        />
      ) : (
        <div className="space-y-3">
          {results.map((hit) => (
            <Link
              key={`${hit.videoId}-${hit.chunkIndex}`}
              href={`/videos/${hit.videoId}`}
              className="studio-card studio-card-hover block rounded-xl p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-semibold text-[#f4f4f5]">
                    {hit.videoTitle}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-[#3b82f6]/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#93c5fd]">
                    <Play className="h-2.5 w-2.5" />
                    {formatDuration(hit.startTime)}–{formatDuration(hit.endTime)}
                  </span>
                </div>
                <Badge variant="success" className="font-mono">
                  {(hit.similarity * 100).toFixed(1)}% match
                </Badge>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#a1a1aa]">
                {hit.content}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
