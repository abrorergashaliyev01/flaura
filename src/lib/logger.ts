import { randomUUID } from "node:crypto";

type Level = "info" | "warn" | "error";

const SENSITIVE_KEY_RE = /pass(word)?|secret|token|cookie|authorization|otp/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[deep]";
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));

  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    result[key] = SENSITIVE_KEY_RE.test(key) ? "[redacted]" : redact(entry, depth + 1);
  }
  return result;
}

function write(level: Level, message: string, fields?: Record<string, unknown>) {
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...(fields ? (redact(fields) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (message: string, fields?: Record<string, unknown>) =>
    write("info", message, fields),
  warn: (message: string, fields?: Record<string, unknown>) =>
    write("warn", message, fields),
  error: (message: string, fields?: Record<string, unknown>) =>
    write("error", message, fields),
};

/** Safe error summary for logs — no stack traces or request bodies. */
export function errorSummary(error: unknown): { name: string; code?: string } {
  if (error && typeof error === "object") {
    const name = "name" in error && typeof error.name === "string" ? error.name : "Error";
    const code =
      "code" in error && typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : undefined;
    return { name, ...(code ? { code } : {}) };
  }
  return { name: "Error" };
}

export function newRequestId(): string {
  return randomUUID();
}
