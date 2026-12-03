import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guard } from "@/lib/server/request";
import { __bucketCountForTests, __resetRateLimitsForTests, rateLimit } from "@/lib/server/rate-limit";

const req = (ip: string, origin?: string) =>
  new Request("http://localhost:3000/api/leads", { method: "POST", headers: { "x-forwarded-for": ip, ...(origin ? { origin } : {}) } });

beforeEach(() => __resetRateLimitsForTests());
afterEach(() => vi.unstubAllEnvs());

const run = (n: number, make: (i: number) => Request, ...args: Parameters<typeof guard> extends [Request, ...infer R] ? R : never) =>
  Promise.all(Array.from({ length: n }, (_, i) => guard(make(i), ...args)));

describe("guard() rate limit + same-origin", () => {
  it("with RATE_LIMIT_SCALE=1 the 6th lead request in the window gets 429", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    const results = await run(6, () => req("10.0.0.61"), "leads", 5, 10 * 60_000);
    expect(results.slice(0, 5).every((r) => r === null)).toBe(true);
    expect(results[5]?.status).toBe(429);
    expect(results[5]?.headers.get("Retry-After")).toBeTruthy();
    const body = await results[5]!.json();
    expect(body).toMatchObject({ ok: false, retryAfterSec: expect.any(Number) });
    expect(body.error).toMatch(/נסו שוב/);
  });
  it("RATE_LIMIT_SCALE multiplies the limit (E2E only)", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "50");
    const results = await run(30, () => req("10.0.0.62"), "leads", 5, 10 * 60_000);
    expect(results.every((r) => r === null)).toBe(true);
  });
  it("rejects cross-origin state changes", async () => {
    expect((await guard(req("10.0.0.63", "https://evil.example"), "leads", 5, 60_000))?.status).toBe(403);
  });
});

describe("per-route global ceiling (S2: rotating keys still hit a ceiling)", () => {
  it("a client rotating X-Forwarded-For is stopped by the keyless ceiling", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    // 5/key, 100 for the route: 120 requests from 120 different "IPs" → only 100 pass
    const results = await run(120, (i) => req(`203.0.113.${i}`), "leads", 5, 10 * 60_000);
    expect(results.filter((r) => r === null)).toHaveLength(100);
    expect(results.filter((r) => r?.status === 429)).toHaveLength(20);
  });
  it("default global ceiling is 20× the per-client limit and honours RATE_LIMIT_SCALE", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "2");
    const results = await run(450, (i) => req(`10.${i >> 8}.${i & 255}.1`), "brand-scan-test", 10, 60_000);
    expect(results.filter((r) => r === null)).toHaveLength(10 * 20 * 2);
  });
  it("once saturated, rotated keys do not even create per-client buckets", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    await run(10, (i) => req(`192.0.2.${i}`), "sat", 5, 60_000, { globalLimit: 10 });
    const before = __bucketCountForTests();
    const results = await run(50, (i) => req(`192.0.2.${100 + i}`), "sat", 5, 60_000, { globalLimit: 10 });
    expect(results.every((r) => r?.status === 429)).toBe(true);
    expect(__bucketCountForTests()).toBe(before);
  });
  it("a client blocked per-key does not consume the route's global budget", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    await run(50, () => req("10.9.9.9"), "budget", 5, 60_000, { globalLimit: 10 });
    const others = await run(5, (i) => req(`10.8.8.${i}`), "budget", 5, 60_000, { globalLimit: 10 });
    expect(others.every((r) => r === null)).toBe(true);
  });
});

describe("rateLimit() store", () => {
  it("peek does not count", () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    for (let i = 0; i < 5; i++) expect(rateLimit("peek-k", { limit: 2, windowMs: 60_000, peek: true }).ok).toBe(true);
    expect(rateLimit("peek-k", { limit: 2, windowMs: 60_000 }).ok).toBe(true);
    expect(rateLimit("peek-k", { limit: 2, windowMs: 60_000 }).ok).toBe(true);
    expect(rateLimit("peek-k", { limit: 2, windowMs: 60_000, peek: true }).ok).toBe(false);
  });
  it("per-key memory stays bounded under a flood of distinct keys", () => {
    for (let i = 0; i < 60_000; i++) rateLimit(`flood:${i}`, { limit: 5, windowMs: 60_000 });
    expect(__bucketCountForTests()).toBeLessThanOrEqual(50_000);
  });
});
