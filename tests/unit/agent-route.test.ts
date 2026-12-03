import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let POST: (req: Request) => Promise<Response>;
const dir = mkdtempSync(path.join(os.tmpdir(), "magarit-chat-"));

beforeAll(async () => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("ANTHROPIC_API_KEY", ""); // local-rules mode — never calls the API in tests
  ({ POST } = await import("@/app/api/chat/route"));
});
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const project = { id: "p1", createdAt: "2026-12-03T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z", journey: "general", stage: "discover", attachments: [] };
const call = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost:3000/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.1", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("POST /api/chat", () => {
  it("returns a ChatResponse and logs ai-usage without message content", async () => {
    const res = await call({ sessionId: "route-s1", project, history: [], message: { text: "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח, כתוב 'סודי ביותר'" } });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.project.quantity).toBe(4);
    expect(json.engine.mode).toBe("local-rules");
    expect(json.usage).toBeUndefined();
    await new Promise((r) => setTimeout(r, 50));
    const logged = readFileSync(path.join(dir, "ai-usage.jsonl"), "utf8");
    expect(logged).toContain('"journey":"parking"');
    expect(logged).not.toContain("סודי ביותר");
    expect(logged).not.toContain("שלטים");
  });

  it("rejects cross-origin requests (403), invalid JSON (400) and invalid bodies (422) without stacks", async () => {
    expect((await call({}, { origin: "https://evil.example" })).status).toBe(403);
    expect((await call("{not json", { "x-forwarded-for": "10.0.0.2" })).status).toBe(400);
    const bad = await call({ sessionId: "", project: {}, history: "x" }, { "x-forwarded-for": "10.0.0.2" });
    expect(bad.status).toBe(422);
    expect(JSON.stringify(await bad.json())).not.toMatch(/at .*\.ts/);
  });

  it("rate-limits to 30 requests/minute per client with a Hebrew 429", async () => {
    const body = { sessionId: "route-rl", project, history: [] };
    let last: Response | undefined;
    for (let i = 0; i < 31; i++) last = await call(body, { "x-forwarded-for": "10.0.0.99" });
    expect(last!.status).toBe(429);
    const json = await last!.json();
    expect(json.error).toMatch(/נסו שוב/);
    expect(json.retryAfterSec).toBeGreaterThan(0);
  });
});
