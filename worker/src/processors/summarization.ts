import { UnrecoverableError } from "bullmq";
import type { Prisma, PrismaClient } from "@clipforge/db/node";
import {
  VideoSummaryOutputSchema,
  formatDuration,
  type CreateJobPayload,
} from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { generateStructuredJson } from "../services/ai/llm";
import { updateJobProgress, updateTaskStatus } from "../services/job-store";

export async function runSummarizationProcessor(options: {
  db: PrismaClient;
  env: WorkerEnv;
  payload: CreateJobPayload;
  assertNotCancelled: () => Promise<void>;
}): Promise<void> {
  const { db, env, payload, assertNotCancelled } = options;

  const transcript = await db.transcript.findUnique({
    where: { videoId: payload.videoId },
    include: {
      segments: { orderBy: { sequence: "asc" } },
      video: { select: { title: true, durationSeconds: true } },
    },
  });

  if (!transcript || transcript.segments.length === 0) {
    throw new UnrecoverableError(
      "No transcript found. Generate a transcript before summarizing."
    );
  }

  await updateTaskStatus(db, payload.jobId, "analyze_transcript", {
    status: "PROCESSING",
    progress: 20,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 30,
    stageLabel: `Analyzing transcript via ${env.AI_LLM_PROVIDER}`,
  });

  await assertNotCancelled();

  // Build timestamp-annotated transcript capped safely for LLM context
  const annotated = transcript.segments
    .map((s) => `[${formatDuration(s.startTime)} | ${s.startTime.toFixed(1)}s] ${s.text}`)
    .join("\n")
    .slice(0, 48_000);

  const maxTime = transcript.video.durationSeconds || transcript.durationSeconds;

  const { data, provider, model } = await generateStructuredJson({
    env,
    temperature: 0.2,
    schema: VideoSummaryOutputSchema,
    systemPrompt:
      "You are an expert technical video analyst. Analyze ONLY the supplied timestamped transcript and return strict JSON with keys: `shortSummary` (2-3 crisp sentences), `detailedSummary` (well-structured paragraph summary), `keyTakeaways` (string array), `topics` (short topic tags array), `chapters` (array of { title, startTime (number in seconds from the transcript), summary }), and `discussionPoints` (string array). Never invent timestamps beyond the transcript duration.",
    userPrompt: JSON.stringify({
      videoTitle: transcript.video.title,
      durationSeconds: Math.round(maxTime),
      transcriptWithTimestamps: annotated,
    }),
  });

  // Clamp chapter timestamps defensively to valid video bounds
  const safeChapters = data.chapters
    .map((ch) => ({
      ...ch,
      startTime: Math.max(0, Math.min(maxTime || ch.startTime, ch.startTime)),
    }))
    .sort((a, b) => a.startTime - b.startTime);

  await updateTaskStatus(db, payload.jobId, "analyze_transcript", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  await updateTaskStatus(db, payload.jobId, "persist_summary", {
    status: "GENERATING_OUTPUTS",
    progress: 50,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 85,
    stageLabel: "Saving summary and chapters",
  });

  await db.$transaction(async (tx) => {
    await tx.videoSummary.upsert({
      where: { videoId: payload.videoId },
      create: {
        videoId: payload.videoId,
        shortSummary: data.shortSummary,
        detailedSummary: data.detailedSummary,
        keyTakeaways: data.keyTakeaways as Prisma.InputJsonValue,
        topics: data.topics as Prisma.InputJsonValue,
        chapters: safeChapters as Prisma.InputJsonValue,
        discussionPoints: data.discussionPoints as Prisma.InputJsonValue,
        provider,
        model,
      },
      update: {
        shortSummary: data.shortSummary,
        detailedSummary: data.detailedSummary,
        keyTakeaways: data.keyTakeaways as Prisma.InputJsonValue,
        topics: data.topics as Prisma.InputJsonValue,
        chapters: safeChapters as Prisma.InputJsonValue,
        discussionPoints: data.discussionPoints as Prisma.InputJsonValue,
        provider,
        model,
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
            quantity: 1,
            creditsCharged: 0,
            idempotencyKey: `job:${payload.jobId}:summary`,
            metadataJson: { task: "summarization", provider, model },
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
        stageLabel: `Generated summary & ${safeChapters.length} chapters`,
        completedAt: new Date(),
        resultJson: {
          chapterCount: safeChapters.length,
          provider,
          model,
        },
      },
    });
  });

  await updateTaskStatus(db, payload.jobId, "persist_summary", {
    status: "COMPLETED",
    progress: 100,
  });
}
