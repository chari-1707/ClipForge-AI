import Redis from "ioredis";
import {
  WORKER_HEARTBEAT_KEY,
  WorkerHeartbeatSchema,
  type WorkerHeartbeat,
} from "@clipforge/shared";
import { isRedisConfigured } from "@/config/env";
import { logger } from "@/lib/logger";

const globalForRedis = globalThis as unknown as {
  clipforgeRedis: Redis | undefined;
};

export function createRedisClient(url: string): Redis {
  const client = new Redis(url, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    lazyConnect: true,
    tls: url.startsWith("rediss://") ? {} : undefined,
    retryStrategy: (times) => Math.min(times * 200, 2_000),
  });

  client.on("error", (error) => {
    logger.warn("Redis connection error", {
      error: error.message,
    });
  });

  return client;
}

export function getRedisClient(): Redis {
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    throw new Error("REDIS_URL is not configured.");
  }

  if (!globalForRedis.clipforgeRedis) {
    globalForRedis.clipforgeRedis = createRedisClient(url);
  }

  return globalForRedis.clipforgeRedis;
}

export async function getWorkerHeartbeat(): Promise<{
  redisConfigured: boolean;
  online: boolean;
  heartbeat: WorkerHeartbeat | null;
}> {
  if (!isRedisConfigured()) {
    return { redisConfigured: false, online: false, heartbeat: null };
  }

  try {
    const client = getRedisClient();
    const raw = await client.get(WORKER_HEARTBEAT_KEY);
    if (!raw) {
      return { redisConfigured: true, online: false, heartbeat: null };
    }
    const parsed = WorkerHeartbeatSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return { redisConfigured: true, online: false, heartbeat: null };
    }
    return { redisConfigured: true, online: true, heartbeat: parsed.data };
  } catch (error) {
    logger.warn("Failed to read worker heartbeat from Redis", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { redisConfigured: true, online: false, heartbeat: null };
  }
}
