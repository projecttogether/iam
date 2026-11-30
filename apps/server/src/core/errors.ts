import type { ZodError, z } from "zod";

/**
 * A refusal: the answer a caller gets instead of the change it asked for.
 * Services throw these; each surface translates them — the app's error handler
 * (http/errors.ts) turns one into a status and `{ error: { code, message,
 * fields } }`, the operator commands (cli/command.ts) print it as text.
 *
 * The kind says what happened; the code is the stable name of the refusal in
 * answers. Messages are shown to people: keep them short and free of internal
 * details.
 */
export type RefusalKind =
  "bad_request" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "validation_error";

export class Refusal extends Error {
  constructor(
    readonly kind: RefusalKind,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    /** More top-level answer fields, e.g. the current page of a 409 conflict. */
    readonly extra?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "Refusal";
  }
}

export const badRequest = (message: string) => new Refusal("bad_request", "bad_request", message);
export const unauthorized = (message = "Sign in to continue") =>
  new Refusal("unauthorized", "unauthorized", message);
export const forbidden = (message = "You may not do this", code = "forbidden") =>
  new Refusal("forbidden", code, message);
export const notFound = (message = "Not found") => new Refusal("not_found", "not_found", message);
export const conflict = (message: string, code = "conflict") => new Refusal("conflict", code, message);

export function validationError(fields: Record<string, string>, message = "Check the highlighted fields") {
  return new Refusal("validation_error", "validation_error", message, fields);
}

/** Field errors keyed by dotted path, first message per field. */
export function zodFieldErrors(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  return fields;
}

/** Validates a value with a shared schema; a failure becomes a validation refusal with field errors. */
export function parseWith<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw validationError(zodFieldErrors(parsed.error));
  return parsed.data;
}
