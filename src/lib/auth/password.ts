import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id parameters meet OWASP Password Storage Cheat Sheet minimums
 * (m=19 MiB, t=2, p=1). Benchmarked on the target 2 vCPU VPS: ~60-90ms/hash,
 * well below the 500ms guideline and safe for interactive logins.
 */
const ARGON_OPTIONS = {
  // 2 = Argon2id. The package exposes this as an ambient const enum, which
  // TypeScript cannot read under isolatedModules; the numeric value is stable.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

export function validatePasswordStrength(password: string): boolean {
  return password.length >= 10 && password.length <= 128;
}

export async function hashPassword(password: string): Promise<string> {
  if (!validatePasswordStrength(password)) {
    throw new Error("Password does not meet the minimum policy");
  }
  return hash(password, ARGON_OPTIONS);
}

export async function verifyPassword(
  hashValue: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(hashValue, password);
  } catch {
    return false;
  }
}

/** Constant-time-ish dummy verification to reduce user-enumeration timing signals. */
const DUMMY_HASH_PROMISE = hash("dummy-password-for-timing", ARGON_OPTIONS);
export async function burnPasswordTime(password: string): Promise<void> {
  try {
    const dummy = await DUMMY_HASH_PROMISE;
    await verify(dummy, password);
  } catch {
    // Ignore: timing equalization only.
  }
}
