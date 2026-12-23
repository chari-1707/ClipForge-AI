import { randomUUID } from "node:crypto";
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "@clipforge/db/node";
import {
  chunkTranscriptSegments,
  formatVectorLiteral,
  type CreateJobPayload,
} from "@clipforge/shared";
import type { WorkerEnv } from "../config/env";
import { embedTexts } from "../services/ai/embeddings";
import { updateJobProgress, updateTaskStatus } from "../services/job-store";

const EMBED_BATCH_SIZE = 20;

export async function runEmbeddingGenerationProcessor(options: {
  db: PrismaClient;
  env: WorkerEnv;
  payload: CreateJobPayload;
  assertNotCancelled: () => Promise<void>;
}): Promise<void> {
  const { db, env, payload, assertNotCancelled } = options;

  const transcript = await db.transcript.findUnique({
    where: { videoId: payload.videoId },
    include: { segments: { orderBy: { sequence: "asc" } } },
  });

  if (!transcript || transcript.segments.length === 0) {
    throw new UnrecoverableError(
      "No transcript found. Generate a transcript before creating embeddings."
    );
  }

  // Task 1: Chunk transcript into timestamped semantic windows
  await updateTaskStatus(db, payload.jobId, "chunk_transcript", {
    status: "PROCESSING",
    progress: 30,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "PROCESSING",
    progress: 15,
    stageLabel: "Chunking transcript into semantic windows",
  });

  const chunks = chunkTranscriptSegments(transcript.segments, 45, 1600, 1);
  if (chunks.length === 0) {
    throw new UnrecoverableError("Transcript contains no text content to embed.");
  }

  await updateTaskStatus(db, payload.jobId, "chunk_transcript", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  // Task 2: Embed chunks in batches (Gemini 1536 L2-normalized or OpenAI)
  await updateTaskStatus(db, payload.jobId, "embed_chunks", {
    status: "PROCESSING",
    progress: 10,
  });

  const vectors: number[][] = [];
  let usedProvider: string = env.AI_EMBEDDING_PROVIDER;
  let usedModel = "";

  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    await assertNotCancelled();
    const slice = chunks.slice(i, i + EMBED_BATCH_SIZE);
    const pct = Math.round((i / chunks.length) * 100);

    await updateJobProgress(db, payload.jobId, {
      status: "PROCESSING",
      progress: 25 + Math.round(pct * 0.5),
      stageLabel: `Embedding chunks ${i + 1}–${Math.min(i + slice.length, chunks.length)}/${chunks.length} (${env.AI_EMBEDDING_PROVIDER})`,
    });

    const result = await embedTexts(
      env,
      slice.map((c) => c.content)
    );
    usedProvider = result.provider;
    usedModel = result.model;
    vectors.push(...result.vectors);
  }

  if (vectors.length !== chunks.length) {
    throw new Error("Embedding count mismatch against transcript chunks.");
  }

  await updateTaskStatus(db, payload.jobId, "embed_chunks", {
    status: "COMPLETED",
    progress: 100,
  });
  await assertNotCancelled();

  // Task 3: Replace video vectors atomically inside PostgreSQL (pgvector)
  await updateTaskStatus(db, payload.jobId, "persist_vectors", {
    status: "GENERATING_OUTPUTS",
    progress: 40,
  });
  await updateJobProgress(db, payload.jobId, {
    status: "GENERATING_OUTPUTS",
    progress: 85,
    stageLabel: "Storing vectors in Neon pgvector",
  });

  await db.$transaction(async (tx) => {
    await tx.transcriptChunk.deleteMany({
      where: { videoId: payload.videoId },
    });

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]!;
      const vectorLiteral = formatVectorLiteral(vectors[i]!);
      const id = `chk_${randomUUID().replace(/-/g, "").slice(0, 20)}`;

      await tx.$executeRaw`
        INSERT INTO "TranscriptChunk" (
          "id", "videoId", "workspaceId", "chunkIndex", "startTime", "endTime",
          "content", "tokenCount", "embeddingModel", "embedding", "createdAt"
        )
        VALUES (
          ${id},
          ${payload.videoId},
          ${payload.workspaceId},
          ${chunk.chunkIndex},
          ${chunk.startTime},
          ${chunk.endTime},
          ${chunk.content},
          ${chunk.tokenCount},
          ${`${usedProvider}:${usedModel}`},
          ${vectorLiteral}::vector,
          NOW()
        )
      `;
    }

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
            quantity: chunks.length,
            creditsCharged: 0,
            idempotencyKey: `job:${payload.jobId}:embeddings`,
            metadataJson: {
              task: "embeddings",
              provider: usedProvider,
              model: usedModel,
              chunkCount: chunks.length,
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
        stageLabel: `Indexed ${chunks.length} semantic chunks`,
        completedAt: new Date(),
        resultJson: {
          chunkCount: chunks.length,
          provider: usedProvider,
          model: usedModel,
        },
      },
    });
  });

  await updateTaskStatus(db, payload.jobId, "persist_vectors", {
    status: "COMPLETED",
    progress: 100,
  });
}
