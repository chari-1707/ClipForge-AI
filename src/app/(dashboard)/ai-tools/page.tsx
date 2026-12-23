import { Sparkles } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";

export default function AiToolsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
            Intelligence Suite
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5]">
            AI Tools
          </h1>
        </div>
        <Badge variant="outline" className="font-mono">
          Milestones 5–8
        </Badge>
      </div>

      <EmptyState
        icon={<Sparkles className="h-5 w-5" />}
        title="AI transcription, subtitles, RAG chat & highlights"
        description="Powered by our \$0 provider-agnostic adapter layer (Groq Whisper + LLM, Gemini embeddings into pgvector, with optional OpenAI drop-in)."
        className="py-20"
      />
    </div>
  );
}
