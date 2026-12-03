import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminEnabled, adminLoginLocked, checkPassword, createSessionValue, sessionCookieOptions } from "@/lib/server/admin-auth";
import { clientKey, isSameOrigin } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { ipHash } from "@/lib/server/request";
import { audit } from "@/lib/server/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const to = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

/** POST /admin/api/login (form: password) → 303 /admin | /admin/login?e=… */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return to("/admin/login?e=origin");
  if (!adminEnabled()) return to("/admin/login?e=disabled");
  const rl = rateLimit(`admin-login:${clientKey(req)}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.ok) return to("/admin/login?e=rate");
  // Global (keyless) failure ceiling reached — say so instead of "wrong password".
  if (adminLoginLocked()) return to("/admin/login?e=rate");
  let password = "";
  try {
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      password = String(fd.get("password") ?? "");
    }
  } catch {
    return to("/admin/login?e=1");
  }
  if (!checkPassword(password)) {
    void audit({ action: "admin.login_failed", actor: "admin", ipHash: ipHash(req) });
    return to("/admin/login?e=1");
  }
  const value = createSessionValue();
  if (!value) return to("/admin/login?e=disabled");
  void audit({ action: "admin.login", actor: "admin", ipHash: ipHash(req) });
  const res = to("/admin");
  res.cookies.set(ADMIN_COOKIE, value, sessionCookieOptions());
  return res;
}
