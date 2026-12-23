import "dotenv/config";
import { z } from "zod";

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());

export const WorkerEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: optionalString,
  REDIS_URL: optionalString,
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  WORKER_CONCURRENCY_FFMPEG: z.coerce.number().int().min(1).max(8).default(1),
  WORKER_CONCURRENCY_AI: z.coerce.number().int().min(1).max(16).default(3),
  WORKER_TEMP_DIR: z.string().default("/tmp/clipforge"),
  WORKER_HEALTH_PORT: z.coerce.number().int().min(1024).max(65535).default(8080),
  AI_STT_PROVIDER: z.enum(["groq", "openai"]).default("groq"),
  AI_LLM_PROVIDER: z.enum(["groq", "gemini", "openai"]).default("groq"),
  AI_EMBEDDING_PROVIDER: z.enum(["gemini", "openai"]).default("gemini"),
  GROQ_API_KEY: optionalString,
  GROQ_STT_MODEL: z.string().default("whisper-large-v3-turbo"),
  GROQ_CHAT_MODEL: z.string().default("llama-3.3-70b-versatile"),
  GEMINI_API_KEY: optionalString,
  GEMINI_CHAT_MODEL: z.string().default("gemini-2.5-flash"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GEMINI_EMBEDDING_DIMENSIONS: z.coerce.number().int().default(1536),
  OPENAI_API_KEY: optionalString,
  OPENAI_TRANSCRIPTION_MODEL: z.string().default("gpt-4o-transcribe-diarize"),
  OPENAI_CHAT_MODEL: z.string().default("gpt-4o-mini"),
  OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  OPENAI_EMBEDDING_DIMENSIONS: z.coerce.number().int().default(1536),
});

export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

export function loadWorkerEnv(): WorkerEnv {
  return WorkerEnvSchema.parse(process.env);
}
