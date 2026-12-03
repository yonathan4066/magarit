import { z } from "zod";
import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { guard } from "@/lib/server/request";
import { safeFetchHtml } from "@/lib/server/ssrf";
import { extractBrand } from "@/lib/server/brand-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ url: z.string().trim().min(3).max(300) });

/**
 * POST /api/brand-scan { url } → { ok:true, brand } | { ok:false, error, code }
 * Fetches the customer's own website (SSRF-hardened) and returns ONLY extracted brand signals.
 */
export async function POST(req: Request) {
  // outbound fetches: 10/min per client, 100/min for the whole route
  const blocked = await guard(req, "brand-scan", 10, 60_000, { globalLimit: 100 });
  if (blocked) return blocked;
  const [body, err] = await parseJson(req, schema, 2_000);
  if (err) return err;
  try {
    const res = await safeFetchHtml(body.url);
    if (!res.ok) {
      const status = res.code === "invalid" ? 422 : res.code === "blocked" ? 403 : 502;
      return jsonError(status, res.code === "blocked" ? "לא ניתן לסרוק את הכתובת הזו." : `לא הצלחנו לסרוק את האתר: ${res.error}. אפשר להמשיך בלי — פשוט העלו לוגו.`, { code: res.code });
    }
    return jsonOk({ ok: true, brand: extractBrand(res.html, res.finalUrl) });
  } catch {
    return jsonError(502, "לא הצלחנו לסרוק את האתר. אפשר להמשיך בלי — פשוט העלו לוגו.", { code: "unreachable" });
  }
}
