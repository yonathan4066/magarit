import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { chargeGlobal, guard, ipHash } from "@/lib/server/request";
import { LEAD_LINK_COOKIE_PATH, LEAD_LINK_MAX_AGE_SEC, leadLinkCookieName, saveProject, saveProjectInput } from "@/lib/server/projects";
import { specHash } from "@/lib/server/canonical";
import { audit } from "@/lib/server/audit";
import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/projects  { project, transcript?, shareToken? }  (token may also be sent as `x-share-token`)
 * Upsert by project.id. Creating is open; UPDATING an existing project requires its shareToken.
 * → { ok, id, url, shareToken, specHash, created }
 * Also sets the httpOnly lead-link cookie (path /api/leads) so this browser's quote request can be linked to the
 * project it owns (S5) — see leadLinkCookieName in lib/server/projects.
 */
export async function POST(req: Request) {
  const blocked = await guard(req, "projects", 60, 60_000, { charge: "on-commit" });
  if (blocked) return blocked;
  // ~8MB: allows one PNG visualization data URL (persisted as an upload and replaced by its URL)
  const [body, err] = await parseJson(req, saveProjectInput, 12_000_000);
  if (err) return err;
  const over = chargeGlobal(req); // global ceiling: valid requests only (N2)
  if (over) return over;
  try {
    const token = req.headers.get("x-share-token") || body.shareToken;
    const res = await saveProject({ project: body.project as ProjectSpec, transcript: body.transcript as ChatMessage[] | undefined }, { shareToken: token || undefined });
    if (!res.ok) return jsonError(res.status, res.error, res.code ? { code: res.code } : undefined);
    const { stored, created } = res;
    void audit({ action: created ? "project.created" : "project.updated", actor: "customer", target: stored.id, detail: { journey: stored.project.journey, stage: stored.project.stage }, ipHash: ipHash(req) });
    const out = jsonOk(
      { ok: true, id: stored.id, url: `/project/${stored.id}`, shareToken: stored.shareToken, specHash: specHash(stored.project), created, project: stored.project },
      { status: created ? 201 : 200 },
    );
    out.cookies.set(leadLinkCookieName(stored.id), stored.shareToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: LEAD_LINK_COOKIE_PATH,
      maxAge: LEAD_LINK_MAX_AGE_SEC,
    });
    return out;
  } catch {
    return jsonError(500, "שמירת הפרויקט נכשלה. נסו שוב בעוד רגע.");
  }
}
