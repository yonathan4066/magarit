import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetClientIdentityWarningsForTests, clientIdentity, clientKey, normalizeIp, RL_SESSION_COOKIE } from "@/lib/server/http";
import { chargeGlobal, guard } from "@/lib/server/request";
import { __resetRateLimitsForTests, hitCount } from "@/lib/server/rate-limit";

const req = (h: Record<string, string>) => new Request("http://localhost/api/x", { method: "POST", headers: h });

beforeEach(() => {
  __resetRateLimitsForTests();
  __resetClientIdentityWarningsForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("clientKey (rate-limit identity): configured trusted header", () => {
  it("default: the proxy-appended (rightmost) X-Forwarded-For hop, not the spoofable leftmost one", () => {
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }))).toBe("203.0.113.7");
    // a client rotating fake leftmost values still maps to the same key
    expect(clientKey(req({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("honours TRUSTED_PROXY_HOPS=2 (CDN + load balancer)", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6, 198.51.100.4, 10.0.0.2" }))).toBe("198.51.100.4");
    // fewer entries than trusted hops → the remaining entry is client-written → not trusted
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6" }))).toBe("local");
  });

  it("TRUSTED_PROXY_HOPS=0 ignores X-Forwarded-For entirely", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "7.7.7.7" }))).toBe("local");
  });

  it("X-Real-IP is ignored unless it is the configured header", () => {
    expect(clientKey(req({ "x-real-ip": "192.0.2.9" }))).toBe("local");
    expect(clientKey(req({ "x-real-ip": "192.0.2.9", "x-forwarded-for": "203.0.113.5" }))).toBe("203.0.113.5");
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    expect(clientKey(req({ "x-real-ip": "192.0.2.9" }))).toBe("192.0.2.9");
    // …and then X-Forwarded-For is NOT consulted (choice by configuration, not by fallback order)
    expect(clientKey(req({ "x-forwarded-for": "203.0.113.5" }))).toBe("local");
  });

  it("CLIENT_IP_HEADER=x-vercel-forwarded-for (Vercel overwrites it)", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "X-Vercel-Forwarded-For");
    expect(clientKey(req({ "x-vercel-forwarded-for": "203.0.113.70", "x-forwarded-for": "6.6.6.6", "x-real-ip": "7.7.7.7" }))).toBe("203.0.113.70");
  });

  it("CLIENT_IP_HEADER=none trusts no header (app exposed directly)", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "none");
    expect(clientKey(req({ "x-forwarded-for": "203.0.113.5", "x-real-ip": "7.7.7.7" }))).toBe("local");
  });

  it("only well-formed IPs become keys; IPv6 is grouped per /64; ports and mapped IPv4 are normalized", () => {
    expect(clientKey(req({ "x-forwarded-for": "not-an-ip" }))).toBe("local");
    expect(clientKey(req({ "x-forwarded-for": "x".repeat(5000) }))).toBe("local");
    expect(normalizeIp("203.0.113.7:51234")).toBe("203.0.113.7");
    expect(normalizeIp("::ffff:10.1.2.3")).toBe("10.1.2.3");
    expect(normalizeIp("[2001:db8:1:2::1]:443")).toBe("2001:db8:1:2::/64");
    expect(normalizeIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(normalizeIp("2001:db8:1:2::9"));
    expect(normalizeIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
  });
});

describe("S2 residual: production with NOTHING configured fails safe (as CLIENT_IP_HEADER=none)", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("ignores client-sent X-Forwarded-For / X-Real-IP and uses the per-browser cookie identity", () => {
    const a = clientIdentity(req({ "x-forwarded-for": "203.0.113.5" }));
    const b = clientIdentity(req({ "x-forwarded-for": "203.0.113.5", "x-real-ip": "203.0.113.5" }));
    expect(a.source).toBe("anonymous");
    expect(a.key).not.toBe("203.0.113.5");
    expect(a.key).not.toBe(b.key); // rotating XFF no longer selects (or shares) a bucket
  });

  it("logs ONE [security] warning that says what it does instead", () => {
    for (let i = 0; i < 5; i++) clientKey(req({ "x-forwarded-for": `203.0.113.${i}` }));
    const msgs = vi.mocked(console.warn).mock.calls.map((c) => String(c[0]));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/^\[security\] CLIENT_IP_HEADER \/ TRUSTED_PROXY_HOPS are not set\. Fail-safe/);
  });

  it("an explicit configuration is honoured in production: TRUSTED_PROXY_HOPS alone implies X-Forwarded-For", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }))).toBe("203.0.113.7");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "");
    vi.stubEnv("CLIENT_IP_HEADER", "x-forwarded-for");
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.8" }))).toBe("203.0.113.8");
    expect(vi.mocked(console.warn)).not.toHaveBeenCalled();
  });

  it("development / tests keep the X-Forwarded-For default (next dev fills it with the socket address)", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(clientKey(req({ "x-forwarded-for": "::ffff:127.0.0.1" }))).toBe("127.0.0.1");
  });
});

describe("local E2E profile: next start, NODE_ENV=production, no CLIENT_IP_HEADER, RATE_LIMIT_SCALE=50, all from localhost", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RATE_LIMIT_SCALE", "50");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  // next start adds the socket address as X-Forwarded-For; with the fail-safe it is ignored → cookie identities
  const loopback = (i: number, cookie?: string) => req({ "x-forwarded-for": i % 2 ? "::1" : "::ffff:127.0.0.1", ...(cookie ? { cookie } : {}) });

  it("one browser context (keeps its magarit_rl cookie): ~30 leads and ~200 chat turns pass", async () => {
    const first = clientIdentity(loopback(0));
    if (first.source !== "anonymous") throw new Error("unreachable");
    const cookie = `${RL_SESSION_COOKIE}=${first.cookieValue}`;
    const out = [];
    for (let i = 0; i < 30; i++) {
      const r = loopback(i, cookie);
      out.push(await guard(r, "leads", 5, 600_000, { globalLimit: 100, charge: "on-commit" }), chargeGlobal(r));
    }
    for (let i = 0; i < 200; i++) {
      const r = loopback(i, cookie);
      out.push(await guard(r, "chat", 30, 60_000, { globalLimit: 600, charge: "on-commit" }), chargeGlobal(r));
    }
    expect(out.every((r) => r === null)).toBe(true);
  });

  it("cookieless API calls (fresh key each) stay far below the ×50 global ceilings, even if every one is valid", async () => {
    const out = [];
    for (let i = 0; i < 30; i++) {
      const r = loopback(i);
      out.push(await guard(r, "leads", 5, 600_000, { globalLimit: 100, charge: "on-commit" }), chargeGlobal(r));
    }
    for (let i = 0; i < 200; i++) {
      const r = loopback(i);
      out.push(await guard(r, "chat", 30, 60_000, { globalLimit: 600, charge: "on-commit" }), chargeGlobal(r));
    }
    expect(out.every((r) => r === null)).toBe(true);
    expect(hitCount("leads:*", { global: true })).toBe(30); // charged, and far below 100 × 50
    expect(hitCount("chat:*", { global: true })).toBe(200); // far below 600 × 50
  });
});

describe("production without a trusted IP (S2): per-browser cookie, never one shared bucket", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("gives each cookieless request its own fresh session (to be issued as a signed cookie)", () => {
    const a = clientIdentity(req({}));
    const b = clientIdentity(req({}));
    expect(a.source).toBe("anonymous");
    expect(a.key).not.toBe("local");
    expect(a.key).not.toBe(b.key);
    if (a.source !== "anonymous") throw new Error("unreachable");
    expect(a.cookieValue).toMatch(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$/);
  });

  it("memoizes the identity per request (one session id for guard + audit hash)", () => {
    const r = req({});
    expect(clientKey(r)).toBe(clientKey(r));
  });

  it("a returned, correctly signed cookie becomes a stable per-browser key; a forged one is ignored", () => {
    const first = clientIdentity(req({}));
    if (first.source !== "anonymous") throw new Error("unreachable");
    const cookie = `${RL_SESSION_COOKIE}=${first.cookieValue}`;
    const again = clientIdentity(req({ cookie }));
    expect(again).toEqual({ source: "session", key: first.key });
    expect(clientIdentity(req({ cookie })).key).toBe(first.key);
    const forged = clientIdentity(req({ cookie: `${RL_SESSION_COOKIE}=${first.cookieValue.slice(0, 23)}${"A".repeat(22)}` }));
    expect(forged.source).toBe("anonymous");
  });

  it("warns once when CLIENT_IP_HEADER / TRUSTED_PROXY_HOPS are unset (the fail-safe), with no per-request noise", () => {
    const warn = vi.mocked(console.warn);
    for (let i = 0; i < 5; i++) clientKey(req({}));
    const msgs = warn.mock.calls.map((c) => String(c[0]));
    expect(msgs.filter((m) => m.includes("CLIENT_IP_HEADER / TRUSTED_PROXY_HOPS are not set"))).toHaveLength(1);
    expect(msgs).toHaveLength(1);
  });

  it("warns once when a header IS configured but requests arrive without it (proxy bypassed / misconfigured)", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    for (let i = 0; i < 5; i++) expect(clientIdentity(req({})).source).toBe("anonymous");
    const msgs = vi.mocked(console.warn).mock.calls.map((c) => String(c[0]));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/no usable client IP in the configured header \(CLIENT_IP_HEADER=x-real-ip\)/);
  });

  it("CLIENT_IP_HEADER=none: the cookie fallback is the intended mode — no warning", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "none");
    for (let i = 0; i < 5; i++) clientKey(req({ "x-forwarded-for": "203.0.113.5" }));
    expect(vi.mocked(console.warn)).not.toHaveBeenCalled();
  });

  it("no config warning when the deployment configured its header", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "x-vercel-forwarded-for");
    clientKey(req({ "x-vercel-forwarded-for": "203.0.113.70" }));
    expect(vi.mocked(console.warn)).not.toHaveBeenCalled();
  });

  it("a browser keeping its cookie is limited per session; other browsers are unaffected", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    const first = clientIdentity(req({}));
    if (first.source !== "anonymous") throw new Error("unreachable");
    const cookie = `${RL_SESSION_COOKIE}=${first.cookieValue}`;
    const mine = [];
    for (let i = 0; i < 6; i++) mine.push(await guard(req({ cookie }), "leads", 5, 600_000));
    expect(mine.slice(0, 5).every((r) => r === null)).toBe(true);
    expect(mine[5]?.status).toBe(429);
    expect(await guard(req({}), "leads", 5, 600_000)).toBeNull(); // a different (new) browser
  });

  it("clients that drop the cookie are held by the route's global ceiling (charged per valid request)", async () => {
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    const out = [];
    for (let i = 0; i < 120; i++) {
      const r = req({});
      out.push((await guard(r, "leads", 5, 600_000, { charge: "on-commit" })) ?? chargeGlobal(r));
    }
    expect(out.filter((r) => r === null)).toHaveLength(100);
    expect(out.filter((r) => r?.status === 429)).toHaveLength(20);
  });
});
