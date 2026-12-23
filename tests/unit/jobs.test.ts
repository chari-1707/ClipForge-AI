import { describe, expect, it } from "vitest";
import {
  CreateJobRequestSchema,
  JOB_RETRY_CONFIG,
  WorkerHeartbeatSchema,
  buildJobIdempotencyKey,
  getDefaultTasksForJobType,
  getQueueForJobType,
} from "@clipforge/shared";

describe("job contracts & BullMQ blueprints", () => {
  it("validates CreateJobRequestSchema and rejects bad idempotency keys", () => {
    const parsed = CreateJobRequestSchema.parse({
      videoId: "vid_123",
      type: "COMPRESSION",
      idempotencyKey: "ws_1:vid_123:COMPRESSION:balanced",
      config: { preset: "BALANCED" },
    });
    expect(parsed.type).toBe("COMPRESSION");

    expect(() =>
      CreateJobRequestSchema.parse({
        videoId: "vid_123",
        type: "COMPRESSION",
        idempotencyKey: "bad key with spaces;drop table",
      })
    ).toThrow();
  });

  it("builds deterministic sanitized idempotency keys", () => {
    const k1 = buildJobIdempotencyKey("ws1", "vid1", "COMPRESSION", "preset-fast");
    const k2 = buildJobIdempotencyKey("ws1", "vid1", "COMPRESSION", "preset-fast");
    expect(k1).toBe(k2);
    expect(k1).toBe("ws1:vid1:COMPRESSION:preset-fast");
  });

  it("returns ordered task blueprints for every job type", () => {
    const tasks = getDefaultTasksForJobType("COMPRESSION");
    expect(tasks.length).toBeGreaterThanOrEqual(3);
    expect(tasks[0]?.sequence).toBe(1);
    expect(tasks[1]?.sequence).toBe(2);
    expect(getDefaultTasksForJobType("TRANSCRIPTION")[0]?.name).toBe("prepare_audio");
  });

  it("configures exponential retries and resource-isolated queues", () => {
    expect(JOB_RETRY_CONFIG.attempts).toBe(3);
    expect(JOB_RETRY_CONFIG.backoffDelayMs).toBeGreaterThanOrEqual(1000);
    expect(getQueueForJobType("METADATA_EXTRACTION")).toBe("media-probe");
    expect(getQueueForJobType("SUBTITLE_BURN_IN")).toBe("video-ffmpeg");
    expect(getQueueForJobType("EMBEDDING_GENERATION")).toBe("ai-pipeline");
  });

  it("validates WorkerHeartbeatSchema payloads", () => {
    const hb = WorkerHeartbeatSchema.parse({
      workerId: "host-abc123",
      hostname: "clipforge-worker",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      queues: ["media-probe", "video-ffmpeg"],
      concurrencyFfmpeg: 1,
      concurrencyAi: 3,
      ffmpegVersion: "n9.1",
    });
    expect(hb.ffmpegVersion).toBe("n9.1");
  });
});
