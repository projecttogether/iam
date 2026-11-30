import { type Refusal, type RefusalKind } from "../core/errors";

/**
 * The HTTP adapter for refusals (core/errors.ts): the one place that knows
 * which status each kind answers with. Everything else throws Refusal and
 * never sees a status.
 */
export const STATUS_OF_KIND: Record<RefusalKind, 400 | 401 | 403 | 404 | 409 | 422> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  validation_error: 422,
};

export function statusOf(error: Refusal): 400 | 401 | 403 | 404 | 409 | 422 {
  return STATUS_OF_KIND[error.kind];
}
