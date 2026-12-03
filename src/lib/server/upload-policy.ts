/**
 * Upload policy — which detected types are allowed per AttachmentKind, size caps, resolution warnings.
 * Pure (no I/O) → unit tested.
 */
import type { AttachmentKind } from "@/lib/agent/types";
import { TYPE_INFO, type RejectReason, type SniffedType } from "./sniff";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MAX_VOICE_BYTES = 10 * 1024 * 1024;
export const MAX_SVG_BYTES = 3 * 1024 * 1024;
/** decompression-bomb guard for rasters */
export const MAX_PIXELS = 100_000_000;
export const MAX_SIDE = 20_000;

export const ATTACHMENT_KINDS: AttachmentKind[] = ["storefront-photo", "site-photo", "logo", "brand-book", "design-file", "voice-note", "other"];

const RASTER: SniffedType[] = ["jpeg", "png", "webp", "gif", "heic", "avif"];
const VECTOR_DOCS: SniffedType[] = ["pdf", "ai", "eps", "svg"];
const AUDIO: SniffedType[] = ["webm", "ogg", "mp4-audio", "mp3", "wav"];

export const ALLOWED_BY_KIND: Record<AttachmentKind, SniffedType[]> = {
  "storefront-photo": RASTER,
  "site-photo": RASTER,
  logo: [...RASTER, ...VECTOR_DOCS],
  "brand-book": [...VECTOR_DOCS, ...RASTER],
  "design-file": [...VECTOR_DOCS, ...RASTER],
  "voice-note": AUDIO,
  other: [...RASTER, ...VECTOR_DOCS, ...AUDIO],
};

const KIND_HINT: Record<AttachmentKind, string> = {
  "storefront-photo": "לתמונת חזית יש להעלות תמונה (JPG, PNG, WEBP או HEIC).",
  "site-photo": "לתמונת אתר יש להעלות תמונה (JPG, PNG, WEBP או HEIC).",
  logo: "ללוגו אפשר להעלות AI, SVG, PDF, EPS או תמונה (PNG/JPG).",
  "brand-book": "לספר מותג אפשר להעלות PDF, AI, SVG או תמונה.",
  "design-file": "לקובץ עיצוב אפשר להעלות PDF, AI, EPS, SVG או תמונה.",
  "voice-note": "להקלטה קולית יש להעלות קובץ שמע (WEBM, OGG, M4A, MP3 או WAV).",
  other: "סוגי קבצים נתמכים: תמונות, PDF, AI, EPS, SVG וקובצי שמע.",
};

export function maxBytesFor(kind: AttachmentKind): number {
  return kind === "voice-note" ? MAX_VOICE_BYTES : MAX_UPLOAD_BYTES;
}

export function rejectMessage(reason: RejectReason): string {
  switch (reason) {
    case "empty":
      return "הקובץ ריק או פגום.";
    case "executable":
    case "script":
      return "סוג הקובץ חסום מטעמי אבטחה (קובץ הרצה).";
    case "archive":
      return "קובצי ארכיון (ZIP/RAR וכד׳) אינם נתמכים. העלו את הקבצים עצמם.";
    case "html":
      return "קובצי HTML אינם נתמכים.";
    case "svg-unsafe":
      return "קובץ ה-SVG מכיל רכיבים פעילים (סקריפט/קישורים) ונחסם. ייצאו אותו מחדש כ-SVG פשוט או כ-PDF.";
    default:
      return "סוג הקובץ אינו נתמך. העלו תמונה, PDF, AI, EPS, SVG או קובץ שמע.";
  }
}

export type PolicyCheck = { ok: true } | { ok: false; error: string; status: number };

export function checkPolicy(kind: AttachmentKind, type: SniffedType, size: number): PolicyCheck {
  if (!ALLOWED_BY_KIND[kind].includes(type)) return { ok: false, status: 415, error: `סוג הקובץ אינו מתאים. ${KIND_HINT[kind]}` };
  const max = type === "svg" ? MAX_SVG_BYTES : maxBytesFor(kind);
  if (size > max) return { ok: false, status: 413, error: `הקובץ גדול מדי (עד ${Math.round(max / 1024 / 1024)}MB).` };
  return { ok: true };
}

export function dimensionCheck(width?: number, height?: number): PolicyCheck {
  if (!width || !height) return { ok: true };
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    return { ok: false, status: 422, error: "מידות התמונה חריגות (מעל 100 מגה-פיקסל). הקטינו את התמונה ונסו שוב." };
  }
  return { ok: true };
}

export const WARN_LOW_RES_PHOTO = "תמונה ברזולוציה נמוכה — ההדמיה תהיה פחות מדויקת";
export const WARN_VECTOR_LOGO = "מומלץ קובץ וקטורי (AI/SVG/PDF) לייצור";
export const WARN_LOW_RES_PRINT = "רזולוציה נמוכה להדפסה — לייצור יידרש קובץ וקטורי או ברזולוציה גבוהה יותר";
export const WARN_HEIC = "קובץ HEIC (אייפון) — ייתכן שלא יוצג בכל הדפדפנים; הצוות יקבל את הקובץ המקורי";
export const WARN_POSTSCRIPT = "קובץ PostScript/Illustrator — תצוגה מקדימה אינה זמינה; הקובץ יועבר לבדיקת צוות הגרפיקה";
export const WARN_SVG_TEXT = "ודאו שהטקסט בקובץ הומר לקווים (Outlines) — אחרת הגופן עלול להשתנות בייצור";

/** Hebrew warnings for the customer (and the production team) — a lightweight preflight (E8). */
export function uploadWarnings(kind: AttachmentKind, type: SniffedType, width?: number, height?: number): string[] {
  const w: string[] = [];
  const group = TYPE_INFO[type].group;
  const longest = Math.max(width ?? 0, height ?? 0);
  if (group === "raster" && longest > 0) {
    if ((kind === "storefront-photo" || kind === "site-photo") && longest < 1200) w.push(WARN_LOW_RES_PHOTO);
    if (kind === "logo" && longest < 1000) w.push(WARN_VECTOR_LOGO);
    if ((kind === "design-file" || kind === "brand-book") && longest < 2000) w.push(WARN_LOW_RES_PRINT);
  }
  if (type === "heic") w.push(WARN_HEIC);
  if (type === "eps" || type === "ai") w.push(WARN_POSTSCRIPT);
  if (type === "svg" && (kind === "logo" || kind === "design-file")) w.push(WARN_SVG_TEXT);
  return w;
}
