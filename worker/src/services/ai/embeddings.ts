import OpenAI from "openai";
import { l2Normalize } from "@clipforge/shared";
import type { WorkerEnv } from "../../config/env";

export interface EmbeddingBatchResult {
  vectors: number[][];
  provider: "gemini" | "openai";
  model: string;
}

/**
 * Generates L2-normalized 1536-dim embeddings using either:
 * - Google Gemini Free Tier (`gemini-embedding-001` via OpenAI-compat endpoint) — default $0
 * - OpenAI (`text-embedding-3-small`) — optional drop-in
 */
export async function embedTexts(
  env: WorkerEnv,
  texts: string[]
): Promise<EmbeddingBatchResult> {
  if (texts.length === 0) {
    return {
      vectors: [],
      provider: env.AI_EMBEDDING_PROVIDER,
      model:
        env.AI_EMBEDDING_PROVIDER === "gemini"
          ? env.GEMINI_EMBEDDING_MODEL
          : env.OPENAI_EMBEDDING_MODEL,
    };
  }

  if (env.AI_EMBEDDING_PROVIDER === "gemini") {
    if (!env.GEMINI_API_KEY) {
      throw new Error(
        "GEMINI_API_KEY is not configured. Add a free Google AI Studio key or set AI_EMBEDDING_PROVIDER=openai."
      );
    }

    const client = new OpenAI({
      apiKey: env.GEMINI_API_KEY,
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    });

    const response = await client.embeddings.create({
      model: env.GEMINI_EMBEDDING_MODEL,
      input: texts,
      dimensions: env.GEMINI_EMBEDDING_DIMENSIONS,
    });

    const vectors = response.data
      .sort((a, b) => a.index - b.index)
      .map((item) => l2Normalize(item.embedding));

    return {
      vectors,
      provider: "gemini",
      model: env.GEMINI_EMBEDDING_MODEL,
    };
  }

  if (!env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY is not configured. Set AI_EMBEDDING_PROVIDER=gemini for free-tier embeddings."
    );
  }

  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const response = await client.embeddings.create({
    model: env.OPENAI_EMBEDDING_MODEL,
    input: texts,
    dimensions: env.OPENAI_EMBEDDING_DIMENSIONS,
  });

  const vectors = response.data
    .sort((a, b) => a.index - b.index)
    .map((item) => l2Normalize(item.embedding));

  return {
    vectors,
    provider: "openai",
    model: env.OPENAI_EMBEDDING_MODEL,
  };
}
