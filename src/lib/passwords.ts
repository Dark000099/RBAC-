import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const HASH_LENGTH = 64;
const SALT_LENGTH = 16;
const SCRYPT_PREFIX = "scrypt$";

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, HASH_LENGTH, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt);
  return `${SCRYPT_PREFIX}${salt.toString("base64url")}.${key.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (stored.startsWith(SCRYPT_PREFIX)) {
    const [encodedSalt, encodedKey] = stored.slice(SCRYPT_PREFIX.length).split(".");
    if (!encodedSalt || !encodedKey) return { valid: false, needsRehash: false };

    try {
      const expected = Buffer.from(encodedKey, "base64url");
      const actual = await deriveKey(password, Buffer.from(encodedSalt, "base64url"));
      return {
        valid: expected.length === actual.length && timingSafeEqual(expected, actual),
        needsRehash: false,
      };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  if (/^[a-f0-9]{64}$/i.test(stored)) {
    const expected = Buffer.from(stored, "hex");
    const actual = createHash("sha256").update(password).digest();
    return {
      valid: timingSafeEqual(expected, actual),
      needsRehash: true,
    };
  }

  return { valid: false, needsRehash: false };
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function validateUsername(username: string): string | null {
  const normalized = normalizeUsername(username);
  if (!/^[a-z][a-z0-9._-]{2,31}$/.test(normalized)) {
    return "Username must be 3-32 characters, start with a letter, and use only letters, numbers, dots, underscores, or hyphens.";
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password must be at most 128 characters.";
  return null;
}
