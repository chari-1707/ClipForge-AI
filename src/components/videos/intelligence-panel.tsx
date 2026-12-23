"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BookOpen,
  Database,
  Loader2,
  MessageSquareText,
  Play,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatDuration, type ChatCitation, type VideoChapter } from "@clipforge/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface SummaryData {
  shortSummary: string;
  detailedSummary: string;
  keyTakeaways: string[];
  topics: string[];
  chapters: VideoChapter[];
  discussionPoints: string[];
  provider: string;
  model: string;
}

interface ChatMessageItem {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: ChatCitation[];
  grounded: boolean;
  provider?: string | null;
  model?: string | null;
  createdAt: string;
}

interface JobItem {
  id: string;
  type: string;
  status: string;
  progress: number;
  stageLabel: string | null;
  errorMessage: string | null;
}

const STARTER_QUESTIONS = [
  "What are the main points covered in this video?",
  "Summarize the technical architecture discussed.",
  "What action items or recommendations were mentioned?",
];

export function IntelligencePanel({
  videoId,
  onSeek,
}: {
  videoId: string;
  onSeek: (seconds: number) => void;
}) {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState("");

  const summaryQuery = useQuery<{ summary: SummaryData | null }>({
    queryKey: ["video-summary", videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/summary`);
      const json = (await res.json()) as { summary?: SummaryData | null; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load summary.");
      return { summary: json.summary ?? null };
    },
  });

  const chatQuery = useQuery<{ indexedChunks: number; messages: ChatMessageItem[] }>({
    queryKey: ["video-chat", videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/chat`);
      const json = (await res.json()) as {
        indexedChunks?: number;
        messages?: ChatMessageItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load chat.");
      return {
        indexedChunks: json.indexedChunks ?? 0,
        messages: json.messages ?? [],
      };
    },
  });

  const jobsQuery = useQuery<{ jobs: JobItem[]; activeCount: number }>({
    queryKey: ["video-jobs", videoId, "intelligence"],
    queryFn: async () => {
      const [sRes, eRes] = await Promise.all([
        fetch(`/api/jobs?videoId=${videoId}&type=SUMMARIZATION&limit=2`),
        fetch(`/api/jobs?videoId=${videoId}&type=EMBEDDING_GENERATION&limit=2`),
      ]);
      const sJson = (await sRes.json()) as { jobs?: JobItem[]; activeCount?: number };
      const eJson = (await eRes.json()) as { jobs?: JobItem[]; activeCount?: number };
      return {
        jobs: [...(sJson.jobs ?? []), ...(eJson.jobs ?? [])],
        activeCount: (sJson.activeCount ?? 0) + (eJson.activeCount ?? 0),
      };
    },
    refetchInterval: (q) => ((q.state.data?.activeCount ?? 0) > 0 ? 2_500 : 12_000),
  });

  const triggerJobMutation = useMutation({
    mutationFn: async (type: "SUMMARIZATION" | "EMBEDDING_GENERATION") => {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, type, config: {} }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to queue job.");
      return type;
    },
    onSuccess: (type) => {
      toast.success(
        type === "SUMMARIZATION"
          ? "Summary & chapters job queued"
          : "RAG embedding index job queued"
      );
      void queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId, "intelligence"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Action failed."),
  });

  const askMutation = useMutation({
    mutationFn: async (q: string) => {
      const res = await fetch(`/api/videos/${videoId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not answer question.");
      return json;
    },
    onSuccess: () => {
      setQuestion("");
      void queryClient.invalidateQueries({ queryKey: ["video-chat", videoId] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Chat failed."),
  });

  const clearChatMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/chat`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to clear chat history.");
    },
    onSuccess: () => {
      toast.info("Chat history cleared");
      void queryClient.invalidateQueries({ queryKey: ["video-chat", videoId] });
    },
  });

  const summary = summaryQuery.data?.summary ?? null;
  const indexedChunks = chatQuery.data?.indexedChunks ?? 0;
  const messages = chatQuery.data?.messages ?? [];
  const activeJobs = (jobsQuery.data?.jobs ?? []).slice(0, 2);

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-semibold text-[#f4f4f5]">
            Video Intelligence & Grounded RAG
          </h3>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Generate summaries & chapters, index transcript vectors in pgvector, and ask citation-backed questions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => triggerJobMutation.mutate("SUMMARIZATION")}
            disabled={triggerJobMutation.isPending}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {summary ? "Regenerate Summary" : "Generate Summary"}
          </Button>
          <Button
            size="sm"
            onClick={() => triggerJobMutation.mutate("EMBEDDING_GENERATION")}
            disabled={triggerJobMutation.isPending}
          >
            <Database className="h-3.5 w-3.5" />
            {indexedChunks > 0 ? `Re-index (${indexedChunks})` : "Index for Chat"}
          </Button>
        </div>
      </div>

      {/* Job Status Strips */}
      {activeJobs.map((job) => (
        <div key={job.id} className="studio-card rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-[10px]">
                {job.type}
              </Badge>
              <StatusBadge status={job.status} />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#a1a1aa]">
              {job.progress}%
            </span>
          </div>
          <Progress
            value={job.progress}
            className="mt-2.5"
            barClassName={
              job.status === "COMPLETED"
                ? "bg-[#10b981]"
                : job.status === "FAILED"
                  ? "bg-[#ef4444]"
                  : "bg-[#3b82f6]"
            }
          />
          {job.errorMessage && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-[#fca5a5]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{job.errorMessage}</span>
            </div>
          )}
        </div>
      ))}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Summary & Chapters */}
        <div className="space-y-4 lg:col-span-6">
          {!summary ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="No summary generated yet"
              description="Requires a transcript. Click Generate Summary to extract takeaways, topics, and clickable chapters."
              className="py-16"
            />
          ) : (
            <div className="studio-card space-y-5 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#f4f4f5]">AI Summary</h4>
                <Badge variant="accent" className="font-mono text-[10px]">
                  {summary.provider} · {summary.model}
                </Badge>
              </div>

              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                  Executive Brief
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#e4e4e7]">
                  {summary.shortSummary}
                </p>
              </div>

              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                  Detailed Summary
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#a1a1aa]">
                  {summary.detailedSummary}
                </p>
              </div>

              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                  Key Takeaways
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-[#d4d4d8]">
                  {summary.keyTakeaways.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#3b82f6]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {summary.topics.map((topic) => (
                  <Badge key={topic} variant="neutral">
                    {topic}
                  </Badge>
                ))}
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                  Chapters
                </p>
                <div className="space-y-1.5">
                  {summary.chapters.map((chapter, idx) => (
                    <button
                      key={`${chapter.title}-${idx}`}
                      type="button"
                      onClick={() => onSeek(chapter.startTime)}
                      className="flex w-full items-start gap-3 rounded-lg border border-white/[0.07] bg-[#0a0a0e] p-3 text-left transition-colors hover:border-[#3b82f6]/40 cursor-pointer"
                    >
                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#3b82f6]/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#93c5fd]">
                        <Play className="h-2.5 w-2.5" />
                        {formatDuration(chapter.startTime)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#f4f4f5]">
                          {chapter.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#71717a]">
                          {chapter.summary}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Grounded RAG Chat */}
        <div className="studio-card flex min-h-[480px] flex-col rounded-2xl lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-[#60a5fa]" />
              <span className="text-sm font-semibold text-[#f4f4f5]">
                Chat with Video
              </span>
              <Badge variant={indexedChunks > 0 ? "success" : "warning"} className="font-mono text-[10px]">
                {indexedChunks > 0 ? `${indexedChunks} chunks` : "Not indexed"}
              </Badge>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => clearChatMutation.mutate()}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717a] hover:bg-white/[0.06] hover:text-[#fca5a5] cursor-pointer"
                aria-label="Clear chat history"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="space-y-4 py-8 text-center">
                <p className="text-xs text-[#71717a]">
                  Answers are strictly grounded in transcript chunks retrieved from Neon pgvector.
                </p>
                <div className="flex flex-col gap-2">
                  {STARTER_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={indexedChunks === 0 || askMutation.isPending}
                      onClick={() => askMutation.mutate(q)}
                      className="rounded-lg border border-white/[0.08] bg-[#0a0a0e] px-3.5 py-2.5 text-left text-xs text-[#d4d4d8] transition-colors hover:border-[#3b82f6]/40 disabled:opacity-45 cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "max-w-[92%] rounded-xl px-4 py-3 text-xs leading-relaxed",
                    msg.role === "USER"
                      ? "ml-auto border border-white/[0.1] bg-[#16161d] text-[#f4f4f5]"
                      : "border border-[#3b82f6]/25 bg-[#3b82f6]/[0.06] text-[#e4e4e7]"
                  )}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.role === "ASSISTANT" && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {!msg.grounded && (
                        <Badge variant="warning" className="text-[10px]">
                          Not covered in transcript
                        </Badge>
                      )}
                      {msg.citations.map((cite) => (
                        <button
                          key={cite.chunkIndex}
                          type="button"
                          onClick={() => onSeek(cite.startTime)}
                          className="rounded border border-[#3b82f6]/35 bg-[#3b82f6]/15 px-2 py-0.5 font-mono text-[10px] text-[#93c5fd] hover:bg-[#3b82f6]/25 cursor-pointer"
                        >
                          ↗ {formatDuration(cite.startTime)}–{formatDuration(cite.endTime)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim().length < 2 || indexedChunks === 0) return;
              askMutation.mutate(question.trim());
            }}
            className="flex items-center gap-2 border-t border-white/[0.07] p-3.5"
          >
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                indexedChunks > 0
                  ? "Ask anything grounded in this video…"
                  : "Index transcript vectors first to enable chat"
              }
              disabled={indexedChunks === 0 || askMutation.isPending}
              className="text-xs"
            />
            <Button
              size="icon"
              type="submit"
              disabled={
                indexedChunks === 0 ||
                question.trim().length < 2 ||
                askMutation.isPending
              }
              aria-label="Send question"
            >
              {askMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
