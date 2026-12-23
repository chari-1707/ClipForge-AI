import OpenAI from "openai";
import type { z } from "zod";
import type { WorkerEnv } from "../../config/env";

export interface LlmClientResult {
  client: OpenAI;
  provider: "groq" | "gemini" | "openai";
  model: string;
}

export function createWorkerLlmClient(env: WorkerEnv): LlmClientResult {
  const provider = env.AI_LLM_PROVIDER;

  if (provider === "groq") {
    if (!env.GROQ_API_KEY) {
      throw new Error(
        "GROQ_API_KEY is not configured. Add a free Groq API key or switch AI_LLM_PROVIDER."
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

  if (provider === "gemini") {
    if (!env.GEMINI_API_KEY) {
      throw new Error(
        "GEMINI_API_KEY is not configured. Add a free Google AI Studio key or switch AI_LLM_PROVIDER."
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
    throw new Error(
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

export async function generateStructuredJson<T>(options: {
  env: WorkerEnv;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  temperature?: number;
}): Promise<{ data: T; provider: string; model: string }> {
  const { client, provider, model } = createWorkerLlmClient(options.env);

  const response = await client.chat.completions.create({
    model,
    temperature: options.temperature ?? 0.2,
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

  const parsedJson = JSON.parse(extractJsonObject(content));
  const validated = options.schema.parse(parsedJson);

  return { data: validated, provider, model };
}
