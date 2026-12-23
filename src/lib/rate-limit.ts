import { isRedisConfigured } from "@/config/env";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { getRedisClient } from "@/lib/redis";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetMs: number;
}

/**
 * In-memory sliding-window rate limiter (used in unit tests and fallback when Redis is absent).
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): RateLimitResult {
  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const timestamps = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    buckets.set(key, { timestamps });
    return {
      allowed: false,
      remaining: 0,
      resetMs: Math.max(0, oldest + windowMs - now),
    };
  }

  timestamps.push(now);
  buckets.set(key, { timestamps });

  if (buckets.size > 5000) {
    for (const [bucketKey, bucket] of buckets.entries()) {
      const fresh = bucket.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(bucketKey);
      } else {
        buckets.set(bucketKey, { timestamps: fresh });
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetMs: windowMs,
  };
}

export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number
): void {
  const result = checkRateLimit(key, limit, windowMs);
  if (!result.allowed) {
    const retrySeconds = Math.max(1, Math.ceil(result.resetMs / 1000));
    throw new AppError(
      `Too many requests. Please wait ${retrySeconds}s and try again.`,
      429,
      "RATE_LIMITED",
      { retryAfterSeconds: retrySeconds }
    );
  }
}

/**
 * Distributed Redis-backed rate limiter (safe for Vercel serverless multi-instance traffic).
 * Falls back gracefully to in-memory limiting if REDIS_URL is unconfigured or temporarily unreachable.
 */
export async function enforceDistributedRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<void> {
  if (!isRedisConfigured()) {
    enforceRateLimit(key, limit, windowMs);
    return;
  }

  try {
    const redis = getRedisClient();
    const bucketKey = `clipforge:rl:${key}`;
    const count = await redis.incr(bucketKey);
    if (count === 1) {
      await redis.pexpire(bucketKey, windowMs);
    }

    if (count > limit) {
      const ttl = await redis.pttl(bucketKey);
      const retrySeconds = Math.max(1, Math.ceil((ttl > 0 ? ttl : windowMs) / 1000));
      throw new AppError(
        `Too many requests. Please wait ${retrySeconds}s and try again.`,
        429,
        "RATE_LIMITED",
        { retryAfterSeconds: retrySeconds }
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn("Redis rate limit check failed; falling back to local memory", {
      key,
      error: error instanceof Error ? error.message : String(error),
    });
    enforceRateLimit(key, limit, windowMs);
  }
}

export function __resetRateLimitBucketsForTest(): void {
  buckets.clear();
}
