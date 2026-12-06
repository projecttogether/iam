import type { Context, Env, MiddlewareHandler } from "hono";
import { AppError } from "./errors";
import { logger } from "../logger";

/**
 * Fixed-window rate limits (security best practice: no endpoint of the app
 * had one). Counters live in the process: a restart clears them, which is
 * fine for abuse control. The web process sits behind a reverse proxy
 * (docs/deployment.md), so every client shares its address — a limit by
 * address then bounds the flood as a whole, which is still what a flood is.
 */

/** A rule: what to count by, how many requests per window. */
export type RateLimitRule<E extends Env> = {
  /** Names the counters of this rule and the log entry. */
  name: string;
  /** Requests one key may send per window. */
  limit: number;
  /** The window, in seconds. */
  windowSeconds: number;
  /** What to count by: a key's id, an address, a fixed name. */
  keyOf: (c: Context<E>) => string;
};

/** The counters of every rule made so far, so tests can start clean. */
const rules = new Set<Map<string, { slot: number; count: number }>>();

/**
 * Rejects requests beyond `limit` per `windowSeconds` per key with 429 and
 * `Retry-After` seconds until the window resets.
 */
export function rateLimit<E extends Env>(rule: RateLimitRule<E>): MiddlewareHandler<E> {
  const windowMs = rule.windowSeconds * 1000;
  // One counter per key: the window it was last used in, and the count there.
  const counters = new Map<string, { slot: number; count: number }>();
  rules.add(counters);
  return async (c, next) => {
    const slot = Math.floor(Date.now() / windowMs);
    const key = `${rule.name}:${rule.keyOf(c)}`;
    const previous = counters.get(key);
    const counter = previous && previous.slot === slot ? previous : { slot, count: 0 };
    counter.count += 1;
    counters.set(key, counter);
    // A cheap sweep, so counters of keys that stopped asking cannot pile up.
    if (counters.size > 1000) {
      for (const [stored, value] of counters) if (value.slot !== slot) counters.delete(stored);
    }
    if (counter.count > rule.limit) {
      const seconds = Math.max(1, Math.ceil(((slot + 1) * windowMs - Date.now()) / 1000));
      logger.warn({ rule: rule.name, limit: rule.limit }, "request rejected by the rate limit");
      c.header("retry-after", String(seconds));
      throw new AppError(429, "rate_limited", "Too many requests. Try again in a minute.");
    }
    await next();
  };
}

/**
 * The address the request came from. Behind the reverse proxy of a deployment
 * this is the proxy's address for everyone; without one (the app's tests,
 * local development) it falls back to a shared name.
 */
export function byAddress<E extends Env>(c: Context<E>): string {
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress ?? "local";
}

/** Tests only: forget every counter, as `resetDatabase` does for the rows. */
export function resetRateLimitsForTests() {
  for (const counters of rules) counters.clear();
}
