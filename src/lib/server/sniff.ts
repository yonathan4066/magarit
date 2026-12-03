/**
 * File-type detection by MAGIC BYTES (never by extension or client-declared MIME).
 * Pure & dependency-free → unit tested in tests/unit/platform-uploads.test.ts.
 */

export type SniffedType =
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "heic"
  | "avif"
  | "pdf"
  | "ai" // Illustrator (PDF-compatible .ai or legacy PostScript .ai, decided by extension when content is ambiguous)
  | "eps"
  | "svg"
  | "webm"
  | "ogg"
  | "mp4-audio"
  | "mp3"
  | "wav";

export type RejectReason = "executable" | "archive" | "html" | "script" | "unknown" | "svg-unsafe" | "empty";

export type SniffResult = { ok: true; type: SniffedType } | { ok: false; reason: RejectReason };

export const TYPE_INFO: Record<SniffedType, { mime: string; ext: string; group: "raster" | "vector" | "document" | "audio" }> = {
  jpeg: { mime: "image/jpeg", ext: "jpg", group: "raster" },
  png: { mime: "image/png", ext: "png", group: "raster" },
  webp: { mime: "image/webp", ext: "webp", group: "raster" },
  gif: { mime: "image/gif", ext: "gif", group: "raster" },
  heic: { mime: "image/heic", ext: "heic", group: "raster" },
  avif: { mime: "image/avif", ext: "avif", group: "raster" },
  pdf: { mime: "application/pdf", ext: "pdf", group: "document" },
  ai: { mime: "application/illustrator", ext: "ai", group: "vector" },
  eps: { mime: "application/postscript", ext: "eps", group: "vector" },
  svg: { mime: "image/svg+xml", ext: "svg", group: "vector" },
  webm: { mime: "audio/webm", ext: "webm", group: "audio" },
  ogg: { mime: "audio/ogg", ext: "ogg", group: "audio" },
  "mp4-audio": { mime: "audio/mp4", ext: "m4a", group: "audio" },
  mp3: { mime: "audio/mpeg", ext: "mp3", group: "audio" },
  wav: { mime: "audio/wav", ext: "wav", group: "audio" },
};

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);
const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));

const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);
const AVIF_BRANDS = new Set(["avif", "avis"]);

/** Detects dangerous signatures first — these are rejected regardless of anything else. */
function dangerous(b: Uint8Array): RejectReason | null {
  if (startsWith(b, [0x4d, 0x5a])) return "executable"; // MZ — PE/DOS
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return "executable"; // ELF
  if (startsWith(b, [0xfe, 0xed, 0xfa, 0xce]) || startsWith(b, [0xfe, 0xed, 0xfa, 0xcf]) || startsWith(b, [0xcf, 0xfa, 0xed, 0xfe]) || startsWith(b, [0xce, 0xfa, 0xed, 0xfe]) || startsWith(b, [0xca, 0xfe, 0xba, 0xbe]))
    return "executable"; // Mach-O / Java class
  if (startsWith(b, [0x23, 0x21])) return "script"; // #!
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06]) || startsWith(b, [0x50, 0x4b, 0x07, 0x08])) return "archive"; // zip/docx/jar
  if (startsWith(b, [0x1f, 0x8b])) return "archive"; // gzip
  if (startsWith(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return "archive"; // 7z
  if (startsWith(b, [0x52, 0x61, 0x72, 0x21])) return "archive"; // RAR
  if (startsWith(b, [0x42, 0x5a, 0x68])) return "archive"; // bzip2
  if (startsWith(b, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return "archive"; // xz
  return null;
}

function textHead(b: Uint8Array, max = 4096): string {
  let s = new TextDecoder("utf-8", { fatal: false }).decode(b.subarray(0, max));
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return s;
}

/** Strip XML prolog, comments and whitespace to find the root element. */
function rootElement(head: string): string {
  let s = head.trimStart();
  for (let i = 0; i < 20; i++) {
    if (s.startsWith("<?")) s = s.slice(s.indexOf("?>") + 2 || s.length).trimStart();
    else if (s.startsWith("<!--")) {
      const end = s.indexOf("-->");
      s = end < 0 ? "" : s.slice(end + 3).trimStart();
    } else if (/^<!doctype/i.test(s)) {
      const end = s.indexOf(">");
      s = end < 0 ? "" : s.slice(end + 1).trimStart();
    } else break;
  }
  return s;
}

/**
 * Validate SVG content (entire text). SVGs are served with a sandboxing CSP anyway; this is defence in depth:
 * no scripts, no event handlers, no javascript: URLs, no external entities / DTD (billion-laughs / XXE), no foreignObject.
 */
export function svgIsSafe(text: string): boolean {
  const t = text.toLowerCase();
  if (/<!entity/.test(t)) return false;
  if (/<!doctype[^>]*\[/.test(t)) return false; // internal DTD subset
  if (/<script[\s>/]/.test(t)) return false;
  if (/<foreignobject[\s>/]/.test(t)) return false;
  if (/\son[a-z]+\s*=/.test(t)) return false;
  if (/(?:href|src)\s*=\s*["']?\s*(?:javascript|data:text\/html|vbscript):/.test(t)) return false;
  if (/javascript:/.test(t)) return false;
  if (/<iframe|<embed|<object/.test(t)) return false;
  // Attribute values are entity-decoded by the XML parser, and URL parsers drop tabs/newlines inside a scheme:
  // `href="&#106;avascript&#58;…"` or `href="java&#x9;script:…"` must be caught too.
  const flat = decodeXmlEntities(t).replace(/[\u0000-\u0020\u007f]+/g, "");
  if (/javascript:|vbscript:|data:text\/html/.test(flat)) return false;
  return true;
}

/** Decode numeric (&#106; &#x6a;) and the few named entities that matter for URL schemes. */
function decodeXmlEntities(s: string): string {
  const cp = (n: number) => (Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
  return s
    .replace(/&#x0*([0-9a-f]{1,6});?/g, (_, h: string) => cp(parseInt(h, 16)))
    .replace(/&#0*([0-9]{1,7});?/g, (_, d: string) => cp(parseInt(d, 10)))
    .replace(/&(colon|tab|newline|lpar|rpar|sol|period);/g, (_, n: string) => ({ colon: ":", tab: "\t", newline: "\n", lpar: "(", rpar: ")", sol: "/", period: "." })[n] ?? "");
}

/**
 * Sniff a buffer. `fileName` is used ONLY to disambiguate Illustrator vs PDF/EPS (same container formats).
 * For SVG, the full buffer is scanned for unsafe constructs.
 */
export function sniff(buf: Uint8Array, fileName = ""): SniffResult {
  if (!buf || buf.length < 4) return { ok: false, reason: "empty" };
  const danger = dangerous(buf);
  if (danger) return { ok: false, reason: danger };
  const ext = fileName.toLowerCase().split(".").pop() ?? "";

  // Raster images
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { ok: true, type: "jpeg" };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ok: true, type: "png" };
  if (ascii(buf, 0, 6) === "GIF87a" || ascii(buf, 0, 6) === "GIF89a") return { ok: true, type: "gif" };
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WEBP") return { ok: true, type: "webp" };
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WAVE") return { ok: true, type: "wav" };

  // ISO-BMFF (HEIC/AVIF images vs MP4/M4A audio)
  if (buf.length >= 12 && ascii(buf, 4, 4) === "ftyp") {
    const major = ascii(buf, 8, 4);
    const boxSize = Math.min(((buf[0] << 24) | (buf[1] << 16) | (buf[2] << 8) | buf[3]) >>> 0, 64, buf.length);
    const brands = [major];
    for (let o = 16; o + 4 <= boxSize; o += 4) brands.push(ascii(buf, o, 4));
    if (brands.some((x) => AVIF_BRANDS.has(x))) return { ok: true, type: "avif" };
    if (brands.some((x) => HEIF_BRANDS.has(x))) return { ok: true, type: "heic" };
    return { ok: true, type: "mp4-audio" }; // M4A / MP4 (Safari MediaRecorder) — allowed only for voice notes
  }

  // Documents / vector
  const head = ascii(buf, 0, Math.min(buf.length, 1024));
  const pdfAt = head.indexOf("%PDF-");
  if (pdfAt === 0 || (pdfAt > 0 && !/<[a-z!]/i.test(head.slice(0, pdfAt)))) return { ok: true, type: ext === "ai" ? "ai" : "pdf" };
  if (startsWith(buf, [0xc5, 0xd0, 0xd3, 0xc6])) return { ok: true, type: "eps" }; // DOS EPS binary header
  if (head.startsWith("%!PS")) return { ok: true, type: ext === "ai" ? "ai" : "eps" };

  // Audio
  if (startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3])) return { ok: true, type: "webm" }; // EBML (WebM/Matroska)
  if (ascii(buf, 0, 4) === "OggS") return { ok: true, type: "ogg" };
  if (ascii(buf, 0, 3) === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x06) !== 0)) return { ok: true, type: "mp3" };

  // Text formats: only SVG is allowed. HTML / XML that is not SVG → rejected.
  const text = textHead(buf);
  const root = rootElement(text).toLowerCase();
  if (root.startsWith("<svg")) {
    const full = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    return svgIsSafe(full) ? { ok: true, type: "svg" } : { ok: false, reason: "svg-unsafe" };
  }
  if (/<(html|head|body|script|iframe)[\s>]/i.test(text) || /^<!doctype html/i.test(text.trimStart())) return { ok: false, reason: "html" };
  return { ok: false, reason: "unknown" };
}

/** Sanitize a user-supplied filename for display/metadata (never used as a path). */
export function sanitizeFileName(name: string, fallbackExt = ""): string {
  const base = (name || "")
    .normalize("NFC")
    .replace(/[\\/]/g, "_")
    // control chars, bidi overrides (RLO spoofing like "gpj.exe"), and reserved chars
    .replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩<>:"|?*]/g, "")
    .replace(/^\.+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (base) return base;
  return fallbackExt ? `file.${fallbackExt}` : "file";
}
