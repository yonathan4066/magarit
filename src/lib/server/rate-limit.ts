import "server-only";

/**
 * In-memory fixed-window rate limiter (per server instance).
 * LOCAL: in production (multi-instance/serverless) back this with Redis/Upstash behind the same signature.
 *
 * Two stores:
 *  - per-key buckets (`<bucket>:<client key>`): bounded — expired windows are swept and, under a flood of distinct
 *    keys, the oldest windows are evicted so memory stays capped;
 *  - global buckets (`global: true`): NEVER evicted while their window is live (only expired windows are swept).
 *    Used for the per-route ceilings that still hold when a client rotates its key (spoofed headers, dropped
 *    cookies), and for any counter that a flood of other keys must not be able to reset: the customer-copy caps
 *    (N8) and the admin-login failure markers (N3). Writers must keep the number of distinct global keys bounded
 *    by something other than the attacker's key supply (a route name, a validated lead, a failed login).
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const globalBuckets = new Map<string, Bucket>();

const SWEEP_ABOVE = 10_000;
const MAX_BUCKETS = 50_000;
let lastSweep = 0;
const GLOBAL_SWEEP_ABOVE = 2_000;
let lastGlobalSweep = 0;

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  /** check only — do not count this call */
  peek?: boolean;
  /** use the never-evicted global store (keyless ceilings) */
  global?: boolean;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

/** RATE_LIMIT_SCALE (default 1 = production behaviour) multiplies every limit — raised ONLY for local E2E runs from one IP. */
function scaled(limit: number): number {
  const scale = Math.max(1, Number(process.env.RATE_LIMIT_SCALE) || 1);
  return limit * scale;
}

/** Global store: drop EXPIRED windows only (a live global counter is never evicted). */
function sweepGlobal(now: number) {
  if (globalBuckets.size <= GLOBAL_SWEEP_ABOVE || now - lastGlobalSweep < 1_000) return;
  lastGlobalSweep = now;
  for (const [k, v] of globalBuckets) if (v.resetAt <= now) globalBuckets.delete(k);
}

function sweep(now: number) {
  if (buckets.size > SWEEP_ABOVE && now - lastSweep > 1_000) {
    lastSweep = now;
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  if (buckets.size > MAX_BUCKETS) {
    // Map iterates in insertion order → oldest windows first
    for (const k of buckets.keys()) {
      buckets.delete(k);
      if (buckets.size <= MAX_BUCKETS * 0.9) break;
    }
  }
}

export function rateLimit(key: string, opts: RateLimitOptions): RateLimitResult {
  const limit = scaled(opts.limit);
  const store = opts.global ? globalBuckets : buckets;
  const now = Date.now();
  const b = store.get(key);
  const live = b && b.resetAt > now ? b : undefined;

  if (opts.peek) {
    const count = live?.count ?? 0;
    const ok = count < limit;
    return { ok, remaining: Math.max(0, limit - count), retryAfterSec: ok || !live ? 0 : Math.ceil((live.resetAt - now) / 1000) };
  }

  if (!live) {
    if (b) store.delete(key); // re-insert so insertion order tracks window age (eviction order)
    store.set(key, { count: 1, resetAt: now + opts.windowMs });
    if (opts.global) sweepGlobal(now);
    else sweep(now);
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  live.count += 1;
  const ok = live.count <= limit;
  return { ok, remaining: Math.max(0, limit - live.count), retryAfterSec: ok ? 0 : Math.ceil((live.resetAt - now) / 1000) };
}

/** Hits counted in the key's live window (0 when none) — a raw count, NOT scaled. For markers such as "has failed". */
export function hitCount(key: string, opts: { global?: boolean } = {}): number {
  const b = (opts.global ? globalBuckets : buckets).get(key);
  return b && b.resetAt > Date.now() ? b.count : 0;
}

/** Test hook: forget every counter. Never used in app code. */
export function __resetRateLimitsForTests() {
  buckets.clear();
  globalBuckets.clear();
  lastSweep = 0;
  lastGlobalSweep = 0;
}

/** Test hook: number of entries in the global store. */
export function __globalBucketCountForTests(): number {
  return globalBuckets.size;
}

/** Test hook: number of live per-key buckets. */
export function __bucketCountForTests(): number {
  return buckets.size;
}
