import { describe, expect, it } from "vitest";
import { sanitizeFileName, sniff, svgIsSafe } from "@/lib/server/sniff";
import { checkPolicy, dimensionCheck, uploadWarnings, WARN_LOW_RES_PHOTO, WARN_VECTOR_LOGO } from "@/lib/server/upload-policy";

const b = (...xs: (number | string)[]) => {
  const out: number[] = [];
  for (const x of xs) if (typeof x === "string") for (const c of x) out.push(c.charCodeAt(0));
  else out.push(x);
  return new Uint8Array([...out, ...new Array(32).fill(0)]);
};
const txt = (s: string) => new TextEncoder().encode(s);

describe("magic-byte sniffing", () => {
  it("detects raster images", () => {
    expect(sniff(b(0xff, 0xd8, 0xff, 0xe0))).toEqual({ ok: true, type: "jpeg" });
    expect(sniff(b(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a))).toEqual({ ok: true, type: "png" });
    expect(sniff(b("RIFF", 0, 0, 0, 0, "WEBP"))).toEqual({ ok: true, type: "webp" });
    expect(sniff(b("GIF89a"))).toEqual({ ok: true, type: "gif" });
    expect(sniff(b(0, 0, 0, 0x18, "ftypheic", 0, 0, 0, 0, "mif1heic"))).toEqual({ ok: true, type: "heic" });
  });
  it("distinguishes ISO-BMFF audio (m4a) from HEIC", () => {
    expect(sniff(b(0, 0, 0, 0x18, "ftypM4A ", 0, 0, 0, 0, "isom"))).toEqual({ ok: true, type: "mp4-audio" });
  });
  it("detects documents and vectors; uses extension only to name Illustrator", () => {
    expect(sniff(txt("%PDF-1.7\n..."), "brand.pdf")).toEqual({ ok: true, type: "pdf" });
    expect(sniff(txt("%PDF-1.5\n..."), "logo.ai")).toEqual({ ok: true, type: "ai" });
    expect(sniff(txt("%!PS-Adobe-3.0 EPSF-3.0"), "logo.eps")).toEqual({ ok: true, type: "eps" });
    expect(sniff(txt('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>'))).toEqual({ ok: true, type: "svg" });
  });
  it("detects voice formats", () => {
    expect(sniff(b(0x1a, 0x45, 0xdf, 0xa3))).toEqual({ ok: true, type: "webm" });
    expect(sniff(b("OggS"))).toEqual({ ok: true, type: "ogg" });
    expect(sniff(b("ID3", 4))).toEqual({ ok: true, type: "mp3" });
    expect(sniff(b("RIFF", 0, 0, 0, 0, "WAVE"))).toEqual({ ok: true, type: "wav" });
  });
  it("rejects executables, archives, scripts and HTML even with an image extension", () => {
    expect(sniff(b("MZ", 0x90), "photo.jpg")).toEqual({ ok: false, reason: "executable" });
    expect(sniff(b(0x7f, "ELF"), "x.png")).toEqual({ ok: false, reason: "executable" });
    expect(sniff(b("PK", 3, 4), "x.pdf")).toEqual({ ok: false, reason: "archive" });
    expect(sniff(b(0x1f, 0x8b, 8))).toEqual({ ok: false, reason: "archive" });
    expect(sniff(txt("#!/bin/sh\nrm -rf /"))).toEqual({ ok: false, reason: "script" });
    expect(sniff(txt("<!doctype html><html><body>hi</body></html>"), "x.svg")).toEqual({ ok: false, reason: "html" });
    expect(sniff(txt("hello world plain text"))).toEqual({ ok: false, reason: "unknown" });
    expect(sniff(new Uint8Array([1, 2]))).toEqual({ ok: false, reason: "empty" });
  });
  it("does not treat an HTML page containing %PDF as a PDF", () => {
    expect(sniff(txt("<html><script>x</script>%PDF-1.4</html>")).ok).toBe(false);
  });
  it("blocks active SVG content", () => {
    expect(svgIsSafe('<svg><script>alert(1)</script></svg>')).toBe(false);
    expect(svgIsSafe('<svg onload="alert(1)"></svg>')).toBe(false);
    expect(svgIsSafe('<svg><a href="javascript:alert(1)">x</a></svg>')).toBe(false);
    expect(svgIsSafe('<!DOCTYPE svg [<!ENTITY a "aaaa">]><svg>&a;</svg>')).toBe(false);
    expect(svgIsSafe("<svg><foreignObject><div/></foreignObject></svg>")).toBe(false);
    expect(svgIsSafe('<svg viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#000"/></svg>')).toBe(true);
    expect(sniff(txt('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"/>'))).toEqual({ ok: false, reason: "svg-unsafe" });
  });
  it("sanitizes file names (traversal, bidi spoofing, control chars)", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("_.._etc_passwd");
    expect(sanitizeFileName("photo‮gpj.exe")).toBe("photogpj.exe");
    expect(sanitizeFileName("  לוגו  חדש.png ")).toBe("לוגו חדש.png");
    expect(sanitizeFileName("", "png")).toBe("file.png");
    expect(sanitizeFileName("a".repeat(500)).length).toBe(120);
  });
});

describe("upload policy", () => {
  it("enforces kind ↔ type allowlist", () => {
    expect(checkPolicy("storefront-photo", "jpeg", 1000).ok).toBe(true);
    expect(checkPolicy("storefront-photo", "pdf", 1000).ok).toBe(false);
    expect(checkPolicy("voice-note", "png", 1000).ok).toBe(false);
    expect(checkPolicy("voice-note", "webm", 1000).ok).toBe(true);
    expect(checkPolicy("logo", "svg", 1000).ok).toBe(true);
    expect(checkPolicy("logo", "mp3", 1000).ok).toBe(false);
  });
  it("enforces size caps (15MB, voice 10MB, svg 3MB)", () => {
    expect(checkPolicy("design-file", "pdf", 15 * 1024 * 1024).ok).toBe(true);
    const big = checkPolicy("design-file", "pdf", 15 * 1024 * 1024 + 1);
    expect(big.ok).toBe(false);
    if (!big.ok) expect(big.status).toBe(413);
    expect(checkPolicy("voice-note", "webm", 11 * 1024 * 1024).ok).toBe(false);
    expect(checkPolicy("logo", "svg", 4 * 1024 * 1024).ok).toBe(false);
  });
  it("guards against decompression bombs", () => {
    expect(dimensionCheck(4000, 3000).ok).toBe(true);
    expect(dimensionCheck(30_000, 10).ok).toBe(false);
    expect(dimensionCheck(15_000, 15_000).ok).toBe(false);
  });
  it("emits Hebrew resolution warnings", () => {
    expect(uploadWarnings("storefront-photo", "jpeg", 800, 600)).toContain(WARN_LOW_RES_PHOTO);
    expect(uploadWarnings("storefront-photo", "jpeg", 4000, 3000)).toEqual([]);
    expect(uploadWarnings("logo", "png", 400, 200)).toContain(WARN_VECTOR_LOGO);
    expect(uploadWarnings("logo", "png", 2400, 1200)).toEqual([]);
  });
});
