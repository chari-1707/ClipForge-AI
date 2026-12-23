import type { Prisma } from "@clipforge/db";
import { getJobCreditCost, type JobType } from "@clipforge/shared";
import { AppError } from "@/lib/errors";

/**
 * Atomically checks and decrements workspace credits inside a Prisma transaction.
 * Uses conditional updateMany (`creditBalance >= cost`) so concurrent API calls
 * can never bypass credit limits or create a negative balance.
 */
export async function reserveJobCredits(
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    userId: string;
    videoId: string;
    jobId: string;
    type: JobType;
    idempotencyKey: string;
  }
): Promise<number> {
  const cost = getJobCreditCost(input.type);
  if (cost <= 0) return 0;

  const res = await tx.workspace.updateMany({
    where: {
      id: input.workspaceId,
      creditBalance: { gte: cost },
    },
    data: {
      creditBalance: { decrement: cost },
    },
  });

  if (res.count === 0) {
    throw new AppError(
      `Insufficient credits for ${input.type}. This operation requires ${cost} credits.`,
      402,
      "INSUFFICIENT_CREDITS",
      { requiredCredits: cost }
    );
  }

  await tx.usageRecord.createMany({
    data: [
      {
        workspaceId: input.workspaceId,
        userId: input.userId,
        videoId: input.videoId,
        jobId: input.jobId,
        metric: "AI_GENERATION",
        quantity: 1,
        creditsCharged: cost,
        idempotencyKey: `credit:reserve:${input.idempotencyKey}`,
        metadataJson: { jobType: input.type, phase: "reserve" },
      },
    ],
    skipDuplicates: true,
  });

  return cost;
}

/**
 * Idempotently refunds reserved credits when a job fails to enqueue or is cancelled pre-run.
 */
export async function refundJobCredits(
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    userId: string;
    videoId: string;
    jobId: string;
    type: JobType;
    idempotencyKey: string;
  }
): Promise<void> {
  const cost = getJobCreditCost(input.type);
  if (cost <= 0) return;

  const refundKey = `credit:refund:${input.idempotencyKey}`;
  const alreadyRefunded = await tx.usageRecord.findUnique({
    where: { idempotencyKey: refundKey },
    select: { id: true },
  });
  if (alreadyRefunded) return;

  await tx.workspace.update({
    where: { id: input.workspaceId },
    data: {
      creditBalance: { increment: cost },
    },
  });

  await tx.usageRecord.create({
    data: {
      workspaceId: input.workspaceId,
      userId: input.userId,
      videoId: input.videoId,
      jobId: input.jobId,
      metric: "AI_GENERATION",
      quantity: -1,
      creditsCharged: -cost,
      idempotencyKey: refundKey,
      metadataJson: { jobType: input.type, phase: "refund" },
    },
  });
}
