import { describe, expect, it } from "vitest";
import { approvalHash, canonicalJson, specHash } from "@/lib/server/canonical";

const spec = { id: "abcdefghij12", journey: "store-sign", text: "קפה", widthCm: 300, heightCm: 80, attachments: [], updatedAt: "2026-01-01", stage: "summary" };

describe("approval hash", () => {
  it("canonical JSON is key-order independent", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
  it("is deterministic", () => {
    const input = { project: spec, version: "1", signedAt: "2026-12-03T10:00:00.000Z", signerName: "דנה כהן" };
    const h = approvalHash(input);
    expect(h).toMatch(/^[a-f0-9]{64}$/);
    expect(approvalHash({ ...input, project: { ...spec } })).toBe(h);
    expect(approvalHash({ ...input, signerName: "  דנה כהן " })).toBe(h);
  });
  it("changes with spec, version, time or signer", () => {
    const input = { project: spec, version: "1", signedAt: "2026-12-03T10:00:00.000Z", signerName: "דנה" };
    const h = approvalHash(input);
    expect(approvalHash({ ...input, project: { ...spec, widthCm: 301 } })).not.toBe(h);
    expect(approvalHash({ ...input, version: "2" })).not.toBe(h);
    expect(approvalHash({ ...input, signedAt: "2026-12-03T10:00:01.000Z" })).not.toBe(h);
    expect(approvalHash({ ...input, signerName: "רון" })).not.toBe(h);
  });
  it("ignores volatile bookkeeping fields", () => {
    expect(specHash({ ...spec, updatedAt: "2030-01-01", stage: "quote-requested", missing: ["x"] })).toBe(specHash(spec));
  });
});
