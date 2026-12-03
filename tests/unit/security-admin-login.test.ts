import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_LOGIN_FAILURES, adminLoginLocked, checkPassword } from "@/lib/server/admin-auth";
import { __resetRateLimitsForTests } from "@/lib/server/rate-limit";

/** S2: a global (keyless) failed-login ceiling holds even when every attempt arrives with a fresh rate-limit key. */
beforeEach(() => {
  __resetRateLimitsForTests();
  vi.stubEnv("ADMIN_PASSWORD", "correct horse battery");
  vi.stubEnv("RATE_LIMIT_SCALE", "1");
});
afterEach(() => vi.unstubAllEnvs());

describe("admin login: global failure ceiling", () => {
  it("is 30 failures per 15 minutes", () => {
    expect(ADMIN_LOGIN_FAILURES).toEqual({ limit: 30, windowMs: 15 * 60_000 });
  });

  it("successful logins do not count; failures below the ceiling do not lock", () => {
    for (let i = 0; i < 29; i++) expect(checkPassword(`guess-${i}`)).toBe(false);
    for (let i = 0; i < 5; i++) expect(checkPassword("correct horse battery")).toBe(true);
    expect(adminLoginLocked()).toBe(false);
  });

  it("after 30 failures every attempt is refused — even the right password — until the window ends", () => {
    vi.useFakeTimers();
    try {
      for (let i = 0; i < 30; i++) checkPassword(`guess-${i}`);
      expect(adminLoginLocked()).toBe(true);
      expect(checkPassword("correct horse battery")).toBe(false);
      vi.advanceTimersByTime(15 * 60_000 + 1);
      expect(adminLoginLocked()).toBe(false);
      expect(checkPassword("correct horse battery")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("over-long candidates count as failures", () => {
    for (let i = 0; i < 30; i++) checkPassword("x".repeat(500));
    expect(adminLoginLocked()).toBe(true);
  });

  it("RATE_LIMIT_SCALE (E2E = 50) scales the ceiling", () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "50");
    for (let i = 0; i < 100; i++) checkPassword(`guess-${i}`);
    expect(adminLoginLocked()).toBe(false);
    expect(checkPassword("correct horse battery")).toBe(true);
  });
});
