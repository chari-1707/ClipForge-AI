import OpenAI from "openai";
import type { z } from "zod";
import { l2Normalize } from "@clipforge/shared";
import { getServerEnv } from "@/config/env";
import { serviceUnavailable } from "@/lib/errors";

export function createWebLlmClient(): {
  client: OpenAI;
  provider: "groq" | "gemini" | "openai";
  model: string;
} {
  const env = getServerEnv();

  if (env.AI_LLM_PROVIDER === "groq") {
    if (!env.GROQ_API_KEY) {
      throw serviceUnavailable(
        "GROQ_API_KEY is not configured. Add a free Groq key to enable AI chat."
      );
    }
    return {
      client: new OpenAI({
        apiKey: env.GROQ_API_KEY,
        baseURL: "https://api.groq.com/openai/v1",
      }),
      provider: "groq",
      model: env.GROQ_CHAT_MODEL,
    };
  }

  if (env.AI_LLM_PROVIDER === "gemini") {
    if (!env.GEMINI_API_KEY) {
      throw serviceUnavailable(
        "GEMINI_API_KEY is not configured. Add a free Google AI Studio key to enable AI chat."
      );
    }
    return {
      client: new OpenAI({
        apiKey: env.GEMINI_API_KEY,
        baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      }),
      provider: "gemini",
      model: env.GEMINI_CHAT_MODEL,
    };
  }

  if (!env.OPENAI_API_KEY) {
    throw serviceUnavailable(
      "OPENAI_API_KEY is not configured. Set AI_LLM_PROVIDER=groq or gemini for free tier."
    );
  }
  return {
    client: new OpenAI({ apiKey: env.OPENAI_API_KEY }),
    provider: "openai",
    model: env.OPENAI_CHAT_MODEL,
  };
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  return trimmed;
}

export async function generateWebStructuredJson<T>(options: {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  temperature?: number;
}): Promise<{ data: T; provider: string; model: string }> {
  const { client, provider, model } = createWebLlmClient();

  const response = await client.chat.completions.create({
    model,
    temperature: options.temperature ?? 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: options.systemPrompt },
      { role: "user", content: options.userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error(`LLM (${provider}/${model}) returned an empty response.`);
  }

  const data = options.schema.parse(JSON.parse(extractJsonObject(content)));
  return { data, provider, model };
}

export async function embedWebQuery(query: string): Promise<{
  vector: number[];
  provider: "gemini" | "openai";
  model: string;
}> {
  const env = getServerEnv();

  if (env.AI_EMBEDDING_PROVIDER === "gemini") {
    if (!env.GEMINI_API_KEY) {
      throw serviceUnavailable(
        "GEMINI_API_KEY is not configured. Add a free Google AI Studio key to enable semantic search & RAG."
      );
    }
    const client = new OpenAI({
      apiKey: env.GEMINI_API_KEY,
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    });
    const res = await client.embeddings.create({
      model: env.GEMINI_EMBEDDING_MODEL,
      input: [query],
      dimensions: env.GEMINI_EMBEDDING_DIMENSIONS,
    });
    const embedding = res.data[0]?.embedding;
    if (!embedding) throw new Error("Embedding provider returned empty vector.");
    return {
      vector: l2Normalize(embedding),
      provider: "gemini",
      model: env.GEMINI_EMBEDDING_MODEL,
    };
  }

  if (!env.OPENAI_API_KEY) {
    throw serviceUnavailable(
      "OPENAI_API_KEY is not configured. Set AI_EMBEDDING_PROVIDER=gemini for free-tier embeddings."
    );
  }
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const res = await client.embeddings.create({
    model: env.OPENAI_EMBEDDING_MODEL,
    input: [query],
    dimensions: env.OPENAI_EMBEDDING_DIMENSIONS,
  });
  const embedding = res.data[0]?.embedding;
  if (!embedding) throw new Error("Embedding provider returned empty vector.");
  return {
    vector: l2Normalize(embedding),
    provider: "openai",
    model: env.OPENAI_EMBEDDING_MODEL,
  };
}
