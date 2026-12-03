import "server-only";

/**
 * In-memory fixed-window rate limiter (per server instance).
 * LOCAL: in production (multi-instance/serverless) back this with Redis/Upstash behind the same signature.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, opts: { limit: number; windowMs: number }): { ok: boolean; remaining: number; retryAfterSec: number } {
  // RATE_LIMIT_SCALE (default 1 = production behaviour) multiplies every limit — raised ONLY for local E2E runs from one IP.
  const scale = Math.max(1, Number(process.env.RATE_LIMIT_SCALE) || 1);
  opts = { ...opts, limit: opts.limit * scale };
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    return { ok: true, remaining: opts.limit - 1, retryAfterSec: 0 };
  }
  b.count += 1;
  const ok = b.count <= opts.limit;
  return { ok, remaining: Math.max(0, opts.limit - b.count), retryAfterSec: ok ? 0 : Math.ceil((b.resetAt - now) / 1000) };
}
