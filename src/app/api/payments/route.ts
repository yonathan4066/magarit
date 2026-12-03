import { z } from "zod";
import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { chargeGlobal, guard } from "@/lib/server/request";
import { paymentProvider } from "@/lib/integrations/payments";
import { getProject, tokenMatches } from "@/lib/server/projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ projectId: z.string().regex(/^[A-Za-z0-9_-]{10,40}$/) });

/**
 * POST /api/payments { projectId } + `x-share-token` — MOCK. Never charges. Returns not-configured / requires-approval.
 * Owner-only (share token), like every other project mutation — required before a real provider is connected.
 */
export async function POST(req: Request) {
  const blocked = await guard(req, "payments", 10, 60_000, { charge: "on-commit" });
  if (blocked) return blocked;
  const [body, err] = await parseJson(req, schema, 1_000);
  if (err) return err;
  const p = await getProject(body.projectId);
  if (!p) return jsonError(404, "הפרויקט לא נמצא");
  if (!tokenMatches(p, req.headers.get("x-share-token"))) return jsonError(403, "רק יוצר הפרויקט יכול להתחיל תשלום (חסר אסימון שיתוף).");
  const over = chargeGlobal(req); // global ceiling: authorised requests only (N2)
  if (over) return over;
  const approval = p.approvals.at(-1);
  const res = await paymentProvider().createCheckout({ projectId: p.id, approvalId: approval?.id, description: p.project.productName || "שילוט" });
  return jsonOk({ ok: true, mode: "mock", ...res });
}
