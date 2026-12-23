import { describe, expect, it } from "vitest";
import { hasRequiredRole } from "@/modules/auth/session";
import { ServerEnvSchema } from "@/config/env";

describe("authorization & env validation", () => {
  it("enforces workspace RBAC hierarchy", () => {
    expect(hasRequiredRole("OWNER", "OWNER")).toBe(true);
    expect(hasRequiredRole("OWNER", "ADMIN")).toBe(true);
    expect(hasRequiredRole("ADMIN", "MEMBER")).toBe(true);
    expect(hasRequiredRole("ADMIN", "OWNER")).toBe(false);
    expect(hasRequiredRole("MEMBER", "ADMIN")).toBe(false);
  });

  it("accepts blank optional env vars and applies $0 provider defaults", () => {
    const parsed = ServerEnvSchema.parse({
      DATABASE_URL: "",
      REDIS_URL: "",
      AI_STT_PROVIDER: undefined,
    });
    expect(parsed.DATABASE_URL).toBeUndefined();
    expect(parsed.AI_STT_PROVIDER).toBe("groq");
    expect(parsed.AI_LLM_PROVIDER).toBe("groq");
    expect(parsed.AI_EMBEDDING_PROVIDER).toBe("gemini");
    expect(parsed.CLOUDINARY_MAX_UPLOAD_BYTES).toBe(104_857_600);
  });
});
