/**
 * The small JSON helpers every adapter needs, kept once here instead of a
 * copy per adapter (the copies had already drifted). They mirror the Python
 * originals the adapters were ported from.
 */

/** A JSON object as the connected apps send it. */
export type Json = Record<string, unknown>;

export function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A JSON value as a record; anything else reads as an empty one. */
export function asRecord(value: unknown): Json {
  return isRecord(value) ? value : {};
}

/** Python's truth test for a JSON value: null, false, 0, "" and empty lists and objects are false. */
export function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (isRecord(value)) return Object.keys(value).length > 0;
  return Boolean(value);
}

/** A JSON value as text; empty for one that is false (Python's `str(value or "")`). */
export function str(value: unknown): string {
  return truthy(value) ? String(value) : "";
}

/** The entries of a JSON list; none for anything else. */
export function entries(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Python's `value not in (None, "")`: set, and not an empty string. */
export function isSet(value: unknown): boolean {
  return value !== null && value !== undefined && value !== "";
}

/** A setting or answer flag: "1", "true", "yes", "on" (any case) are true. */
export function flag(value: unknown): boolean {
  if (typeof value === "string") return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
  return Boolean(value);
}

/** Trimmed and lowercased, for comparing names and emails. */
export function normalize(value: string): string {
  return (value || "").trim().toLowerCase();
}

/**
 * Percent-encodes like Python's urllib.parse.quote: letters, digits, `_.-~`
 * and the characters in `safe` stay as they are.
 */
export function quote(value: string, safe = ""): string {
  return encodeURIComponent(value)
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%([0-9A-F]{2})/g, (code, hex: string) => {
      const byte = Number.parseInt(hex, 16);
      const char = String.fromCharCode(byte);
      return byte < 0x80 && safe.includes(char) ? char : code;
    });
}
