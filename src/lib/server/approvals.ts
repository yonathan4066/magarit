import "server-only";
import { z } from "zod";
import { log } from "./store";
import { newId } from "./ids";
import { approvalHash, specHash } from "./canonical";
import { APPROVAL_DISCLAIMER, getProject, projects, tokenMatches, type Approval, type StoredProject } from "./projects";

export const approvalInput = z.object({
  projectId: z.string().regex(/^[A-Za-z0-9_-]{10,40}$/),
  signerName: z
    .string()
    .trim()
    .min(2, "יש להזין שם מלא")
    .max(80)
    .refine((s) => !/[<>{}\u0000-\u001f]/.test(s), "שם לא תקין"),
  agree: z.literal(true, { error: "יש לאשר את תנאי האישור" }),
  version: z.union([z.number().int().min(1).max(100_000), z.string().trim().min(1).max(40)]),
  /** optional: the specHash the customer saw — guards against approving a spec that changed meanwhile */
  specHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  shareToken: z.string().max(80).optional(),
});

export const approvalsLog = log<Approval & { action: "approval.signed" }>("approvals");

export type ApproveResult = { ok: true; approval: Approval } | { ok: false; status: number; error: string };

export async function approveProject(input: z.infer<typeof approvalInput>, ctx: { token?: string | null; ipHash?: string }): Promise<ApproveResult> {
  const stored = await getProject(input.projectId);
  if (!stored) return { ok: false, status: 404, error: "הפרויקט לא נמצא. שמרו את הפרויקט לפני האישור." };
  if (!tokenMatches(stored, ctx.token ?? input.shareToken)) return { ok: false, status: 403, error: "רק יוצר הפרויקט יכול לאשר את העיצוב (חסר אסימון שיתוף)." };
  const currentSpecHash = specHash(stored.project);
  if (input.specHash && input.specHash !== currentSpecHash) {
    return { ok: false, status: 409, error: "המפרט השתנה מאז שהוצג לכם. רעננו את העמוד ובדקו שוב לפני האישור." };
  }
  const signedAt = new Date().toISOString();
  const version = String(input.version);
  const signerName = input.signerName.normalize("NFC").trim();
  const approval: Approval = {
    id: newId(),
    projectId: stored.id,
    signerName,
    version,
    signedAt,
    hash: approvalHash({ project: stored.project, version, signedAt, signerName }),
    specHash: currentSpecHash,
    method: "local-click-to-approve",
    disclaimer: APPROVAL_DISCLAIMER,
    ...(ctx.ipHash ? { ipHash: ctx.ipHash } : {}),
  };
  await projects.update(stored.id, (prev) => {
    const p = prev as StoredProject;
    return { ...p, approvals: [...p.approvals, approval].slice(-50), status: "approved", updatedAt: signedAt };
  });
  await approvalsLog.append({ ...approval, action: "approval.signed" });
  return { ok: true, approval };
}
