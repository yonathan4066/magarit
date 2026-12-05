import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { chargeGlobal, guard, ipHash } from "@/lib/server/request";
import { approvalInput, approveProject } from "@/lib/server/approvals";
import { APPROVAL_DISCLAIMER } from "@/lib/server/projects";
import { audit } from "@/lib/server/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/approvals { projectId, signerName, agree: true, version, specHash?, shareToken? }  (+ `x-share-token`)
 * Local digital design approval — NOT a certified electronic signature (see disclaimer).
 */
export async function POST(req: Request) {
  const blocked = await guard(req, "approvals", 10, 60_000, { charge: "on-commit" });
  if (blocked) return blocked;
  const [body, err] = await parseJson(req, approvalInput, 8_000);
  if (err) return err;
  const over = chargeGlobal(req); // global ceiling: valid requests only (N2)
  if (over) return over;
  try {
    const iph = ipHash(req);
    const res = await approveProject(body, { token: req.headers.get("x-share-token"), ipHash: iph });
    if (!res.ok) return jsonError(res.status, res.error);
    const a = res.approval;
    void audit({ action: "approval.signed", actor: "customer", target: a.projectId, detail: { approvalId: a.id, version: a.version, hash: a.hash.slice(0, 16) }, ipHash: iph });
    return jsonOk({ ok: true, approvalId: a.id, signedAt: a.signedAt, hash: a.hash, specHash: a.specHash, version: a.version, disclaimer: APPROVAL_DISCLAIMER }, { status: 201 });
  } catch {
    return jsonError(500, "שמירת האישור נכשלה. נסו שוב.");
  }
}
