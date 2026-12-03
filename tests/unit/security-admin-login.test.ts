import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetAdminAuthWarningsForTests,
  ADMIN_DEVICE_COOKIE,
  ADMIN_LOGIN_FAILURES,
  ADMIN_LOGIN_PER_CLIENT,
  ADMIN_PASSWORD_MIN_LENGTH,
  adminDisabledReason,
  adminEnabled,
  adminLoginUnderAttack,
  checkPassword,
  createDeviceValue,
  verifyDeviceValue,
} from "@/lib/server/admin-auth";
import { __resetClientIdentityWarningsForTests } from "@/lib/server/http";
import { __bucketCountForTests, __resetRateLimitsForTests, rateLimit } from "@/lib/server/rate-limit";

/**
 * N3: the global failed-login ceiling is an "under attack" SIGNAL, not a lock. While it holds, only clients that have
 * themselves failed (IPv6: per /48) and free-to-mint cookie identities are refused — unless the browser holds a
 * trusted-device cookie from an earlier successful login. N1: the route reads at most 4 KB of urlencoded body.
 */
const PW = "correct horse battery";
const dir = mkdtempSync(path.join(os.tmpdir(), "magarit-n3-"));
let POST: (r: Request) => Promise<Response>;

beforeAll(async () => {
  vi.stubEnv("DATA_DIR", dir); // audit log
  ({ POST } = await import("@/app/admin/api/login/route"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(() => {
  __resetRateLimitsForTests();
  __resetClientIdentityWarningsForTests();
  __resetAdminAuthWarningsForTests();
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("ADMIN_PASSWORD", PW);
  vi.stubEnv("RATE_LIMIT_SCALE", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const login = (password: string, h: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost:3000/admin/api/login", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...h },
      body: new URLSearchParams({ password }).toString(),
    }),
  );
const from = (ip: string, extra: Record<string, string> = {}) => ({ "x-forwarded-for": ip, ...extra });
const where = (res: Response) => res.headers.get("location");
const cookieOf = (res: Response, name: string) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${name}=`))
    ?.split(";")[0];

/** 30 failures from 3 rotating addresses (10 each = the per-client limit) → the login is under attack. */
async function attack(prefix = "203.0.113.") {
  for (let i = 0; i < ADMIN_LOGIN_FAILURES.limit; i++) expect(where(await login(`guess-${i}`, from(`${prefix}${(i % 3) + 1}`)))).toBe("/admin/login?e=1");
  expect(adminLoginUnderAttack()).toBe(true);
}

describe("admin login policy", () => {
  it("limits: 10 attempts / 15 min per client, 30 failures / 15 min = under attack", () => {
    expect(ADMIN_LOGIN_PER_CLIENT).toEqual({ limit: 10, windowMs: 15 * 60_000 });
    expect(ADMIN_LOGIN_FAILURES).toEqual({ limit: 30, windowMs: 15 * 60_000 });
  });

  it("checkPassword is a pure constant-time check (no hidden lock)", () => {
    for (let i = 0; i < 100; i++) expect(checkPassword(`guess-${i}`)).toBe(false);
    expect(checkPassword(PW)).toBe(true);
    expect(checkPassword("x".repeat(500))).toBe(false);
  });

  it("the per-client limit still applies: the 11th attempt from one client is refused, even with the right password", async () => {
    for (let i = 0; i < 10; i++) await login(`guess-${i}`, from("198.51.100.1"));
    expect(where(await login(PW, from("198.51.100.1")))).toBe("/admin/login?e=rate");
    expect(where(await login(PW, from("198.51.100.2")))).toBe("/admin");
  });
});

describe("N3: under attack, the real admin can still log in", () => {
  it("a clean client with the correct password logs in while the failure ceiling is reached", async () => {
    await attack();
    const res = await login(PW, from("198.51.100.20"));
    expect(res.status).toBe(303);
    expect(where(res)).toBe("/admin");
    expect(cookieOf(res, "magarit_admin")).toBeTruthy();
  });

  it("clients that failed in the window are refused — even with the right password", async () => {
    await attack();
    expect(where(await login(PW, from("203.0.113.1")))).toBe("/admin/login?e=rate");
  });

  it("each fresh address gets ONE guess once the ceiling is reached (stricter than the per-client limit)", async () => {
    await attack();
    expect(where(await login("guess-a", from("192.0.2.77")))).toBe("/admin/login?e=1");
    expect(where(await login("guess-b", from("192.0.2.77")))).toBe("/admin/login?e=rate");
    expect(where(await login(PW, from("192.0.2.77")))).toBe("/admin/login?e=rate");
  });

  it("IPv6: the failure marker covers the whole /48, not just the /64", async () => {
    await attack();
    expect(where(await login("guess", from("2001:db8:aa:1::1")))).toBe("/admin/login?e=1");
    expect(where(await login(PW, from("2001:db8:aa:ffff::1")))).toBe("/admin/login?e=rate");
    expect(where(await login(PW, from("2001:db8:ab:1::1")))).toBe("/admin");
  });

  it("the signal clears when the window ends", async () => {
    vi.useFakeTimers();
    try {
      await attack();
      vi.advanceTimersByTime(ADMIN_LOGIN_FAILURES.windowMs + 1);
      expect(adminLoginUnderAttack()).toBe(false);
      expect(where(await login(PW, from("203.0.113.1")))).toBe("/admin");
    } finally {
      vi.useRealTimers();
    }
  });

  it("failure markers live in the never-evicted store: a flood of other keys does not wash them out", async () => {
    await attack();
    for (let i = 0; i < 60_000; i++) rateLimit(`flood:${i}`, { limit: 5, windowMs: 60_000 });
    expect(__bucketCountForTests()).toBeLessThanOrEqual(50_000); // per-key store evicted…
    expect(where(await login(PW, from("203.0.113.2")))).toBe("/admin/login?e=rate"); // …the failure marker is not
  });

  it("an oversized or non-form body is not a guess: it neither logs in nor counts as a failure", async () => {
    for (let i = 0; i < 9; i++) {
      const r = await POST(new Request("http://localhost:3000/admin/api/login", { method: "POST", headers: { "content-type": "application/json", ...from(`198.51.100.${30 + i}`) }, body: JSON.stringify({ password: PW }) }));
      expect(where(r)).toBe("/admin/login?e=1");
    }
    for (let i = 0; i < 30; i++) await POST(new Request("http://localhost:3000/admin/api/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...from(`198.51.100.${40 + i}`) }, body: `password=${"x".repeat(5000)}` }));
    expect(adminLoginUnderAttack()).toBe(false);
  });

  it("RATE_LIMIT_SCALE (E2E = 50) scales the ceiling: 100 failures are not an attack", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "50");
    for (let i = 0; i < 100; i++) await login(`guess-${i}`, from(`203.0.113.${(i % 3) + 1}`));
    expect(adminLoginUnderAttack()).toBe(false);
    expect(where(await login(PW, from("203.0.113.1")))).toBe("/admin");
  });
});

describe("N3 in production without a trusted client IP (cookie fallback)", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("without an attack, a cookieless browser logs in and gets the session, trusted-device and rate-limit cookies", async () => {
    const res = await login(PW);
    expect(where(res)).toBe("/admin");
    const all = res.headers.getSetCookie();
    expect(all.find((c) => c.startsWith("magarit_admin="))).toMatch(/HttpOnly/i);
    const device = all.find((c) => c.startsWith(`${ADMIN_DEVICE_COOKIE}=`))!;
    expect(device).toMatch(/Path=\/admin\/api\/login/);
    expect(device).toMatch(/HttpOnly/i);
    expect(device).toMatch(/SameSite=strict/i);
    expect(device).toMatch(/Secure/i);
    expect(all.find((c) => c.startsWith("magarit_rl="))).toBeTruthy();
  });

  it("under attack, cookie identities are free to mint, so they are refused — a trusted device still logs in", async () => {
    const first = await login(PW); // the admin's usual browser, before the attack
    const device = cookieOf(first, ADMIN_DEVICE_COOKIE)!;
    for (let i = 0; i < ADMIN_LOGIN_FAILURES.limit; i++) await login(`guess-${i}`); // fresh key every time
    expect(adminLoginUnderAttack()).toBe(true);
    expect(where(await login(PW))).toBe("/admin/login?e=rate"); // new browser: refused while under attack
    expect(where(await login(PW, { cookie: device }))).toBe("/admin"); // trusted device: in
    // a forged device cookie is ignored
    const forged = `${device.slice(0, -5)}AAAAA`;
    expect(where(await login(PW, { cookie: forged }))).toBe("/admin/login?e=rate");
  });

  it("free cookie identities do not grow the never-evicted store", async () => {
    const { __globalBucketCountForTests } = await import("@/lib/server/rate-limit");
    for (let i = 0; i < 200; i++) await login(`guess-${i}`);
    expect(__globalBucketCountForTests()).toBe(1); // only the global failure counter
  });

  it("a trusted device is still held by its own per-client limit", async () => {
    const device = cookieOf(await login(PW), ADMIN_DEVICE_COOKIE)!; // (that login counted on its anonymous key)
    for (let i = 0; i < 9; i++) await login(`guess-${i}`, { cookie: device });
    expect(where(await login("guess-x", { cookie: device }))).toBe("/admin/login?e=1"); // 10th on this device
    expect(where(await login(PW, { cookie: device }))).toBe("/admin/login?e=rate"); // 11th
  });
});

describe("trusted-device cookie", () => {
  it("is signed and bound to the current password", () => {
    const v = createDeviceValue()!;
    expect(v).toMatch(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);
    expect(verifyDeviceValue(v)).toBe(v.split(".")[0]);
    expect(verifyDeviceValue(`${v.split(".")[0]}.${"A".repeat(43)}`)).toBeNull();
    vi.stubEnv("ADMIN_PASSWORD", "another long password");
    expect(verifyDeviceValue(v)).toBeNull();
  });

  it("changing the password revokes devices even with a fixed ADMIN_SESSION_SECRET", () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "fixed-secret-fixed-secret");
    const v = createDeviceValue()!;
    expect(verifyDeviceValue(v)).not.toBeNull();
    vi.stubEnv("ADMIN_PASSWORD", "another long password");
    expect(verifyDeviceValue(v)).toBeNull();
  });
});

describe("strong ADMIN_PASSWORD required in production", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "production"));

  it(`refuses to enable admin with a password shorter than ${ADMIN_PASSWORD_MIN_LENGTH} characters, and logs why once`, async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("ADMIN_PASSWORD", "short-pass1"); // 11
    expect(adminDisabledReason()).toBe("weak");
    expect(adminEnabled()).toBe(false);
    expect(checkPassword("short-pass1")).toBe(false);
    expect(createDeviceValue()).toBeNull();
    expect(where(await login("short-pass1", from("198.51.100.9")))).toBe("/admin/login?e=disabled");
    const msgs = warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("ADMIN_PASSWORD is shorter than 12"));
    expect(msgs).toHaveLength(1);
  });

  it("counts characters, not bytes; 12+ is enabled; unset is disabled", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("ADMIN_PASSWORD", "סיסמהארוכה12"); // 12 characters
    expect(adminDisabledReason()).toBeNull();
    vi.stubEnv("ADMIN_PASSWORD", "   ");
    expect(adminDisabledReason()).toBe("unset");
  });

  it('the E2E password "e2e-admin-pass" (14 characters) works', async () => {
    vi.stubEnv("ADMIN_PASSWORD", "e2e-admin-pass");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(adminEnabled()).toBe(true);
    expect(where(await login("e2e-admin-pass"))).toBe("/admin");
  });

  it("development keeps the documented fallback and accepts short passwords", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(adminEnabled()).toBe(true);
    expect(checkPassword("magarit-admin")).toBe(true);
    vi.stubEnv("ADMIN_PASSWORD", "dev");
    expect(adminDisabledReason()).toBeNull();
  });
});
