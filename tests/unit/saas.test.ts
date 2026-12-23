import { describe, expect, it } from "vitest";
import {
  AddWorkspaceMemberSchema,
  CreateApiKeySchema,
  JOB_CREDIT_COSTS,
  getJobCreditCost,
} from "@clipforge/shared";
import {
  decryptSecret,
  encryptSecret,
  generateApiKey,
  hashApiKey,
} from "@/lib/crypto";

describe("credit metering & SaaS schemas", () => {
  it("defines non-negative credit costs for every job type", () => {
    expect(getJobCreditCost("METADATA_EXTRACTION")).toBe(0);
    expect(getJobCreditCost("COMPRESSION")).toBe(5);
    expect(getJobCreditCost("TRANSCRIPTION")).toBe(8);
    expect(Object.values(JOB_CREDIT_COSTS).every((c) => c >= 0)).toBe(true);
  });

  it("validates workspace member & API key schemas", () => {
    expect(
      AddWorkspaceMemberSchema.parse({ email: "dev@clipforge.ai", role: "ADMIN" }).role
    ).toBe("ADMIN");
    expect(() =>
      AddWorkspaceMemberSchema.parse({ email: "not-an-email" })
    ).toThrow();
    expect(CreateApiKeySchema.parse({ name: "CI Bot" }).name).toBe("CI Bot");
    expect(() => CreateApiKeySchema.parse({ name: "x" })).toThrow();
  });
});

describe("API key hashing & AES-256-GCM encryption", () => {
  it("generates prefixed API keys with deterministic SHA-256 hashes", () => {
    const key = generateApiKey();
    expect(key.rawKey.startsWith("cf_live_")).toBe(true);
    expect(key.keyPrefix.length).toBe(14);
    expect(hashApiKey(key.rawKey)).toBe(key.keyHash);
    expect(hashApiKey("other")).not.toBe(key.keyHash);
  });

  it("encrypts and decrypts secrets and detects tampering", () => {
    const masterKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const encrypted = encryptSecret("cf_live_super_secret_token", masterKey);
    expect(encrypted).not.toContain("super_secret");
    expect(decryptSecret(encrypted, masterKey)).toBe("cf_live_super_secret_token");

    const tampered = `${encrypted.slice(0, -1)}${encrypted.endsWith("0") ? "1" : "0"}`;
    expect(() => decryptSecret(tampered, masterKey)).toThrow();
  });
});
