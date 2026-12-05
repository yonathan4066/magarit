import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/server/store";
import { jsonOk } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health — liveness + storage writability only. Integration modes (which integrations are live / mock) are
 * NOT disclosed publicly; the team sees them at /admin/integrations.
 */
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
  return jsonOk({ ok: storage === "ok", status: storage === "ok" ? "healthy" : "degraded" }, { status: storage === "ok" ? 200 : 503 });
}
