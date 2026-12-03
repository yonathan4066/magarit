import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/server/store";
import { integrationsStatus } from "@/lib/integrations/status";
import { jsonOk } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health — liveness + storage writability + integration modes. No secrets, no data counts. */
export async function GET() {
  let storage: "ok" | "error" = "ok";
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const probe = path.join(DATA_DIR, `.health-${process.pid}`);
    await fs.writeFile(probe, "1");
    await fs.rm(probe, { force: true });
  } catch {
    storage = "error";
  }
  const integrations = Object.fromEntries(integrationsStatus().map((i) => [i.id, i.mode]));
  return jsonOk(
    { ok: storage === "ok", status: storage === "ok" ? "healthy" : "degraded", time: new Date().toISOString(), storage: { mode: "local-json", status: storage }, integrations },
    { status: storage === "ok" ? 200 : 503 },
  );
}
