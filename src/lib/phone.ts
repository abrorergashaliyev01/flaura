/**
 * Uzbekistan-only phone handling. All phones are stored in E.164 (+998XXXXXXXXX).
 * Accepts common local input formats from the UI:
 *   90 123 45 67, 901234567, 998901234567, +998 90 123-45-67
 */
export function normalizeUzPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[+\d\s()-]+$/.test(trimmed)) return null;

  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);

  // Local 9-digit subscriber number (operator code + subscriber).
  if (digits.length === 9) digits = `998${digits}`;

  if (digits.length !== 12 || !digits.startsWith("998")) return null;
  // Uzbek mobile operator codes start with 9 (e.g. 90, 91, 93, 94, 97, 99...).
  const operator = digits.slice(3, 5);
  if (!operator.startsWith("9")) return null;

  return `+${digits}`;
}

export function formatUzPhone(e164: string): string {
  const match = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  if (!match) return e164;
  return `+998 ${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
}

/** Hide most digits for logs. */
export function maskPhone(value: string): string {
  if (value.length < 5) return "***";
  return `${value.slice(0, 4)}***${value.slice(-2)}`;
}

export function telHref(e164: string): string {
  return `tel:${e164}`;
}
