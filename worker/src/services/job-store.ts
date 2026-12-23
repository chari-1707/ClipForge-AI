import {
  createNodePrismaClient,
  type JobStatus,
  type PrismaClient,
} from "@clipforge/db/node";

let prisma: PrismaClient | null = null;

export function getWorkerDb(databaseUrl: string): PrismaClient {
  if (!prisma) {
    prisma = createNodePrismaClient(databaseUrl);
  }
  return prisma;
}

export async function disconnectWorkerDb(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}

export async function isJobCancelled(db: PrismaClient, jobId: string): Promise<boolean> {
  const job = await db.processingJob.findUnique({
    where: { id: jobId },
    select: { cancelRequested: true, status: true },
  });
  if (!job) return true;
  return job.cancelRequested || job.status === "CANCELLED";
}

export async function updateJobProgress(
  db: PrismaClient,
  jobId: string,
  input: {
    status?: JobStatus;
    progress?: number;
    stageLabel?: string;
    startedAt?: Date;
    completedAt?: Date;
    errorMessage?: string | null;
    errorCode?: string | null;
    incrementAttempt?: boolean;
  }
): Promise<void> {
  await db.processingJob.update({
    where: { id: jobId },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.progress !== undefined
        ? { progress: Math.max(0, Math.min(100, Math.round(input.progress))) }
        : {}),
      ...(input.stageLabel !== undefined ? { stageLabel: input.stageLabel } : {}),
      ...(input.startedAt !== undefined ? { startedAt: input.startedAt } : {}),
      ...(input.completedAt !== undefined ? { completedAt: input.completedAt } : {}),
      ...(input.errorMessage !== undefined ? { errorMessage: input.errorMessage } : {}),
      ...(input.errorCode !== undefined ? { errorCode: input.errorCode } : {}),
      ...(input.incrementAttempt ? { attempts: { increment: 1 } } : {}),
    },
  });
}

export async function updateTaskStatus(
  db: PrismaClient,
  jobId: string,
  taskName: string,
  input: {
    status: JobStatus;
    progress?: number;
    errorMessage?: string | null;
  }
): Promise<void> {
  const now = new Date();
  await db.processingTask.updateMany({
    where: { jobId, name: taskName },
    data: {
      status: input.status,
      ...(input.progress !== undefined
        ? { progress: Math.max(0, Math.min(100, Math.round(input.progress))) }
        : {}),
      ...(input.errorMessage !== undefined ? { errorMessage: input.errorMessage } : {}),
      ...(input.status === "PROCESSING" || input.status === "DOWNLOADING"
        ? { startedAt: now }
        : {}),
      ...(input.status === "COMPLETED" || input.status === "FAILED" || input.status === "CANCELLED"
        ? { completedAt: now }
        : {}),
    },
  });
}
