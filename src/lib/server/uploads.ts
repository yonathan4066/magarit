import "server-only";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { imageSize } from "image-size";
import type { Attachment, AttachmentKind } from "@/lib/agent/types";
import { DATA_DIR, collection, ensureDir } from "./store";
import { isValidId, newId } from "./ids";
import { sanitizeFileName, sniff, TYPE_INFO, type SniffedType } from "./sniff";
import { checkPolicy, dimensionCheck, rejectMessage, uploadWarnings } from "./upload-policy";

/**
 * Upload storage. Files live in DATA_DIR/uploads/<id>.<ext> — the stored name is a random nanoid, never user input.
 * Files are reachable ONLY by their unguessable id (capability URL, ~126 bits). There is no listing endpoint
 * except the authenticated /admin. LOCAL: in production move to private object storage (S3/R2) + signed URLs.
 */
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

export interface UploadRecord {
  id: string;
  kind: AttachmentKind;
  type: SniffedType;
  name: string;
  mime: string;
  ext: string;
  size: number;
  width?: number;
  height?: number;
  warnings: string[];
  sha256: string;
  createdAt: string;
  /** set when the file was re-encoded to strip metadata (EXIF/GPS) */
  sanitized?: boolean;
  projectId?: string;
}

export const uploads = collection<UploadRecord>("uploads");

export type SaveUploadResult = { ok: true; record: UploadRecord; attachment: Attachment } | { ok: false; status: number; error: string };

export function toAttachment(r: UploadRecord): Attachment {
  return {
    id: r.id,
    kind: r.kind,
    name: r.name,
    mime: r.mime,
    size: r.size,
    url: `/api/uploads/${r.id}`,
    ...(r.width ? { width: r.width } : {}),
    ...(r.height ? { height: r.height } : {}),
    ...(r.warnings.length ? { warnings: r.warnings } : {}),
  };
}

function measure(buf: Uint8Array): { width?: number; height?: number } {
  try {
    const d = imageSize(buf);
    let { width, height } = d;
    // EXIF orientation 5–8 = rotated 90°
    if (d.orientation && d.orientation >= 5 && width && height) [width, height] = [height, width];
    return { width, height };
  } catch {
    return {};
  }
}

/**
 * Re-encode JPEG/PNG/WEBP with sharp: auto-orients and strips ALL metadata (EXIF GPS location, camera serials).
 * Also neutralises polyglot payloads. Privacy by design (G8).
 */
async function sanitizeRaster(buf: Uint8Array, type: SniffedType): Promise<{ buf: Uint8Array; sanitized: boolean } | { error: string }> {
  if (type !== "jpeg" && type !== "png" && type !== "webp") return { buf, sanitized: false };
  let sharp: (typeof import("sharp"))["default"];
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return { buf, sanitized: false }; // sharp unavailable on this platform → keep original
  }
  try {
    const img = sharp(buf, { limitInputPixels: 100_000_000, failOn: "error" }).rotate();
    const out =
      type === "jpeg" ? await img.jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer() : type === "png" ? await img.png({ compressionLevel: 8 }).toBuffer() : await img.webp({ quality: 92 }).toBuffer();
    return { buf: new Uint8Array(out), sanitized: true };
  } catch {
    return { error: "לא הצלחנו לקרוא את התמונה — ייתכן שהקובץ פגום. נסו לשמור אותה מחדש ולהעלות שוב." };
  }
}

export type UploadCheck = { ok: true; type: SniffedType; dims: { width?: number; height?: number } } | { ok: false; status: number; error: string };

/**
 * The cheap, synchronous part of an upload's validation: magic-byte sniff, per-kind policy and size, dimensions.
 * Routes run it BEFORE charging the route's global ceiling (N2), so junk files never consume the shared budget;
 * the expensive part (sharp re-encode, disk writes) happens in saveUpload().
 */
export function precheckUpload(data: Uint8Array, kind: AttachmentKind, fileName: string): UploadCheck {
  const sniffed = sniff(data, fileName);
  if (!sniffed.ok) return { ok: false, status: 415, error: rejectMessage(sniffed.reason) };
  const type = sniffed.type;
  const policy = checkPolicy(kind, type, data.byteLength);
  if (!policy.ok) return policy;
  const dims = TYPE_INFO[type].group === "raster" || type === "svg" ? measure(data) : {};
  const dimOk = dimensionCheck(dims.width, dims.height);
  if (!dimOk.ok) return dimOk;
  return { ok: true, type, dims };
}

/** Validate (or reuse `checked`, the precheckUpload() result for this same `data`), sanitize and store an upload. */
export async function saveUpload(input: { data: Uint8Array; kind: AttachmentKind; fileName: string; projectId?: string }, checked?: Extract<UploadCheck, { ok: true }>): Promise<SaveUploadResult> {
  const pre = checked ?? precheckUpload(input.data, input.kind, input.fileName);
  if (!pre.ok) return pre;
  const type = pre.type;

  let data = input.data;
  let sanitized = false;
  let dims = pre.dims;
  const san = await sanitizeRaster(data, type);
  if ("error" in san) return { ok: false, status: 422, error: san.error };
  if (san.sanitized) {
    data = san.buf;
    sanitized = true;
    dims = measure(data);
  }

  const info = TYPE_INFO[type];
  const id = newId();
  const record: UploadRecord = {
    id,
    kind: input.kind,
    type,
    name: sanitizeFileName(input.fileName, info.ext),
    mime: info.mime,
    ext: info.ext,
    size: data.byteLength,
    ...(dims.width ? { width: dims.width } : {}),
    ...(dims.height ? { height: dims.height } : {}),
    warnings: uploadWarnings(input.kind, type, dims.width, dims.height),
    sha256: createHash("sha256").update(data).digest("hex"),
    createdAt: new Date().toISOString(),
    ...(sanitized ? { sanitized } : {}),
    ...(input.projectId && isValidId(input.projectId) ? { projectId: input.projectId } : {}),
  };
  await ensureDir(UPLOAD_DIR);
  await fs.writeFile(filePath(record), data, { flag: "wx" });
  await uploads.put(record);
  return { ok: true, record, attachment: toAttachment(record) };
}

function filePath(r: Pick<UploadRecord, "id" | "ext">): string {
  if (!isValidId(r.id) || !/^[a-z0-9]{2,5}$/.test(r.ext)) throw new Error("invalid upload id");
  return path.join(UPLOAD_DIR, `${r.id}.${r.ext}`);
}

export async function getUpload(id: string): Promise<{ record: UploadRecord; data: Buffer } | null> {
  if (!isValidId(id)) return null;
  const record = await uploads.get(id);
  if (!record) return null;
  try {
    return { record, data: await fs.readFile(filePath(record)) };
  } catch {
    return null;
  }
}

export async function deleteUpload(id: string): Promise<boolean> {
  if (!isValidId(id)) return false;
  const record = await uploads.get(id);
  if (!record) return false;
  await fs.rm(filePath(record), { force: true });
  await uploads.remove(id);
  return true;
}

/** Extract upload ids from same-origin attachment URLs (/api/uploads/<id>). */
export function uploadIdFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const m = /^\/api\/uploads\/([A-Za-z0-9_-]{10,40})$/.exec(url);
  return m ? m[1] : null;
}
