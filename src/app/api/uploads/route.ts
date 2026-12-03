import { z } from "zod";
import type { AttachmentKind } from "@/lib/agent/types";
import { jsonError, jsonOk } from "@/lib/server/http";
import { chargeGlobal, guard, ipHash, readBodyCapped } from "@/lib/server/request";
import { precheckUpload, saveUpload } from "@/lib/server/uploads";
import { ATTACHMENT_KINDS, MAX_UPLOAD_BYTES, maxBytesFor } from "@/lib/server/upload-policy";
import { audit } from "@/lib/server/audit";
import { isValidId } from "@/lib/server/ids";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const kindSchema = z.enum(ATTACHMENT_KINDS as [AttachmentKind, ...AttachmentKind[]]);
const MULTIPART_OVERHEAD = 64 * 1024;

/**
 * POST /api/uploads  (multipart/form-data: file, kind, projectId?)
 * → { ok: true, attachment } | { ok: false, error }
 */
export async function POST(req: Request) {
  // 20/min per client (every request); 300/min for the whole route, charged only for files that passed the cheap
  // checks (type sniff, policy, size, dimensions) and are about to be processed and stored (N2)
  const blocked = await guard(req, "uploads", 20, 60_000, { globalLimit: 300, charge: "on-commit" });
  if (blocked) return blocked;

  const ct = req.headers.get("content-type") || "";
  if (!ct.toLowerCase().startsWith("multipart/form-data")) return jsonError(415, "יש לשלוח את הקובץ כ-multipart/form-data");

  const body = await readBodyCapped(req, MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD);
  if (!body) return jsonError(413, `הקובץ גדול מדי (עד ${MAX_UPLOAD_BYTES / 1024 / 1024}MB).`);

  let form: FormData;
  try {
    form = await new Response(body as BodyInit, { headers: { "content-type": ct } }).formData();
  } catch {
    return jsonError(400, "לא הצלחנו לקרוא את הקובץ שנשלח. נסו שוב.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "לא נבחר קובץ להעלאה.");
  const kindParsed = kindSchema.safeParse(form.get("kind") ?? "other");
  if (!kindParsed.success) return jsonError(422, "סוג הקובץ המבוקש אינו מוכר.");
  const kind = kindParsed.data;
  if (file.size === 0) return jsonError(400, "הקובץ ריק.");
  if (file.size > maxBytesFor(kind)) return jsonError(413, `הקובץ גדול מדי (עד ${Math.round(maxBytesFor(kind) / 1024 / 1024)}MB).`);
  const projectIdRaw = form.get("projectId");
  const projectId = typeof projectIdRaw === "string" && isValidId(projectIdRaw) ? projectIdRaw : undefined;

  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const pre = precheckUpload(data, kind, file.name || "");
    if (!pre.ok) return jsonError(pre.status, pre.error);
    const over = chargeGlobal(req);
    if (over) return over;
    const res = await saveUpload({ data, kind, fileName: file.name || "", projectId }, pre);
    if (!res.ok) return jsonError(res.status, res.error);
    void audit({ action: "upload.created", actor: "customer", target: res.record.id, detail: { kind, type: res.record.type, size: res.record.size }, ipHash: ipHash(req) });
    return jsonOk({ ok: true, attachment: res.attachment }, { status: 201 });
  } catch {
    return jsonError(500, "שמירת הקובץ נכשלה. נסו שוב בעוד רגע.");
  }
}
