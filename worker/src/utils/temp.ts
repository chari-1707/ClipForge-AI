import fs from "node:fs/promises";
import path from "node:path";
import { logger } from "./logger";

export async function withJobTempDir<T>(
  baseDir: string,
  jobId: string,
  fn: (dir: string) => Promise<T>
): Promise<T> {
  const safeId = jobId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const jobDir = path.join(baseDir, safeId);
  await fs.mkdir(jobDir, { recursive: true });

  try {
    return await fn(jobDir);
  } finally {
    try {
      await fs.rm(jobDir, { recursive: true, force: true });
    } catch (error) {
      logger.warn("Failed to clean up job temp directory", {
        jobDir,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
