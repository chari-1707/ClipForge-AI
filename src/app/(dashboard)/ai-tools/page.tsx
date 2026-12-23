import { isClerkConfigured, isDatabaseEnvConfigured, getServiceReadiness } from "@/config/env";
import { SetupBanner } from "@/components/shared/setup-banner";
import { SemanticSearchClient } from "@/components/ai/semantic-search-client";

export const dynamic = "force-dynamic";

export default function AiToolsPage() {
  const readiness = getServiceReadiness();
  const missing: string[] = [];
  if (!isClerkConfigured()) missing.push("Clerk keys");
  if (!isDatabaseEnvConfigured()) missing.push("DATABASE_URL");
  if (!readiness.ai.embeddings) {
    missing.push(
      readiness.ai.embeddingProvider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
          Intelligence Suite
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
          Semantic Video Search
        </h1>
        <p className="mt-1.5 text-sm text-[#a1a1aa]">
          Query every indexed video in your workspace using pgvector cosine similarity ({readiness.ai.embeddingProvider} embeddings at 1536 dims).
        </p>
      </div>

      <SetupBanner missing={missing} />

      <SemanticSearchClient enabled={missing.length === 0} />
    </div>
  );
}
