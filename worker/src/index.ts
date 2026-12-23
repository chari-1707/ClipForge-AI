import "dotenv/config";
import http from "node:http";
import os from "node:os";
import { randomBytes } from "node:crypto";
import Redis from "ioredis";
import { loadWorkerEnv } from "./config/env";
import { detectFfmpegVersion, startHeartbeatLoop } from "./services/heartbeat";
import { disconnectWorkerDb, getWorkerDb } from "./services/job-store";
import { registerWorkers } from "./queues/register";
import { logger } from "./utils/logger";

async function bootstrap() {
  const env = loadWorkerEnv();
  const startedAt = new Date().toISOString();
  const workerId = `${os.hostname()}-${randomBytes(3).toString("hex")}`;
  const ffmpegVersion = await detectFfmpegVersion();

  let redis: Redis | null = null;
  let stopHeartbeat: (() => Promise<void>) | null = null;
  let workers: ReturnType<typeof registerWorkers> = [];

  if (env.REDIS_URL && env.DATABASE_URL) {
    redis = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      tls: env.REDIS_URL.startsWith("rediss://") ? {} : undefined,
      retryStrategy: (times) => Math.min(times * 300, 3_000),
    });

    redis.on("error", (err) => {
      logger.error("Worker Redis error", { error: err.message });
    });

    const db = getWorkerDb(env.DATABASE_URL);
    workers = registerWorkers({
      redis,
      db,
      env,
      tempDir: env.WORKER_TEMP_DIR,
      concurrencyFfmpeg: env.WORKER_CONCURRENCY_FFMPEG,
      concurrencyAi: env.WORKER_CONCURRENCY_AI,
    });

    stopHeartbeat = startHeartbeatLoop({
      redis,
      workerId,
      startedAt,
      concurrencyFfmpeg: env.WORKER_CONCURRENCY_FFMPEG,
      concurrencyAi: env.WORKER_CONCURRENCY_AI,
      ffmpegVersion,
    });
  } else {
    logger.warn("REDIS_URL or DATABASE_URL missing — worker running in health-only mode");
  }

  const server = http.createServer((req, res) => {
    if (req.url === "/health" || req.url === "/ready") {
      const ready = Boolean(env.REDIS_URL && env.DATABASE_URL);
      res.writeHead(ready ? 200 : 200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: ready ? "ok" : "standby",
          service: "clipforge-worker",
          workerId,
          ffmpegVersion,
          activeWorkers: workers.length,
          queuesConfigured: Boolean(env.REDIS_URL),
          databaseConfigured: Boolean(env.DATABASE_URL),
          startedAt,
        })
      );
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  server.listen(env.WORKER_HEALTH_PORT, () => {
    logger.info("ClipForge worker listening", {
      workerId,
      port: env.WORKER_HEALTH_PORT,
      ffmpegVersion,
      queuesActive: workers.length,
    });
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info("Graceful shutdown initiated", { signal });

    server.close();
    if (stopHeartbeat) await stopHeartbeat();
    await Promise.allSettled(workers.map((w) => w.close()));
    if (redis) await redis.quit().catch(() => redis?.disconnect());
    await disconnectWorkerDb();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((error) => {
  logger.error("Worker bootstrap failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
