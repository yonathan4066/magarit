import { describe, expect, it } from "vitest";
import { displayIsraeliPhone, leadInputSchema, normalizeIsraeliPhone, projectSummaryLines, salesSummary, scoreLead, spamVerdict } from "@/lib/server/lead-rules";
import type { ProjectSpec } from "@/lib/agent/types";

const project = (p: Partial<ProjectSpec> = {}): ProjectSpec => ({ id: "p1234567890", createdAt: "", updatedAt: "", journey: "store-sign", stage: "summary", attachments: [], ...p });

describe("Israeli phone validation", () => {
  it.each([
    ["050-1234567", "+972501234567"],
    ["0501234567", "+972501234567"],
    ["+972 50 123 4567", "+972501234567"],
    ["972-52-1234567", "+972521234567"],
    ["03-1234567", "+97231234567"],
    ["(08) 123-4567", "+97281234567"],
    ["077-1234567", "+972771234567"],
    ["1-800-123-456", "+9721800123456"],
  ])("%s → %s", (input, out) => expect(normalizeIsraeliPhone(input)).toBe(out));
  it.each(["12345", "050-123456", "05012345678", "+1 212 555 0100", "070-1234567", "abc", "06-1234567", "0050-1234567"])("rejects %s", (x) => expect(normalizeIsraeliPhone(x)).toBeNull());
  it("formats for display", () => {
    expect(displayIsraeliPhone("+972505365460")).toBe("050-5365460");
    expect(displayIsraeliPhone("+97231234567")).toBe("03-1234567");
  });
});

describe("lead schema", () => {
  // startedAt is required (S3): LeadForm always sends the time the form was rendered
  const base = { kind: "quote", name: "דנה כהן", phone: "050-1234567", email: "dana@example.com", startedAt: 1 };
  it("accepts a valid quote", () => expect(leadInputSchema.safeParse(base).success).toBe(true));
  it("email is optional for quotes (phone is the contact); message is required for plain contact", () => {
    expect(leadInputSchema.safeParse({ ...base, email: "" }).success).toBe(true);
    expect(leadInputSchema.safeParse({ kind: "quote", name: "דנה כהן", phone: "050-1234567", startedAt: 1 }).success).toBe(true);
    const c = leadInputSchema.safeParse({ kind: "contact", name: "דנה", phone: "0501234567", startedAt: 1 });
    expect(c.success).toBe(false);
    expect(leadInputSchema.safeParse({ kind: "contact", name: "דנה", phone: "0501234567", message: "שלט לחנות", startedAt: 1 }).success).toBe(true);
  });
  it("returns Hebrew field errors", () => {
    const r = leadInputSchema.safeParse({ ...base, name: "x", phone: "123", email: "bad" });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["name", "phone", "email"]));
    expect(r.error!.issues.find((i) => i.path[0] === "phone")!.message).toMatch(/טלפון/);
  });
  it("rejects markup in names and bad utm keys", () => {
    expect(leadInputSchema.safeParse({ ...base, name: "<script>" }).success).toBe(false);
    expect(leadInputSchema.safeParse({ ...base, utm: { "bad key!": "x" } }).success).toBe(false);
  });
});

describe("anti-spam", () => {
  it("honeypot and min fill time", () => {
    const now = 1_000_000_000;
    expect(spamVerdict({ website: "http://spam" }, now)).toBe("honeypot");
    expect(spamVerdict({ startedAt: now - 500 }, now)).toBe("too-fast");
    expect(spamVerdict({ startedAt: now - 10_000 }, now)).toBe("ok");
    expect(spamVerdict({}, now)).toBe("ok");
  });
});

describe("lead scoring", () => {
  it("cold for a bare contact", () => {
    const s = scoreLead({ kind: "contact", message: "שאלה" }, null);
    expect(s.tier).toBe("cold");
    expect(s.needsHuman).toBe(false);
  });
  it("hot + needsHuman for a multi-branch measured project", () => {
    const s = scoreLead({ kind: "quote", company: "רשת" }, project({ text: "קפה", widthCm: 300, heightCm: 80, style: "channel-letters", quantity: 12, branches: 12, orderRoute: "measure", attachments: [{ id: "a", kind: "logo", name: "l", mime: "image/png", size: 1, url: "/api/uploads/a" }] }));
    expect(s.tier).toBe("hot");
    expect(s.score).toBeLessThanOrEqual(100);
    expect(s.needsHuman).toBe(true);
    expect(s.reasons.join(" ")).toMatch(/סניפים/);
  });
  it("warm for a complete single-shop quote", () => {
    const s = scoreLead({ kind: "quote" }, project({ text: "קפה", widthCm: 200, heightCm: 60, style: "lightbox", quantity: 1 }));
    expect(s.tier).toBe("warm");
  });
  it("quote without spec needs a human call", () => expect(scoreLead({ kind: "quote" }, null).needsHuman).toBe(true));
});

describe("sales summary", () => {
  it("summarises only facts present in the spec, in Hebrew", () => {
    const p = project({ text: "קפה רוטשילד", widthCm: 300, heightCm: 80, style: "halo-letters", lighting: "halo", colorTemperatureK: 3000, installation: { needed: true, surface: "בלוק", heightM: 4 } });
    const lines = projectSummaryLines(p);
    const map = Object.fromEntries(lines.map((l) => [l.label, l.value]));
    expect(map["מידות"]).toBe("300 × 80 ס״מ");
    expect(map["סגנון"]).toMatch(/Halo/);
    expect(map["התקנה"]).toMatch(/בלוק/);
    expect(map["כמות"]).toBeUndefined();
    const text = salesSummary({ kind: "quote", name: "דנה" }, "+972501234567", "d@e.co", p, scoreLead({ kind: "quote" }, p));
    expect(text).toMatch(/^בקשת הצעת מחיר · ציון/);
    expect(text).toContain("050-1234567");
    expect(text).toContain("«קפה רוטשילד»");
  });
});
