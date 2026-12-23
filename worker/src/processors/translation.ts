import { UnrecoverableError } from "bullmq";
import { z } from "zod";
import type { Prisma, PrismaClient } from "@clipforge/db/node";
import {
  SubtitleCuesSchema,
  batchSubtitleCues,
  getLanguageLabel,
  serializeToSrt,
  serializeToVtt,
  type CreateJobPayload,
  type SubtitleCue,
} from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { generateStructuredJson } from "../services/ai/llm";
import { updateJobProgress, updateTaskStatus } from "../services/job-store";

const TranslationBatchOutputSchema = z.object({
  translations: z.array(
    z.object({
      sequence: z.number().int().positive(),
      text: z.string().min(1),
    })
  ),
});

export async function runTranslationProcessor(options: {
  db: PrismaClient;
  env: WorkerEnv;
  payload: CreateJobPayload;
  assertNotCancelled: () => Promise<void>;
}): Promise<void> {
  const { db, env, payload, assertNotCancelled } = options;

  const targetLanguage =
    typeof payload.config?.targetLanguage === "string"
      ? payload.config.targetLanguage.trim().toLowerCase()
      : "";

  if (!targetLanguage) {
    throw new UnrecoverableError("targetLanguage is required for subtitle translation.");
  }

  const sourceLanguage =
    typeof payload.config?.sourceLanguage === "string"
      ? payload.config.sourceLanguage.trim().toLowerCase()
      : null;

  // Prefer existing source subtitle track; fallback to Transcript segments
  let sourceCues: SubtitleCue[] = [];
  let resolvedSourceLang = sourceLanguage ?? "en";

  const sourceSub = await db.subtitle.findFirst({
    where: {
      videoId: payload.videoId,
      format: "VTT",
      ...(sourceLanguage ? { language: sourceLanguage } : { isSource: true }),
    },
  });

  if (sourceSub) {
    const parsed = SubtitleCuesSchema.safeParse(sourceSub.segmentsJson);
    if (parsed.success) {
      sourceCues = parsed.data;
      resolvedSourceLang = sourceSub.language;
    }
  }

  if (sourceCues.length === 0) {
    const transcript = await db.transcript.findUnique({
      where: { videoId: payload.videoId },
      include: { segments: { orderBy: { sequence: "asc" } } },
    });

    if (!transcript || transcript.segments.length === 0) {
      throw new UnrecoverableError(
        "No transcript or source subtitles exist yet. Generate a transcript first."
      );
    }

    resolvedSourceLang = transcript.language;
    sourceCues = transcript.segments.map((seg) => ({
      sequence: seg.sequence,
      startTime: seg.startTime,
      endTime: seg.endTime,
      text: seg.text,
      speaker: seg.speaker,
    }));
  }

  await updateTaskStatus(db, payload.jobId, "batch_translate", {
    status: "PROCESSING",
    progress: 10,
  });

  const targetLabel = getLanguageLabel(targetLanguage);
  const sourceLabel = getLanguageLabel(resolvedSourceLang);
  const batches = batchSubtitleCues(sourceCues, 25);
  const translatedBySeq = new Map<number, string>();
  let usedProvider: string = env.AI_LLM_PROVIDER;
  let usedModel = "";

  for (let i = 0; i < batches.length; i++) {
    await assertNotCancelled();
    const batch = batches[i]!;
    const contextPrev = i > 0 ? batches[i - 1]!.slice(-2) : [];

    const pct = Math.round((i / batches.length) * 100);
    await updateJobProgress(db, payload.jobId, {
      status: "PROCESSING",
      progress: 15 + Math.round(pct * 0.65),
      stageLabel: `Translating batch ${i + 1}/${batches.length} to ${targetLabel}`,
    });

    const { data, provider, model } = await generateStructuredJson({
      env,
      temperature: 0.2,
      schema: TranslationBatchOutputSchema,
      systemPrompt:
        "You are a professional subtitle translator. Translate faithfully and naturally while preserving phrasing context. Return strictly JSON with a `translations` array where each item has the exact input `sequence` integer and translated `text`. Never merge, split, drop, or reorder segments.",
      userPrompt: JSON.stringify({
        sourceLanguage: sourceLabel,
        targetLanguage: targetLabel,
        previousContextLines: contextPrev.map((c) => c.text),
        segmentsToTranslate: batch.map((c) => ({
          sequence: c.sequence,
          text: c.text,
        })),
      }),
    });

    usedProvider = provider;
    usedModel = model;

    for (const item of data.translations) {
      translatedBySeq.set(item.sequence, item.text.trim());
    }
  }

  await updateTaskStatus(db, payload.jobId, "batch_translate", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  // Preserve exact original timestamps and segment ordering
  const translatedCues: SubtitleCue[] = sourceCues.map((cue) => ({
    sequence: cue.sequence,
    startTime: cue.startTime,
    endTime: cue.endTime,
    speaker: cue.speaker,
    text: translatedBySeq.get(cue.sequence) || cue.text,
  }));

  const vttContent = serializeToVtt(translatedCues);
  const srtContent = serializeToSrt(translatedCues);

  await updateTaskStatus(db, payload.jobId, "persist_subtitles", {
    status: "GENERATING_OUTPUTS",
    progress: 40,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 88,
    stageLabel: `Saving ${targetLabel} subtitles`,
  });

  await db.$transaction(async (tx) => {
    const segmentsJson = translatedCues as unknown as Prisma.InputJsonValue;

    await tx.subtitle.upsert({
      where: {
        videoId_language_format: {
          videoId: payload.videoId,
          language: targetLanguage,
          format: "VTT",
        },
      },
      create: {
        videoId: payload.videoId,
        language: targetLanguage,
        label: targetLabel,
        isSource: false,
        format: "VTT",
        content: vttContent,
        segmentsJson,
        provider: usedProvider,
        model: usedModel,
        editedByUser: false,
      },
      update: {
        label: targetLabel,
        content: vttContent,
        segmentsJson,
        provider: usedProvider,
        model: usedModel,
        editedByUser: false,
      },
    });

    await tx.subtitle.upsert({
      where: {
        videoId_language_format: {
          videoId: payload.videoId,
          language: targetLanguage,
          format: "SRT",
        },
      },
      create: {
        videoId: payload.videoId,
        language: targetLanguage,
        label: targetLabel,
        isSource: false,
        format: "SRT",
        content: srtContent,
        segmentsJson,
        provider: usedProvider,
        model: usedModel,
        editedByUser: false,
      },
      update: {
        label: targetLabel,
        content: srtContent,
        segmentsJson,
        provider: usedProvider,
        model: usedModel,
        editedByUser: false,
      },
    });

    const jobRow = await tx.processingJob.findUnique({
      where: { id: payload.jobId },
      select: { requestedById: true },
    });

    if (jobRow) {
      await tx.usageRecord.createMany({
        data: [
          {
            workspaceId: payload.workspaceId,
            userId: jobRow.requestedById,
            videoId: payload.videoId,
            jobId: payload.jobId,
            metric: "AI_GENERATION",
            quantity: batches.length,
            creditsCharged: 0,
            idempotencyKey: `job:${payload.jobId}:translate:${targetLanguage}`,
            metadataJson: {
              task: "subtitle_translation",
              sourceLanguage: resolvedSourceLang,
              targetLanguage,
              provider: usedProvider,
              model: usedModel,
              cueCount: translatedCues.length,
            },
          },
        ],
        skipDuplicates: true,
      });
    }

    await tx.processingJob.update({
      where: { id: payload.jobId },
      data: {
        status: "COMPLETED",
        progress: 100,
        stageLabel: `Translated ${translatedCues.length} cues to ${targetLabel}`,
        completedAt: new Date(),
        resultJson: {
          targetLanguage,
          label: targetLabel,
          cueCount: translatedCues.length,
          provider: usedProvider,
          model: usedModel,
        },
      },
    });
  });

  await updateTaskStatus(db, payload.jobId, "persist_subtitles", {
    status: "COMPLETED",
    progress: 100,
  });
}
