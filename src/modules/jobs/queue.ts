import { Queue, type ConnectionOptions } from "bullmq";
import {
  JOB_RETRY_CONFIG,
  QueueNames,
  getQueueForJobType,
  type CreateJobPayload,
  type QueueName,
} from "@clipforge/shared";
import { isRedisConfigured } from "@/config/env";
import { serviceUnavailable } from "@/lib/errors";
import { getRedisClient } from "@/lib/redis";

const globalForQueues = globalThis as unknown as {
  clipforgeQueues: Map<QueueName, Queue<CreateJobPayload>> | undefined;
};

function getQueueConnection(): ConnectionOptions {
  return getRedisClient() as unknown as ConnectionOptions;
}

function getQueueRegistry(): Map<QueueName, Queue<CreateJobPayload>> {
  if (!globalForQueues.clipforgeQueues) {
    globalForQueues.clipforgeQueues = new Map();
  }
  return globalForQueues.clipforgeQueues;
}

export function getQueue(name: QueueName): Queue<CreateJobPayload> {
  if (!isRedisConfigured()) {
    throw serviceUnavailable(
      "Redis (REDIS_URL) is not configured. Start Docker Compose Redis or configure Upstash REDIS_URL in .env."
    );
  }

  const registry = getQueueRegistry();
  let queue = registry.get(name);
  if (!queue) {
    queue = new Queue<CreateJobPayload>(name, {
      connection: getQueueConnection(),
      defaultJobOptions: {
        attempts: JOB_RETRY_CONFIG.attempts,
        backoff: {
          type: "exponential",
          delay: JOB_RETRY_CONFIG.backoffDelayMs,
        },
        removeOnComplete: { count: JOB_RETRY_CONFIG.removeOnCompleteCount },
        removeOnFail: { count: JOB_RETRY_CONFIG.removeOnFailCount },
      },
    });
    registry.set(name, queue);
  }
  return queue;
}

export async function enqueueProcessingJob(
  payload: CreateJobPayload
): Promise<{ queueName: QueueName; bullmqJobId: string }> {
  const queueName = getQueueForJobType(payload.type);
  const queue = getQueue(queueName);

  // Use payload.jobId as BullMQ jobId to prevent duplicate enqueues for the same DB job
  const bullJob = await queue.add(payload.type, payload, {
    jobId: payload.jobId,
  });

  return {
    queueName,
    bullmqJobId: String(bullJob.id ?? payload.jobId),
  };
}

export async function removeQueuedBullJob(
  queueName: string,
  bullmqJobId: string | null
): Promise<boolean> {
  if (!bullmqJobId || !isRedisConfigured()) return false;
  const knownQueues = Object.values(QueueNames) as string[];
  if (!knownQueues.includes(queueName)) return false;

  try {
    const queue = getQueue(queueName as QueueName);
    const job = await queue.getJob(bullmqJobId);
    if (!job) return false;
    const state = await job.getState();
    if (state === "waiting" || state === "delayed" || state === "prioritized") {
      await job.remove();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
