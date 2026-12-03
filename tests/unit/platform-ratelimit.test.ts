import { afterEach, describe, expect, it, vi } from "vitest";
import { guard } from "@/lib/server/request";

const req = (ip: string, origin?: string) =>
  new Request("http://localhost:3000/api/leads", { method: "POST", headers: { "x-forwarded-for": ip, ...(origin ? { origin } : {}) } });

afterEach(() => vi.unstubAllEnvs());

describe("guard() rate limit + same-origin", () => {
  it("with RATE_LIMIT_SCALE=1 the 6th lead request in the window gets 429", () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    const results = Array.from({ length: 6 }, () => guard(req("10.0.0.61"), "leads", 5, 10 * 60_000));
    expect(results.slice(0, 5).every((r) => r === null)).toBe(true);
    expect(results[5]?.status).toBe(429);
    expect(results[5]?.headers.get("Retry-After")).toBeTruthy();
  });
  it("RATE_LIMIT_SCALE multiplies the limit (E2E only)", () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "50");
    const results = Array.from({ length: 30 }, () => guard(req("10.0.0.62"), "leads", 5, 10 * 60_000));
    expect(results.every((r) => r === null)).toBe(true);
  });
  it("rejects cross-origin state changes", () => {
    expect(guard(req("10.0.0.63", "https://evil.example"), "leads", 5, 60_000)?.status).toBe(403);
  });
});
