import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keylen, options, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}

const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const MAX_MEM = 64 * 1024 * 1024;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = await scryptAsync(password.normalize("NFKC"), salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: MAX_MEM,
  });
  return [
    "scrypt",
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (
    !Number.isInteger(n) || n < 1_024 || n > 131_072 ||
    !Number.isInteger(r) || r < 1 || r > 32 ||
    !Number.isInteger(p) || p < 1 || p > 16
  ) {
    return false;
  }

  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  if (salt.length < 8 || expected.length < 32 || expected.length > 128) return false;

  const derived = await scryptAsync(password.normalize("NFKC"), salt, expected.length, {
    N: n,
    r,
    p,
    maxmem: MAX_MEM,
  });
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const COMMON_WORDS = [
  "password",
  "qwerty",
  "letmein",
  "welcome",
  "admin123",
  "school123",
  "changeme",
  "123456",
  "iloveyou",
];

export function passwordProblems(password: string, email?: string): string[] {
  const problems: string[] = [];
  if (password.length < PASSWORD_MIN) problems.push(`At least ${PASSWORD_MIN} characters.`);
  if (password.length > PASSWORD_MAX) problems.push(`No more than ${PASSWORD_MAX} characters.`);
  if (!/[a-z]/.test(password)) problems.push("At least one lowercase letter.");
  if (!/[A-Z]/.test(password)) problems.push("At least one uppercase letter.");
  if (!/[0-9]/.test(password)) problems.push("At least one number.");
  if (!/[^A-Za-z0-9]/.test(password)) problems.push("At least one symbol.");
  if (/\s/.test(password)) problems.push("No spaces.");

  if (email) {
    const local = email.split("@")[0]?.toLowerCase();
    if (local && local.length >= 3 && password.toLowerCase().includes(local)) {
      problems.push("Must not contain your email name.");
    }
  }

  const lower = password.toLowerCase();
  if (COMMON_WORDS.some((word) => lower.includes(word))) {
    problems.push("Must not contain a common password word.");
  }

  return problems;
}
