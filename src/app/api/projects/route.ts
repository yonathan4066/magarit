import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { guard, ipHash } from "@/lib/server/request";
import { saveProject, saveProjectInput } from "@/lib/server/projects";
import { specHash } from "@/lib/server/canonical";
import { audit } from "@/lib/server/audit";
import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/projects  { project, transcript?, shareToken? }  (token may also be sent as `x-share-token`)
 * Upsert by project.id. Creating is open; UPDATING an existing project requires its shareToken.
 * → { ok, id, url, shareToken, specHash, created }
 */
export async function POST(req: Request) {
  const blocked = guard(req, "projects", 60, 60_000);
  if (blocked) return blocked;
  // ~8MB: allows one PNG visualization data URL (persisted as an upload and replaced by its URL)
  const [body, err] = await parseJson(req, saveProjectInput, 12_000_000);
  if (err) return err;
  try {
    const token = req.headers.get("x-share-token") || body.shareToken;
    const res = await saveProject({ project: body.project as ProjectSpec, transcript: body.transcript as ChatMessage[] | undefined }, { shareToken: token || undefined });
    if (!res.ok) return jsonError(res.status, res.error, res.code ? { code: res.code } : undefined);
    const { stored, created } = res;
    void audit({ action: created ? "project.created" : "project.updated", actor: "customer", target: stored.id, detail: { journey: stored.project.journey, stage: stored.project.stage }, ipHash: ipHash(req) });
    return jsonOk(
      { ok: true, id: stored.id, url: `/project/${stored.id}`, shareToken: stored.shareToken, specHash: specHash(stored.project), created, project: stored.project },
      { status: created ? 201 : 200 },
    );
  } catch {
    return jsonError(500, "שמירת הפרויקט נכשלה. נסו שוב בעוד רגע.");
  }
}
