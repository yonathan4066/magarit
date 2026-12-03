import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * N1: the admin form routes must never buffer an unbounded body (`req.formData()` did): they stream at most a few KB
 * of urlencoded form and stop as soon as the cap is crossed.
 */

// isAdmin() reads the session cookie through next/headers — give it a valid admin session for the status route
const jar = vi.hoisted(() => ({ session: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "magarit_admin" && jar.session ? { name, value: jar.session } : undefined), set: () => undefined }),
}));

function meteredBody(totalBytes: number, chunkBytes = 64 * 1024) {
  const chunk = new Uint8Array(chunkBytes).fill(0x41); // "AAAA…" — a valid urlencoded key, like the review's repro
  const meter = { pulled: 0 };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(ctrl) {
        if (meter.pulled >= totalBytes) return ctrl.close();
        meter.pulled += chunk.byteLength;
        ctrl.enqueue(chunk);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, meter };
}

const formPost = (url: string, body: BodyInit, headers: Record<string, string> = {}) =>
  new Request(url, { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, duplex: "half" } as RequestInit & { duplex: "half" });

const dir = mkdtempSync(path.join(os.tmpdir(), "magarit-n1-"));
beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("ADMIN_PASSWORD", "correct horse battery");
  vi.stubEnv("RESEND_API_KEY", "");
});
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => (await import("@/lib/server/rate-limit")).__resetRateLimitsForTests());

describe("POST /admin/api/login body cap (N1)", () => {
  it("answers 413 for a 300 MB chunked body after reading only ~4 KB", async () => {
    const { POST } = await import("@/app/admin/api/login/route");
    const { stream, meter } = meteredBody(300 * 1024 * 1024);
    const res = await POST(formPost("http://localhost:3000/admin/api/login", stream, { "x-forwarded-for": "198.51.100.10" }));
    expect(res.status).toBe(413);
    expect(meter.pulled).toBeLessThanOrEqual(128 * 1024); // one or two 64 KB chunks, never the body
  });

  it("rejects a declared Content-Length over the cap without reading the body", async () => {
    const { POST } = await import("@/app/admin/api/login/route");
    const { stream, meter } = meteredBody(10_000);
    const res = await POST(formPost("http://localhost:3000/admin/api/login", stream, { "x-forwarded-for": "198.51.100.11", "content-length": "999999" }));
    expect(res.status).toBe(413);
    expect(meter.pulled).toBe(0);
  });

  it("does not read multipart (or any non-urlencoded) bodies at all", async () => {
    const { POST } = await import("@/app/admin/api/login/route");
    const { stream, meter } = meteredBody(50 * 1024 * 1024);
    const res = await POST(formPost("http://localhost:3000/admin/api/login", stream, { "x-forwarded-for": "198.51.100.12", "content-type": "multipart/form-data; boundary=x" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/login?e=1");
    expect(meter.pulled).toBe(0);
  });

  it("still logs in with the real (urlencoded, ≤ 4 KB) form — UTF-8 passwords included", async () => {
    const { POST } = await import("@/app/admin/api/login/route");
    const ok = await POST(formPost("http://localhost:3000/admin/api/login", "password=correct+horse+battery", { "x-forwarded-for": "198.51.100.13" }));
    expect(ok.headers.get("location")).toBe("/admin");
    vi.stubEnv("ADMIN_PASSWORD", "סיסמה ארוכה מאוד מאוד");
    const he = await POST(formPost("http://localhost:3000/admin/api/login", new URLSearchParams({ password: "סיסמה ארוכה מאוד מאוד" }).toString(), { "x-forwarded-for": "198.51.100.14" }));
    expect(he.headers.get("location")).toBe("/admin");
    vi.stubEnv("ADMIN_PASSWORD", "correct horse battery");
    // a max-length (200 chars) Hebrew password is ~2.4 KB urlencoded: under the cap
    expect(new URLSearchParams({ password: "ש".repeat(200) }).toString().length).toBeLessThan(4096);
  });
});

describe("POST /admin/api/leads/:id/status body cap (N1)", () => {
  it("answers 413 for an oversized chunked body (authenticated admin) after reading only ~1 KB", async () => {
    const { createSessionValue } = await import("@/lib/server/admin-auth");
    jar.session = createSessionValue()!;
    const { POST } = await import("@/app/admin/api/leads/[id]/status/route");
    const { stream, meter } = meteredBody(300 * 1024 * 1024);
    const res = await POST(formPost("http://localhost:3000/admin/api/leads/abcdefghij12/status", stream), { params: Promise.resolve({ id: "abcdefghij12" }) });
    expect(res.status).toBe(413);
    expect(meter.pulled).toBeLessThanOrEqual(128 * 1024);
  });

  it("an unauthenticated request is refused before the body is touched", async () => {
    jar.session = "";
    const { POST } = await import("@/app/admin/api/leads/[id]/status/route");
    const { stream, meter } = meteredBody(10 * 1024 * 1024);
    const res = await POST(formPost("http://localhost:3000/admin/api/leads/abcdefghij12/status", stream), { params: Promise.resolve({ id: "abcdefghij12" }) });
    expect(res.status).toBe(403);
    expect(meter.pulled).toBe(0);
  });

  it("a small valid form still updates the lead status", async () => {
    const { createSessionValue } = await import("@/lib/server/admin-auth");
    jar.session = createSessionValue()!;
    const { leads } = await import("@/lib/server/leads");
    const now = new Date().toISOString();
    await leads.put({
      id: "statusLead0001",
      kind: "contact",
      createdAt: now,
      updatedAt: now,
      name: "דנה",
      phone: "+972501234567",
      consentMarketing: false,
      score: 0,
      tier: "cold",
      needsHuman: false,
      reasons: [],
      summary: "",
      delivery: { team: "mocked", customer: "skipped", provider: "mock", attempts: 1 },
      status: "new",
    });
    const { POST } = await import("@/app/admin/api/leads/[id]/status/route");
    const res = await POST(formPost("http://localhost:3000/admin/api/leads/statusLead0001/status", "status=contacted"), { params: Promise.resolve({ id: "statusLead0001" }) });
    expect(res.status).toBe(303);
    expect((await leads.get("statusLead0001"))!.status).toBe("contacted");
  });
});
