import { z } from "zod";
import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { guard } from "@/lib/server/request";
import { paymentProvider } from "@/lib/integrations/payments";
import { getProject } from "@/lib/server/projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ projectId: z.string().regex(/^[A-Za-z0-9_-]{10,40}$/) });

/** POST /api/payments { projectId } — MOCK. Never charges. Returns not-configured / requires-approval. */
export async function POST(req: Request) {
  const blocked = guard(req, "payments", 10, 60_000);
  if (blocked) return blocked;
  const [body, err] = await parseJson(req, schema, 1_000);
  if (err) return err;
  const p = await getProject(body.projectId);
  if (!p) return jsonError(404, "הפרויקט לא נמצא");
  const approval = p.approvals.at(-1);
  const res = await paymentProvider().createCheckout({ projectId: p.id, approvalId: approval?.id, description: p.project.productName || "שילוט" });
  return jsonOk({ ok: true, mode: "mock", ...res });
}
