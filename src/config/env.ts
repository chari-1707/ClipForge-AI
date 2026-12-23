import { z } from "zod";

const emptyToUndefined = (val: unknown) => {
  if (typeof val === "string" && val.trim() === "") return undefined;
  return val;
};

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.url().optional());

export const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z.url().default("http://localhost:3000")
  ),

  // Database
  DATABASE_URL: optionalString,
  DIRECT_URL: optionalString,

  // Clerk
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: optionalString,
  CLERK_SECRET_KEY: optionalString,
  CLERK_WEBHOOK_SECRET: optionalString,

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  CLOUDINARY_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(104_857_600),

  // Redis
  REDIS_URL: optionalString,

  // AI providers ($0 defaults)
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

  // Security & optional integrations
  ENCRYPTION_KEY: optionalString,
  INTERNAL_WORKER_SECRET: optionalString,
  STRIPE_SECRET_KEY: optionalString,
  STRIPE_WEBHOOK_SECRET: optionalString,
  SENTRY_DSN: optionalUrl,
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = ServerEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function isClerkConfigured(): boolean {
  const pub = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  const sec = process.env.CLERK_SECRET_KEY?.trim();
  return Boolean(pub && sec);
}

export function isDatabaseEnvConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL?.trim());
}

export function getServiceReadiness() {
  const env = getServerEnv();
  return {
    database: isDatabaseEnvConfigured(),
    clerk: isClerkConfigured(),
    cloudinary: isCloudinaryConfigured(),
    redis: isRedisConfigured(),
    ai: {
      stt:
        env.AI_STT_PROVIDER === "groq"
          ? Boolean(env.GROQ_API_KEY)
          : Boolean(env.OPENAI_API_KEY),
      sttProvider: env.AI_STT_PROVIDER,
      llm:
        env.AI_LLM_PROVIDER === "groq"
          ? Boolean(env.GROQ_API_KEY)
          : env.AI_LLM_PROVIDER === "gemini"
            ? Boolean(env.GEMINI_API_KEY)
            : Boolean(env.OPENAI_API_KEY),
      llmProvider: env.AI_LLM_PROVIDER,
      embeddings:
        env.AI_EMBEDDING_PROVIDER === "gemini"
          ? Boolean(env.GEMINI_API_KEY)
          : Boolean(env.OPENAI_API_KEY),
      embeddingProvider: env.AI_EMBEDDING_PROVIDER,
    },
  };
}
