import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { clientIdentity, clientKey, isSameOrigin, jsonError, RL_SESSION_COOKIE, RL_SESSION_MAX_AGE_SEC } from "./http";
import { rateLimit } from "./rate-limit";

export { readBodyCapped } from "./http";

/** Truncated, salted hash of the client key — for abuse correlation in audit logs without storing the IP. */
export function ipHash(req: Request): string {
  const salt = process.env.AUDIT_SALT || process.env.ADMIN_SESSION_SECRET || "magarit-local-salt";
  return createHash("sha256").update(`${salt}:${clientKey(req)}`).digest("hex").slice(0, 12);
}

/** Default global ceiling = this many times the per-client limit, per route, per window. */
export const GLOBAL_FACTOR = 20;

const TOO_MANY = "יותר מדי בקשות בזמן קצר. נסו שוב בעוד רגע.";

export interface GuardOptions {
  /** default true: reject a foreign Origin */
  sameOrigin?: boolean;
  /** keyless ceiling for the whole route in the same window (default limit × GLOBAL_FACTOR) */
  globalLimit?: number;
  /** Hebrew 429 message */
  message?: string;
  /**
   * When the request is charged to the route's global ceiling (N2):
   *  - "now" (default): every request that passes the per-client limit — fail-closed for routes with nothing to
   *    validate;
   *  - "on-commit": only when the route calls chargeGlobal(req), i.e. after the body passed validation / anti-bot
   *    checks and the request is about to do real work. Invalid requests (413 / 422 / honeypot / bad URL …) then
   *    cost only the PER-CLIENT budget, so a flood of cheap invalid requests from rotating keys can no longer
   *    switch the route off for everyone.
   */
  charge?: "now" | "on-commit";
}

function tooMany(retryAfterSec: number, message?: string): Response {
  const res = jsonError(429, message ?? TOO_MANY, { retryAfterSec });
  res.headers.set("Retry-After", String(retryAfterSec));
  return res;
}

/** Production fallback key: hand the browser its signed per-session cookie (httpOnly, SameSite=Lax). */
async function issueSessionCookie(value: string): Promise<void> {
  try {
    (await cookies()).set(RL_SESSION_COOKIE, value, rlSessionCookieOptions());
  } catch {
    /* outside a request scope (unit tests): the key still applies to this request */
  }
}

/** Cookie attributes of the `magarit_rl` fallback key (also used by routes that answer with their own response). */
export function rlSessionCookieOptions() {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: RL_SESSION_MAX_AGE_SEC };
}

type PendingCharge = { key: string; limit: number; windowMs: number; message?: string };
const pending = new WeakMap<Request, PendingCharge>();

/**
 * Common guard for state-changing endpoints: same-origin + per-client rate limit + per-route global ceiling.
 * Returns an error Response or null. RATE_LIMIT_SCALE is applied centrally inside rateLimit().
 *
 * Order: the global ceiling is PEEKED first (a saturated route answers 429 before any per-client bucket is created
 * or any body is read), then the per-client limit is COUNTED — for every request, valid or not — and finally the
 * request is charged to the global ceiling: immediately (charge "now") or when the route calls chargeGlobal(req)
 * after validation (charge "on-commit"). A client that is blocked per-key never consumes the global budget.
 */
export async function guard(req: Request, bucket: string, limit: number, windowMs: number, opts: GuardOptions = {}): Promise<Response | null> {
  if (opts.sameOrigin !== false && !isSameOrigin(req)) return jsonError(403, "בקשה ממקור לא מורשה");
  const id = clientIdentity(req);
  if (id.source === "anonymous") await issueSessionCookie(id.cookieValue);

  const charge: PendingCharge = { key: `${bucket}:*`, limit: opts.globalLimit ?? limit * GLOBAL_FACTOR, windowMs, message: opts.message };
  const saturated = rateLimit(charge.key, { limit: charge.limit, windowMs, global: true, peek: true });
  if (!saturated.ok) return tooMany(saturated.retryAfterSec, opts.message);

  const rl = rateLimit(`${bucket}:${id.key}`, { limit, windowMs });
  if (!rl.ok) return tooMany(rl.retryAfterSec, opts.message);

  if (opts.charge === "on-commit") {
    pending.set(req, charge);
    return null;
  }
  return commit(charge);
}

function commit(c: PendingCharge): Response | null {
  const g = rateLimit(c.key, { limit: c.limit, windowMs: c.windowMs, global: true });
  return g.ok ? null : tooMany(g.retryAfterSec, c.message);
}

/**
 * Charge a request that passed guard(…, { charge: "on-commit" }) to its route's global ceiling. Call it once the
 * request is valid and about to do real work. Returns a 429 Response when the ceiling was crossed meanwhile
 * (concurrent requests between guard's peek and this call), else null. Idempotent; a no-op for requests guarded
 * with charge "now" (already charged) or not guarded at all.
 */
export function chargeGlobal(req: Request): Response | null {
  const c = pending.get(req);
  if (!c) return null;
  pending.delete(req);
  return commit(c);
}
