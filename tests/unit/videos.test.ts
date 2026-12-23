import { beforeEach, describe, expect, it } from "vitest";
import {
  CreateVideoSchema,
  UploadSignRequestSchema,
  hasAllowedVideoExtension,
  isPublicIdScopedToWorkspace,
  sanitizeTitleFromFilename,
} from "@clipforge/shared";
import {
  __resetRateLimitBucketsForTest,
  checkRateLimit,
} from "@/lib/rate-limit";

describe("video upload validation & security helpers", () => {
  it("accepts supported video extensions and rejects others", () => {
    expect(hasAllowedVideoExtension("demo.mp4")).toBe(true);
    expect(hasAllowedVideoExtension("clip.MOV")).toBe(true);
    expect(hasAllowedVideoExtension("screen.webm")).toBe(true);
    expect(hasAllowedVideoExtension("malware.exe")).toBe(false);
    expect(hasAllowedVideoExtension("notes.txt")).toBe(false);
  });

  it("sanitizes filenames into clean video titles", () => {
    expect(sanitizeTitleFromFilename("my_product-demo_v2.mp4")).toBe(
      "my product demo v2"
    );
    expect(sanitizeTitleFromFilename("a.mp4")).toBe("Untitled Video");
  });

  it("validates UploadSignRequestSchema and blocks traversal/invalid MIME", () => {
    const valid = UploadSignRequestSchema.parse({
      filename: "walkthrough.mp4",
      mimeType: "video/mp4",
      fileSizeBytes: 12_345_678,
    });
    expect(valid.filename).toBe("walkthrough.mp4");

    expect(() =>
      UploadSignRequestSchema.parse({
        filename: "../secret.mp4",
        mimeType: "video/mp4",
        fileSizeBytes: 1000,
      })
    ).toThrow();

    expect(() =>
      UploadSignRequestSchema.parse({
        filename: "clip.avi",
        mimeType: "video/mp4",
        fileSizeBytes: 1000,
      })
    ).toThrow();

    expect(() =>
      UploadSignRequestSchema.parse({
        filename: "clip.mp4",
        mimeType: "application/octet-stream",
        fileSizeBytes: 1000,
      })
    ).toThrow();

    expect(() =>
      UploadSignRequestSchema.parse({
        filename: "clip.mp4",
        mimeType: "video/mp4",
        fileSizeBytes: 0,
      })
    ).toThrow();
  });

  it("enforces workspace scoping on Cloudinary public IDs", () => {
    expect(isPublicIdScopedToWorkspace("clipforge/ws_123/abc", "ws_123")).toBe(true);
    expect(isPublicIdScopedToWorkspace("clipforge/ws_999/abc", "ws_123")).toBe(false);
    expect(isPublicIdScopedToWorkspace("clipforge/ws_123/../ws_999/abc", "ws_123")).toBe(false);
    expect(isPublicIdScopedToWorkspace("clipforge/ws_123/", "ws_123")).toBe(false);
  });

  it("validates CreateVideoSchema strictly", () => {
    const parsed = CreateVideoSchema.parse({
      title: "Launch Keynote",
      originalFilename: "keynote.mp4",
      mimeType: "video/mp4",
      cloudinaryPublicId: "clipforge/ws_abc/1735-abcdef",
    });
    expect(parsed.title).toBe("Launch Keynote");

    expect(() =>
      CreateVideoSchema.parse({
        title: "Launch",
        originalFilename: "keynote.mp4",
        mimeType: "video/mp4",
        cloudinaryPublicId: "clipforge/ws_abc/bad id;rm -rf /",
      })
    ).toThrow();
  });
});

describe("sliding-window rate limiter", () => {
  beforeEach(() => {
    __resetRateLimitBucketsForTest();
  });

  it("allows up to limit and blocks excess requests inside window", () => {
    const base = 1_000_000;
    expect(checkRateLimit("user:1", 2, 10_000, base).allowed).toBe(true);
    expect(checkRateLimit("user:1", 2, 10_000, base + 100).allowed).toBe(true);
    const blocked = checkRateLimit("user:1", 2, 10_000, base + 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(checkRateLimit("user:1", 2, 10_000, base + 11_000).allowed).toBe(true);
  });
});
