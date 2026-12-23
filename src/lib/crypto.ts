import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export function generateApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const token = randomBytes(24).toString("base64url");
  const rawKey = `cf_live_${token}`;
  const keyPrefix = rawKey.slice(0, 14);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey, "utf8").digest("hex");
}

function normalizeKey(hexKey: string): Buffer {
  const clean = hexKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(clean)) {
    return Buffer.from(clean, "hex");
  }
  return createHash("sha256").update(clean, "utf8").digest();
}

/**
 * Encrypts a string using AES-256-GCM. Format: `ivHex:authTagHex:cipherHex`.
 */
export function encryptSecret(plaintext: string, keyInput: string): string {
  const key = normalizeKey(keyInput);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts a payload produced by `encryptSecret`. Throws if tampered.
 */
export function decryptSecret(payload: string, keyInput: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }
  const [ivHex, tagHex, cipherHex] = parts;
  if (!ivHex || !tagHex || !cipherHex) {
    throw new Error("Incomplete encrypted secret payload.");
  }

  const key = normalizeKey(keyInput);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
