import "server-only";
import { createHash } from "node:crypto";
import { clientKey, isSameOrigin, jsonError } from "./http";
import { rateLimit } from "./rate-limit";

/** Truncated, salted hash of the client IP — for abuse correlation in audit logs without storing the IP. */
export function ipHash(req: Request): string {
  const salt = process.env.AUDIT_SALT || process.env.ADMIN_SESSION_SECRET || "magarit-local-salt";
  return createHash("sha256").update(`${salt}:${clientKey(req)}`).digest("hex").slice(0, 12);
}

/**
 * Common guard for state-changing endpoints: same-origin + rate limit.
 * Returns an error Response or null.
 */
export function guard(req: Request, bucket: string, limit: number, windowMs: number, opts: { sameOrigin?: boolean } = {}): Response | null {
  if (opts.sameOrigin !== false && !isSameOrigin(req)) return jsonError(403, "בקשה ממקור לא מורשה");
  // RATE_LIMIT_SCALE (default 1 = production behaviour) — raised ONLY for local E2E runs from one IP.
  const scale = Math.max(1, Number(process.env.RATE_LIMIT_SCALE) || 1);
  const rl = rateLimit(`${bucket}:${clientKey(req)}`, { limit: limit * scale, windowMs });
  if (!rl.ok) {
    const res = jsonError(429, "יותר מדי בקשות בזמן קצר. נסו שוב בעוד רגע.", { retryAfterSec: rl.retryAfterSec });
    res.headers.set("Retry-After", String(rl.retryAfterSec));
    return res;
  }
  return null;
}

/** Read a request body into memory with a hard byte cap (works for chunked bodies without content-length). */
export async function readBodyCapped(req: Request, maxBytes: number): Promise<Uint8Array | null> {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > maxBytes) return null;
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out;
}
