import os from "node:os";
import { spawn } from "node:child_process";
import type Redis from "ioredis";
import {
  QueueNames,
  WORKER_HEARTBEAT_KEY,
  WORKER_HEARTBEAT_TTL_SECONDS,
  type WorkerHeartbeat,
} from "@clipforge/shared";
import { logger } from "../utils/logger";

export function detectFfmpegVersion(): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-version"], { stdio: ["ignore", "pipe", "ignore"] });
    let stdout = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(null);
    }, 3_000);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        resolve(null);
        return;
      }
      const firstLine = stdout.split("\n")[0]?.trim() ?? "";
      const match = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
      resolve(match?.[1] ?? (firstLine || null));
    });
  });
}

export function startHeartbeatLoop(options: {
  redis: Redis;
  workerId: string;
  startedAt: string;
  concurrencyFfmpeg: number;
  concurrencyAi: number;
  ffmpegVersion: string | null;
}) {
  const publish = async () => {
    const payload: WorkerHeartbeat = {
      workerId: options.workerId,
      hostname: os.hostname(),
      startedAt: options.startedAt,
      updatedAt: new Date().toISOString(),
      queues: Object.values(QueueNames),
      concurrencyFfmpeg: options.concurrencyFfmpeg,
      concurrencyAi: options.concurrencyAi,
      ffmpegVersion: options.ffmpegVersion,
    };

    try {
      await options.redis.set(
        WORKER_HEARTBEAT_KEY,
        JSON.stringify(payload),
        "EX",
        WORKER_HEARTBEAT_TTL_SECONDS
      );
    } catch (error) {
      logger.warn("Failed to publish worker heartbeat", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  void publish();
  const interval = setInterval(() => void publish(), 15_000);

  return async () => {
    clearInterval(interval);
    try {
      await options.redis.del(WORKER_HEARTBEAT_KEY);
    } catch {
      // ignore during shutdown
    }
  };
}
