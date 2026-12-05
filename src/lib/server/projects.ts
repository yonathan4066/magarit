import "server-only";
import { z } from "zod";
import type { Attachment, ChatMessage, ProjectSpec } from "@/lib/agent/types";
import { chatMessageSchema, projectSchema } from "@/lib/agent/schema";
import { collection } from "./store";
import { isValidId, newId, safeEqual } from "./ids";
import { deleteUpload, saveUpload, toAttachment, uploadIdFromUrl, uploads } from "./uploads";
import { specHash } from "./canonical";

/**
 * Saved / shareable projects (E9) + design approvals (E6).
 * Access model:
 *  - READ: anyone holding the unguessable project id (share link /project/<id>). Transcript is NOT included for link viewers.
 *  - WRITE / DELETE / APPROVE: requires the `shareToken` returned on creation (kept by the Studio in localStorage).
 */

export type ProjectStatus = "draft" | "quote-requested" | "approved";

export interface Approval {
  id: string;
  projectId: string;
  signerName: string;
  version: string;
  signedAt: string;
  /** SHA-256 over canonical(spec) + version + signedAt + signerName */
  hash: string;
  /** SHA-256 of the approved spec alone (to detect later changes) */
  specHash: string;
  method: "local-click-to-approve";
  disclaimer: string;
  ipHash?: string;
}

export interface StoredProject {
  id: string;
  project: ProjectSpec;
  transcript: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  shareToken: string;
  approvals: Approval[];
  status: ProjectStatus;
}

export const APPROVAL_DISCLAIMER =
  "אישור דיגיטלי מקומי — לא חתימה אלקטרונית מאושרת לפי חוק חתימה אלקטרונית, התשס״א-2001. מתועד: שם, תאריך, גרסה ותמצית (hash) של המפרט. לחיבור ספק חתימה מאושר (DocuSign / Comsign) בעתיד.";

export const projects = collection<StoredProject>("projects");

export const MAX_TRANSCRIPT = 200;
const MAX_DATA_URL_BYTES = 8 * 1024 * 1024;

export const saveProjectInput = z.object({
  project: projectSchema,
  transcript: z.preprocess((v) => (Array.isArray(v) ? v.slice(-MAX_TRANSCRIPT) : v), z.array(chatMessageSchema).max(MAX_TRANSCRIPT)).optional(),
  shareToken: z.string().max(80).optional(),
});

export type SaveResult = { ok: true; stored: StoredProject; created: boolean } | { ok: false; status: number; error: string; code?: string };

/** Keep only attachments that point to real uploads; re-hydrate their metadata from the server record (no spoofing). */
async function sanitizeAttachments(list: Attachment[] | undefined, projectId: string): Promise<Attachment[]> {
  if (!list?.length) return [];
  const out: Attachment[] = [];
  const seen = new Set<string>();
  for (const a of list) {
    const id = uploadIdFromUrl(a.url);
    if (!id || id !== a.id || seen.has(id)) continue;
    const rec = await uploads.get(id);
    if (!rec) continue;
    seen.add(id);
    if (!rec.projectId) await uploads.put({ ...rec, projectId }); // claim
    out.push({ ...toAttachment(rec), ...(a.transcript ? { transcript: a.transcript.slice(0, 5000) } : {}) });
  }
  return out;
}

/** Visualization snapshot: data URL → persisted upload; only same-origin upload URLs are kept. */
async function persistVisualization(url: string | undefined, projectId: string): Promise<string | undefined> {
  if (!url) return undefined;
  if (uploadIdFromUrl(url)) return url;
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!m) return undefined;
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.byteLength > MAX_DATA_URL_BYTES) return undefined;
  const res = await saveUpload({ data: new Uint8Array(bytes), kind: "other", fileName: `visualization.${m[1] === "jpeg" ? "jpg" : m[1]}`, projectId });
  return res.ok ? res.attachment.url : undefined;
}

export async function saveProject(input: { project: ProjectSpec; transcript?: ChatMessage[] }, opts: { shareToken?: string } = {}): Promise<SaveResult> {
  const id = input.project.id;
  if (!isValidId(id)) return { ok: false, status: 422, error: "מזהה פרויקט לא תקין", code: "invalid-id" };
  const existing = await projects.get(id);
  if (existing && !(opts.shareToken && safeEqual(opts.shareToken, existing.shareToken))) {
    return { ok: false, status: 403, error: "אין הרשאה לעדכן פרויקט זה", code: "token-required" };
  }
  const now = new Date().toISOString();
  const attachments = await sanitizeAttachments(input.project.attachments, id);
  const visualizationUrl = await persistVisualization(input.project.visualizationUrl, id);
  // replace previous visualization upload (avoid orphan accumulation)
  const prevViz = uploadIdFromUrl(existing?.project.visualizationUrl);
  if (prevViz && prevViz !== uploadIdFromUrl(visualizationUrl)) await deleteOwnedUpload(prevViz, id);

  const transcript: ChatMessage[] = [];
  for (const m of input.transcript ?? existing?.transcript ?? []) {
    transcript.push({ ...m, ...(m.attachments ? { attachments: await sanitizeAttachments(m.attachments, id) } : {}) });
  }
  const project: ProjectSpec = { ...input.project, attachments, visualizationUrl, updatedAt: now };
  if (!visualizationUrl) delete project.visualizationUrl;

  const stored: StoredProject = {
    id,
    project,
    transcript,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    shareToken: existing?.shareToken ?? newId(32),
    approvals: existing?.approvals ?? [],
    status: existing?.status === "approved" ? "approved" : project.stage === "quote-requested" ? "quote-requested" : (existing?.status ?? "draft"),
  };
  await projects.put(stored);
  return { ok: true, stored, created: !existing };
}

export async function getProject(id: string): Promise<StoredProject | null> {
  if (!isValidId(id)) return null;
  return (await projects.get(id)) ?? null;
}

export function tokenMatches(stored: StoredProject, token: string | null | undefined): boolean {
  return Boolean(token) && safeEqual(String(token), stored.shareToken);
}

/** The project, only if `token` is its share token (owner capability) — otherwise null. */
export async function verifyShareToken(id: string, token: string | null | undefined): Promise<StoredProject | null> {
  if (!token) return null;
  const s = await getProject(id);
  return s && tokenMatches(s, token) ? s : null;
}

/**
 * Lead-link capability (S5). A lead may only be linked to a project by its owner. The Studio's quote form saves the
 * project (POST /api/projects, which proves the token) right before POST /api/leads, so the projects route hands the
 * browser the share token in an httpOnly, SameSite=Strict cookie scoped to /api/leads; the leads route then verifies
 * it with verifyShareToken. An explicit `x-share-token` header on /api/leads works too.
 */
export const LEAD_LINK_COOKIE_PATH = "/api/leads";
export const LEAD_LINK_MAX_AGE_SEC = 2 * 3600;
export function leadLinkCookieName(projectId: string): string {
  return `magarit_pl_${projectId}`;
}

/** What a share-link viewer may see: no token, no transcript, approvals without ip hashes. */
export function publicView(s: StoredProject, withTranscript = false) {
  return {
    id: s.id,
    project: s.project,
    status: s.status,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    specHash: specHash(s.project),
    approvals: s.approvals.map((a) => ({ ...a, ipHash: undefined })),
    ...(withTranscript ? { transcript: s.transcript } : {}),
  };
}

export async function setProjectStatus(id: string, status: ProjectStatus): Promise<void> {
  if (!(await getProject(id))) return;
  await projects.update(id, (prev) => ({ ...(prev as StoredProject), status: prev?.status === "approved" ? "approved" : status }));
}

async function deleteOwnedUpload(uploadId: string, projectId: string): Promise<boolean> {
  const rec = await uploads.get(uploadId);
  if (!rec || (rec.projectId && rec.projectId !== projectId)) return false;
  return deleteUpload(uploadId);
}

/** Data rights (G8): delete project + its uploads (cascade). Requires the share token. */
export async function deleteProject(id: string, token: string | null | undefined): Promise<{ ok: true; deletedUploads: number } | { ok: false; status: number; error: string }> {
  const s = await getProject(id);
  if (!s) return { ok: false, status: 404, error: "הפרויקט לא נמצא" };
  if (!tokenMatches(s, token)) return { ok: false, status: 403, error: "אין הרשאה למחוק פרויקט זה" };
  const ids = new Set<string>();
  for (const a of s.project.attachments ?? []) ids.add(a.id);
  for (const m of s.transcript) for (const a of m.attachments ?? []) ids.add(a.id);
  const viz = uploadIdFromUrl(s.project.visualizationUrl);
  if (viz) ids.add(viz);
  for (const u of await uploads.all()) if (u.projectId === id) ids.add(u.id);
  let deleted = 0;
  for (const uid of ids) if (await deleteOwnedUpload(uid, id)) deleted++;
  await projects.remove(id);
  return { ok: true, deletedUploads: deleted };
}
