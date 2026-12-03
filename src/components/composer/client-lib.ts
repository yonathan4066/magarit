"use client";

import type { Attachment, AttachmentKind } from "@/lib/agent/types";
import { track as baseTrack, type AnalyticsEventName, type AnalyticsProps } from "@/lib/analytics/track";

/* ─────────────── Handoff: hero composer → /studio ─────────────── */

export const HANDOFF_KEY = "magarit:handoff";

export interface Handoff {
  text: string;
  attachments?: Attachment[];
  /** user tapped the mic in a browser without live dictation → open the recorder in the studio */
  voice?: boolean;
  at: number;
}

export function writeHandoff(h: Omit<Handoff, "at">) {
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ ...h, at: Date.now() }));
  } catch {
    /* private mode / quota — the studio still opens, just without the prefill */
  }
}

export function readHandoff(): Handoff | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(HANDOFF_KEY);
    const h = JSON.parse(raw) as Handoff;
    // stale handoffs (>30 min) are ignored
    if (!h || typeof h.at !== "number" || Date.now() - h.at > 30 * 60_000) return null;
    return h;
  } catch {
    return null;
  }
}

/* ─────────────── Uploads ─────────────── */

export const ACCEPT_FILES =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,image/svg+xml,application/pdf,application/postscript,application/illustrator,.ai,.eps,.svg,.pdf,.heic";
export const MAX_FILE_MB = 15;

export function guessKind(file: File, fallback?: AttachmentKind): AttachmentKind {
  const n = file.name.toLowerCase();
  if (file.type.startsWith("audio/")) return "voice-note";
  if (/\.(ai|eps|svg|pdf)$/.test(n) || file.type === "application/pdf" || file.type.includes("postscript") || file.type === "image/svg+xml") return "design-file";
  if (fallback) return fallback;
  // camera-style photos (JPEG/HEIC/WEBP) from the composer are almost always the storefront / site
  if (/^image\/(jpe?g|heic|heif|webp)$/.test(file.type) || /\.(jpe?g|heic|heif|webp)$/.test(n)) return "storefront-photo";
  return "other";
}

export type UploadResult = { ok: true; attachment: Attachment } | { ok: false; error: string };

/** Upload one file via /api/uploads with progress (XHR, so we can show a real progress bar). */
export function uploadFile(file: File, kind: AttachmentKind, onProgress?: (pct: number) => void): Promise<UploadResult> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return Promise.resolve({ ok: false, error: `הקובץ גדול מ-${MAX_FILE_MB}MB. נסו קובץ קטן יותר או שלחו אותו לנציג.` });
  }
  return new Promise((resolve) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const body = (xhr.response ?? null) as { ok?: boolean; attachment?: Attachment; error?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.ok && body.attachment) resolve({ ok: true, attachment: body.attachment });
      else if (xhr.status === 429) resolve({ ok: false, error: "יותר מדי העלאות בזמן קצר. נסו שוב בעוד דקה." });
      else if (xhr.status === 413) resolve({ ok: false, error: "הקובץ גדול מדי להעלאה." });
      else if (xhr.status === 404) resolve({ ok: false, error: "שירות ההעלאה עדיין לא זמין. אפשר להמשיך בלי קובץ ולשלוח אותו לנציג." });
      else resolve({ ok: false, error: body?.error || "ההעלאה נכשלה. נסו שוב." });
    };
    xhr.onerror = () => resolve({ ok: false, error: "בעיית רשת — ההעלאה לא הושלמה. נסו שוב." });
    xhr.send(fd);
  });
}

/* ─────────────── Analytics — Agent F's consent-aware, PII-stripping tracker ─────────────── */

export type TrackEvent = AnalyticsEventName;

/** Fire-and-forget analytics. Never pass message content (the tracker also strips PII-like keys). */
export function track(name: AnalyticsEventName, props?: AnalyticsProps) {
  try {
    baseTrack(name, props);
  } catch {
    /* analytics must never break the UI */
  }
}
