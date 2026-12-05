// AES-256-GCM encryption for sensitive fields and evidence.
// Output format: base64( iv[12] | authTag[16] | ciphertext )
import crypto from "node:crypto";

let cachedKey;
function key() {
  if (!cachedKey) {
    const raw = Buffer.from(process.env.ENCRYPTION_KEY || "", "base64");
    if (raw.length !== 32)
      throw new Error(
        "ENCRYPTION_KEY must be 32 bytes, base64-encoded (npm run gen:key)",
      );
    cachedKey = raw;
  }
  return cachedKey;
}

export function encryptBuffer(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]);
}

export function decryptBuffer(blob) {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const data = blob.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

export function encryptText(text) {
  if (text == null || text === "") return null;
  return encryptBuffer(Buffer.from(String(text), "utf8")).toString("base64");
}

export function decryptText(b64) {
  if (!b64) return null;
  return decryptBuffer(Buffer.from(b64, "base64")).toString("utf8");
}

// One-way hash for lookups (session tokens, case codes). Never store these in plain text.
export function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}
