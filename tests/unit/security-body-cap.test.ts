import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { parseJson } from "@/lib/server/http";

/**
 * S1: parseJson must stream the body with a BYTE cap and answer 413 as soon as the cap is crossed — never buffer an
 * unbounded chunked body first.
 */

/** A chunked body (no Content-Length) that counts how many bytes the server actually pulled. */
function meteredBody(totalBytes: number, chunkBytes = 64 * 1024) {
  const chunk = new Uint8Array(chunkBytes).fill(0x41);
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

const post = (url: string, body: BodyInit, headers: Record<string, string> = {}) =>
  new Request(url, { method: "POST", body, headers: { "content-type": "application/json", ...headers }, duplex: "half" } as RequestInit & { duplex: "half" });

const schema = z.object({ a: z.string() });

describe("parseJson byte cap", () => {
  it("returns 413 for an oversized chunked body after reading only ~cap bytes (not the whole body)", async () => {
    const { stream, meter } = meteredBody(200 * 1024 * 1024); // 200 MB offered
    const [data, err] = await parseJson(post("http://localhost/api/events", stream), schema, 4_000);
    expect(data).toBeNull();
    expect(err!.status).toBe(413);
    expect((await err!.json()).error).toBe("הבקשה גדולה מדי");
    expect(meter.pulled).toBeLessThan(1024 * 1024); // stopped within a few 64 KB chunks
  });

  it("measures BYTES, not UTF-16 length (multi-byte text over the cap is rejected)", async () => {
    const hebrew = JSON.stringify({ a: "ש".repeat(3_000) }); // ~3 000 chars, ~6 000 bytes
    expect(hebrew.length).toBeLessThan(4_000);
    const [, err] = await parseJson(post("http://localhost/x", hebrew), schema, 4_000);
    expect(err!.status).toBe(413);
  });

  it("rejects a declared Content-Length over the cap without reading the body", async () => {
    const { stream, meter } = meteredBody(10_000);
    const r = post("http://localhost/x", stream, { "content-length": "999999" });
    const [, err] = await parseJson(r, schema, 4_000);
    expect(err!.status).toBe(413);
    expect(meter.pulled).toBe(0);
  });

  it("still parses valid bodies and keeps the 400 / 422 shapes", async () => {
    const [ok] = await parseJson(post("http://localhost/x", JSON.stringify({ a: "שלום" })), schema, 4_000);
    expect(ok).toEqual({ a: "שלום" });
    const [, bad] = await parseJson(post("http://localhost/x", "{not json"), schema, 4_000);
    expect(bad!.status).toBe(400);
    const [, badUtf8] = await parseJson(post("http://localhost/x", new Uint8Array([0x7b, 0xff, 0xfe, 0x7d])), schema, 4_000);
    expect(badUtf8!.status).toBe(400);
    const [, invalid] = await parseJson(post("http://localhost/x", JSON.stringify({ a: 1 })), schema, 4_000);
    expect(invalid!.status).toBe(422);
    expect((await invalid!.json()).issues[0].path).toBe("a");
  });
});

describe("every JSON route streams through the cap", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "magarit-s1-"));
  beforeAll(() => {
    vi.stubEnv("DATA_DIR", dir);
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  const routes: [string, string, number][] = [
    ["chat", "@/app/api/chat/route", 400_000],
    ["leads", "@/app/api/leads/route", 32_000],
    ["projects", "@/app/api/projects/route", 12_000_000],
    ["brand-scan", "@/app/api/brand-scan/route", 2_000],
    ["events", "@/app/api/events/route", 4_000],
    ["approvals", "@/app/api/approvals/route", 8_000],
    ["payments", "@/app/api/payments/route", 1_000],
  ];

  it.each(routes)("POST /api/%s → 413 without buffering the whole body", async (name, mod, cap) => {
    const { POST } = (await import(/* @vite-ignore */ mod)) as { POST: (r: Request) => Promise<Response> };
    const offered = cap + 64 * 1024 * 40; // cap + 2.5 MB
    const { stream, meter } = meteredBody(offered);
    const res = await POST(post(`http://localhost:3000/api/${name}`, stream, { "x-forwarded-for": `203.0.113.${routes.findIndex((r) => r[0] === name) + 1}` }));
    expect(res.status).toBe(413);
    expect(meter.pulled).toBeLessThan(cap + 1024 * 1024);
    expect(meter.pulled).toBeLessThan(offered);
  });
});
