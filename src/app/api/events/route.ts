import { z } from "zod";
import { jsonError, parseJson } from "@/lib/server/http";
import { chargeGlobal, guard } from "@/lib/server/request";
import { log } from "@/lib/server/store";
import { ANALYTICS_EVENTS, sanitizeProps } from "@/lib/analytics/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface StoredEvent {
  ts: string;
  name: (typeof ANALYTICS_EVENTS)[number];
  sid: string;
  path: string;
  props: Record<string, string | number | boolean>;
}
const events = log<StoredEvent>("events");

const schema = z.object({
  name: z.enum(ANALYTICS_EVENTS),
  props: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean(), z.null()])).optional(),
  path: z.string().max(200).regex(/^\//).optional(),
  sid: z.string().regex(/^[a-z0-9]{6,40}$/).optional(),
  ts: z.number().optional(),
});

/** POST /api/events — first-party analytics sink (only called by track() after consent). 204 on success. */
export async function POST(req: Request) {
  const blocked = await guard(req, "events", 120, 60_000, { globalLimit: 6_000, charge: "on-commit" });
  if (blocked) return blocked;
  const [body, err] = await parseJson(req, schema, 4_000);
  if (err) return err;
  const over = chargeGlobal(req);
  if (over) return over;
  try {
    await events.append({
      ts: new Date().toISOString(),
      name: body.name,
      sid: body.sid ?? "anon",
      path: (body.path ?? "/").split("?")[0].slice(0, 120),
      props: sanitizeProps(body.props ?? undefined),
    });
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(500, "שמירת האירוע נכשלה");
  }
}
