import { AppError } from "@/lib/errors";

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
 * Sliding-window rate limiter.
 * Uses process memory for Milestone 2; swap backing store to Redis in Milestone 3
 * for distributed multi-instance enforcement on serverless deployments.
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

  // Opportunistic cleanup so the map never grows unbounded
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

export function __resetRateLimitBucketsForTest(): void {
  buckets.clear();
}
