import "dotenv/config";
import http from "node:http";
import { z } from "zod";

const WorkerEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  WORKER_HEALTH_PORT: z.coerce.number().int().min(1024).max(65535).default(8080),
  WORKER_CONCURRENCY_FFMPEG: z.coerce.number().int().min(1).max(8).default(1),
  WORKER_CONCURRENCY_AI: z.coerce.number().int().min(1).max(16).default(3),
  WORKER_TEMP_DIR: z.string().default("/tmp/clipforge"),
  REDIS_URL: z.string().optional(),
  DATABASE_URL: z.string().optional(),
});

const env = WorkerEnvSchema.parse(process.env);
const startedAt = new Date().toISOString();

const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/ready") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "ok",
        service: "clipforge-worker",
        milestone: 1,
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
  console.log(
    JSON.stringify({
      level: "info",
      service: "clipforge-worker",
      message: "Worker stub listening (BullMQ processors arrive in Milestone 3)",
      port: env.WORKER_HEALTH_PORT,
      concurrencyFfmpeg: env.WORKER_CONCURRENCY_FFMPEG,
      concurrencyAi: env.WORKER_CONCURRENCY_AI,
    })
  );
});

const shutdown = (signal: string) => {
  console.log(JSON.stringify({ level: "info", message: `Shutting down on ${signal}` }));
  server.close(() => process.exit(0));
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
