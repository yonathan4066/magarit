import { jsonError, jsonOk, parseJson, readCookie } from "@/lib/server/http";
import { chargeGlobal, guard, ipHash } from "@/lib/server/request";
import { leadInputSchema, spamVerdict } from "@/lib/server/lead-rules";
import { createLead, spamLog } from "@/lib/server/leads";
import { leadLinkCookieName } from "@/lib/server/projects";
import { newId } from "@/lib/server/ids";
import { audit } from "@/lib/server/audit";
import { business } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FAILED_MSG = `הפרטים נשמרו אצלנו, אבל שליחת הפנייה לצוות במייל נכשלה — ולכן איננו יכולים לאשר שהיא התקבלה. נסו לשלוח שוב, או פנו ישירות: ${business.phone.display} · ${business.leadsEmail}`;

/**
 * POST /api/leads — contact / quote request.
 * 201 { ok:true, leadId, delivery:'sent'|'mocked' }   — persisted AND delivered (or explicit demo mode)
 * 502 { ok:false, leadId, saved:true, delivery:'failed', error } — persisted, but NOT delivered (E3: no false confirmation)
 * 4xx { ok:false, error, issues? }
 *
 * `projectId` is linked to the lead only with that project's share token (S5): header `x-share-token`, or the
 * httpOnly lead-link cookie that POST /api/projects sets for its owner. Without it the lead is stored unlinked.
 *
 * Limits: 5 per client per 10 min (every request), and 100 per 10 min for the whole route — charged only for leads
 * that passed validation and the anti-bot checks (N2), so invalid / bot posts cannot shut the form for everyone.
 */
export async function POST(req: Request) {
  const blocked = await guard(req, "leads", 5, 10 * 60_000, { globalLimit: 100, charge: "on-commit" });
  if (blocked) return blocked;
  const [body, err] = await parseJson(req, leadInputSchema, 32_000);
  if (err) return err;

  const verdict = spamVerdict(body);
  if (verdict === "honeypot") {
    // silent drop: bots get a plausible response; nothing is stored or sent
    void spamLog.append({ ts: new Date().toISOString(), reason: verdict, kind: body.kind }).catch(() => undefined);
    return jsonOk({ ok: true, leadId: newId(), delivery: "mocked", customerCopy: "skipped" }, { status: 201 });
  }
  if (verdict === "too-fast") {
    void spamLog.append({ ts: new Date().toISOString(), reason: verdict, kind: body.kind }).catch(() => undefined);
    return jsonError(422, "הטופס נשלח מהר מדי. בדקו את הפרטים ונסו לשלוח שוב.");
  }
  const over = chargeGlobal(req);
  if (over) return over;

  try {
    const shareToken = body.projectId ? req.headers.get("x-share-token") || readCookie(req, leadLinkCookieName(body.projectId)) : null;
    const { lead, delivery } = await createLead(body, { shareToken });
    void audit({ action: delivery === "failed" ? "lead.delivery_failed" : "lead.created", actor: "customer", target: lead.id, detail: { kind: lead.kind, tier: lead.tier, delivery }, ipHash: ipHash(req) });
    if (delivery === "failed") return jsonError(502, FAILED_MSG, { leadId: lead.id, saved: true, delivery });
    return jsonOk({ ok: true, leadId: lead.id, delivery, customerCopy: lead.delivery.customer }, { status: 201 });
  } catch {
    return jsonError(500, `לא הצלחנו לשמור את הפנייה. נסו שוב, או פנו ישירות: ${business.phone.display} · ${business.leadsEmail}`, { saved: false });
  }
}
