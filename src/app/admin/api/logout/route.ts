import { NextResponse } from "next/server";
import { ADMIN_COOKIE, sessionCookieOptions } from "@/lib/server/admin-auth";
import { isSameOrigin } from "@/lib/server/http";
import { ipHash } from "@/lib/server/request";
import { audit } from "@/lib/server/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const res = new NextResponse(null, { status: 303, headers: { Location: "/admin/login", "Cache-Control": "no-store" } });
  if (!isSameOrigin(req)) return res;
  void audit({ action: "admin.logout", actor: "admin", ipHash: ipHash(req) });
  res.cookies.set(ADMIN_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
