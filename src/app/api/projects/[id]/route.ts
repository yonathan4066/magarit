import { jsonError, jsonOk } from "@/lib/server/http";
import { chargeGlobal, guard, ipHash } from "@/lib/server/request";
import { deleteProject, getProject, publicView, tokenMatches } from "@/lib/server/projects";
import { audit } from "@/lib/server/audit";
import { isValidId } from "@/lib/server/ids";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id — share-link view. Transcript only with a valid `x-share-token`. */
export async function GET(req: Request, ctx: Ctx) {
  const blocked = await guard(req, "projects-get", 120, 60_000, { sameOrigin: false, message: "יותר מדי בקשות. נסו שוב בעוד רגע.", charge: "on-commit" });
  if (blocked) return blocked;
  const { id } = await ctx.params;
  if (!isValidId(id)) return jsonError(404, "הפרויקט לא נמצא או שנמחק");
  const over = chargeGlobal(req); // global ceiling: well-formed ids only (N2) — a lookup reads the store
  if (over) return over;
  const s = await getProject(id);
  if (!s) return jsonError(404, "הפרויקט לא נמצא או שנמחק");
  const owner = tokenMatches(s, req.headers.get("x-share-token"));
  return jsonOk({ ok: true, owner, ...publicView(s, owner) }, { headers: { "X-Robots-Tag": "noindex" } });
}

/** DELETE /api/projects/:id  (header `x-share-token` required) — deletes the project and its uploads. */
export async function DELETE(req: Request, ctx: Ctx) {
  const blocked = await guard(req, "projects-delete", 10, 60_000, { charge: "on-commit" });
  if (blocked) return blocked;
  const { id } = await ctx.params;
  if (!isValidId(id)) return jsonError(404, "הפרויקט לא נמצא");
  const over = chargeGlobal(req); // global ceiling: well-formed ids only (N2)
  if (over) return over;
  try {
    const res = await deleteProject(id, req.headers.get("x-share-token"));
    if (!res.ok) return jsonError(res.status, res.error);
    void audit({ action: "project.deleted", actor: "customer", target: id, detail: { deletedUploads: res.deletedUploads }, ipHash: ipHash(req) });
    return jsonOk({ ok: true, deleted: true, deletedUploads: res.deletedUploads });
  } catch {
    return jsonError(500, "המחיקה נכשלה. נסו שוב או פנו אלינו ונמחק ידנית.");
  }
}
