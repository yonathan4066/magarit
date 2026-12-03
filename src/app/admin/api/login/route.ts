import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  ADMIN_DEVICE_COOKIE,
  adminEnabled,
  adminLoginGate,
  checkPassword,
  createDeviceValue,
  createSessionValue,
  deviceCookieOptions,
  recordAdminLoginFailure,
  sessionCookieOptions,
} from "@/lib/server/admin-auth";
import { clientIdentity, isSameOrigin, readFormCapped, RL_SESSION_COOKIE } from "@/lib/server/http";
import { ipHash, rlSessionCookieOptions } from "@/lib/server/request";
import { audit } from "@/lib/server/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The login form is one password field (maxLength 200 → ≤ 1.2 KB urlencoded): 4 KB is generous. */
const LOGIN_BODY_MAX_BYTES = 4096;

const to = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

/** POST /admin/api/login (form: password) → 303 /admin | /admin/login?e=… ; 413 when the body exceeds 4 KB. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return to("/admin/login?e=origin");
  if (!adminEnabled()) return to("/admin/login?e=disabled");
  const res = await attempt(req);
  // cookie fallback (no trusted client IP): give this browser its stable rate-limit key, so the per-client limit
  // applies to it across attempts
  const id = clientIdentity(req);
  if (id.source === "anonymous") res.cookies.set(RL_SESSION_COOKIE, id.cookieValue, rlSessionCookieOptions());
  return res;
}

async function attempt(req: Request): Promise<NextResponse> {
  // per-client limit + "under attack" rule (N3) — before the body is read
  const gate = adminLoginGate(req);
  if (!gate.ok) return to("/admin/login?e=rate");

  // N1: never req.formData() — stream at most 4 KB of urlencoded form and stop at once when the cap is crossed
  const form = await readFormCapped(req, LOGIN_BODY_MAX_BYTES);
  if (form === "too-large") return new NextResponse("הבקשה גדולה מדי", { status: 413, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (form === "unsupported") return to("/admin/login?e=1"); // not a password guess: nothing is counted as a failure

  const password = form.get("password") ?? "";
  if (!checkPassword(password)) {
    recordAdminLoginFailure(req);
    void audit({ action: "admin.login_failed", actor: "admin", ipHash: ipHash(req) });
    return to("/admin/login?e=1");
  }
  const value = createSessionValue();
  if (!value) return to("/admin/login?e=disabled");
  void audit({ action: "admin.login", actor: "admin", ipHash: ipHash(req), ...(gate.device ? { detail: { trustedDevice: true } } : {}) });
  const res = to("/admin");
  res.cookies.set(ADMIN_COOKIE, value, sessionCookieOptions());
  // trusted device: this browser may still log in while the login is under a brute-force attack (N3)
  const device = createDeviceValue();
  if (device) res.cookies.set(ADMIN_DEVICE_COOKIE, device, deviceCookieOptions());
  return res;
}
