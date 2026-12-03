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
}

function tooMany(retryAfterSec: number, message?: string): Response {
  const res = jsonError(429, message ?? TOO_MANY, { retryAfterSec });
  res.headers.set("Retry-After", String(retryAfterSec));
  return res;
}

/** Production fallback key: hand the browser its signed per-session cookie (httpOnly, SameSite=Lax). */
async function issueSessionCookie(value: string): Promise<void> {
  try {
    (await cookies()).set(RL_SESSION_COOKIE, value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: RL_SESSION_MAX_AGE_SEC,
    });
  } catch {
    /* outside a request scope (unit tests): the key still applies to this request */
  }
}

/**
 * Common guard for state-changing endpoints: same-origin + per-client rate limit + per-route global ceiling.
 * Returns an error Response or null. RATE_LIMIT_SCALE is applied centrally inside rateLimit().
 *
 * The global ceiling is checked first (peek) so that, once a route is saturated, rotated keys no longer even create
 * per-client buckets; a client that is blocked per-key does not consume the global budget.
 */
export async function guard(req: Request, bucket: string, limit: number, windowMs: number, opts: GuardOptions = {}): Promise<Response | null> {
  if (opts.sameOrigin !== false && !isSameOrigin(req)) return jsonError(403, "בקשה ממקור לא מורשה");
  const id = clientIdentity(req);
  if (id.source === "anonymous") await issueSessionCookie(id.cookieValue);

  const globalOpts = { limit: opts.globalLimit ?? limit * GLOBAL_FACTOR, windowMs, global: true };
  const globalKey = `${bucket}:*`;
  const saturated = rateLimit(globalKey, { ...globalOpts, peek: true });
  if (!saturated.ok) return tooMany(saturated.retryAfterSec, opts.message);

  const rl = rateLimit(`${bucket}:${id.key}`, { limit, windowMs });
  if (!rl.ok) return tooMany(rl.retryAfterSec, opts.message);

  const g = rateLimit(globalKey, globalOpts);
  if (!g.ok) return tooMany(g.retryAfterSec, opts.message);
  return null;
}
