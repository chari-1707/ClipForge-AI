import fs from "node:fs";
import OpenAI from "openai";
import type { WorkerEnv } from "../../config/env";

export interface SttSegment {
  startTime: number;
  endTime: number;
  text: string;
  speaker: string | null;
}

export interface SttResult {
  provider: "groq" | "openai";
  model: string;
  language: string | null;
  text: string;
  segments: SttSegment[];
}

interface VerboseSegmentLike {
  start?: number;
  end?: number;
  text?: string;
  speaker?: string;
}

interface TranscriptionResponseLike {
  text?: string;
  language?: string;
  segments?: VerboseSegmentLike[];
}

export async function transcribeAudioFile(options: {
  env: WorkerEnv;
  filePath: string;
  language?: string;
}): Promise<SttResult> {
  const { env, filePath, language } = options;
  const provider = env.AI_STT_PROVIDER;

  if (provider === "groq") {
    if (!env.GROQ_API_KEY) {
      throw new Error(
        "GROQ_API_KEY is not configured. Add a free Groq API key or set AI_STT_PROVIDER=openai."
      );
    }

    const client = new OpenAI({
      apiKey: env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
    });

    const response = (await client.audio.transcriptions.create({
      file: fs.createReadStream(filePath),
      model: env.GROQ_STT_MODEL,
      response_format: "verbose_json",
      timestamp_granularities: ["segment"],
      ...(language ? { language } : {}),
    })) as unknown as TranscriptionResponseLike;

    return {
      provider: "groq",
      model: env.GROQ_STT_MODEL,
      language: response.language ?? language ?? null,
      text: response.text ?? "",
      segments: (response.segments ?? []).map((seg) => ({
        startTime: typeof seg.start === "number" ? seg.start : 0,
        endTime: typeof seg.end === "number" ? seg.end : 0,
        text: seg.text ?? "",
        speaker: seg.speaker ?? null,
      })),
    };
  }

  // OpenAI drop-in provider
  if (!env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY is not configured. Set AI_STT_PROVIDER=groq for free-tier transcription."
    );
  }

  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const model = env.OPENAI_TRANSCRIPTION_MODEL;
  const isDiarize = model.includes("diarize");

  const response = (await client.audio.transcriptions.create({
    file: fs.createReadStream(filePath),
    model,
    response_format: (isDiarize ? "diarized_json" : "verbose_json") as "verbose_json",
    ...(isDiarize
      ? { chunking_strategy: "auto" as const }
      : { timestamp_granularities: ["segment"] as ("segment" | "word")[] }),
    ...(language ? { language } : {}),
  })) as unknown as TranscriptionResponseLike;

  return {
    provider: "openai",
    model,
    language: response.language ?? language ?? null,
    text: response.text ?? "",
    segments: (response.segments ?? []).map((seg) => ({
      startTime: typeof seg.start === "number" ? seg.start : 0,
      endTime: typeof seg.end === "number" ? seg.end : 0,
      text: seg.text ?? "",
      speaker: seg.speaker ?? null,
    })),
  };
}
