import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** S6: ids that are Object.prototype member names (valid per ID_RE) must behave like any unknown id → 404, never 500. */

const dir = mkdtempSync(path.join(os.tmpdir(), "magarit-s6-"));
beforeAll(() => vi.stubEnv("DATA_DIR", dir));
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const PROTO_IDS = ["constructor", "hasOwnProperty", "__defineGetter__", "__lookupSetter__", "propertyIsEnumerable", "isPrototypeOf", "toLocaleString"];

describe("store collection", () => {
  it("get / update / remove only see own records", async () => {
    const { collection } = await import("@/lib/server/store");
    const c = collection<{ id: string; v: number }>("s6-things");
    await c.put({ id: "realRecord01", v: 1 });
    for (const id of PROTO_IDS) {
      expect(await c.get(id)).toBeUndefined();
      expect(await c.remove(id)).toBe(false);
    }
    let seen: unknown = "unset";
    await c.update("constructor", (prev) => {
      seen = prev;
      return { id: "constructor", v: 2 };
    });
    expect(seen).toBeUndefined();
    expect(await c.get("constructor")).toEqual({ id: "constructor", v: 2 }); // stored as an ordinary own key
    expect(await c.get("realRecord01")).toEqual({ id: "realRecord01", v: 1 });
  });

  it("a stored '__proto__' key cannot pollute or shadow anything", async () => {
    const { collection } = await import("@/lib/server/store");
    const file = path.join(dir, "s6-poison.json");
    writeFileSync(file, '{"__proto__":{"id":"__proto__","polluted":true},"okRecord0001":{"id":"okRecord0001"}}');
    const c = collection<{ id: string; polluted?: boolean }>("s6-poison");
    expect(await c.get("okRecord0001")).toEqual({ id: "okRecord0001" });
    expect((await c.all()).map((r) => r.id).sort()).toEqual(["__proto__", "okRecord0001"]);
    await c.put({ id: "another0001" });
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    expect(JSON.parse(readFileSync(file, "utf8")).okRecord0001).toEqual({ id: "okRecord0001" });
  });
});

describe("handlers", () => {
  it.each(PROTO_IDS.filter((id) => id.length >= 10))("GET /api/projects/%s → 404 (not 500)", async (id) => {
    const { GET } = await import("@/app/api/projects/[id]/route");
    const res = await GET(new Request(`http://localhost:3000/api/projects/${id}`, { headers: { "x-forwarded-for": "198.51.100.66" } }), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(404);
    expect((await res.json()).ok).toBe(false);
  });

  it("DELETE /api/projects/constructor → 404", async () => {
    const { DELETE } = await import("@/app/api/projects/[id]/route");
    const res = await DELETE(new Request("http://localhost:3000/api/projects/constructor", { method: "DELETE", headers: { "x-forwarded-for": "198.51.100.67", "x-share-token": "x" } }), {
      params: Promise.resolve({ id: "constructor" }),
    });
    expect(res.status).toBe(404);
  });

  it("POST /api/payments {projectId:'constructor'} → 404", async () => {
    const { POST } = await import("@/app/api/payments/route");
    const res = await POST(new Request("http://localhost:3000/api/payments", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.68" }, body: JSON.stringify({ projectId: "constructor" }) }));
    expect(res.status).toBe(404);
  });

  it("getProject('hasOwnProperty') is null (used by the /project/[id] page)", async () => {
    const { getProject } = await import("@/lib/server/projects");
    expect(await getProject("hasOwnProperty")).toBeNull();
    expect(await getProject("constructor")).toBeNull();
  });
});
