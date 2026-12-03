import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/admin-auth";
import { isSameOrigin, readFormCapped } from "@/lib/server/http";
import { isValidId } from "@/lib/server/ids";
import { leads, type LeadRecord } from "@/lib/server/leads";
import { audit } from "@/lib/server/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED: LeadRecord["status"][] = ["new", "contacted", "quoted", "won", "lost"];

/** POST /admin/api/leads/:id/status (form: status) — admin only. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isSameOrigin(req) || !(await isAdmin())) return new NextResponse("forbidden", { status: 403 });
  if (!isValidId(id)) return new NextResponse("not found", { status: 404 });
  // byte-capped urlencoded form (never req.formData(), which buffers the whole body first — N1)
  const form = await readFormCapped(req, 1024);
  if (form === "too-large") return new NextResponse("payload too large", { status: 413 });
  const status = (form === "unsupported" ? "" : (form.get("status") ?? "")) as LeadRecord["status"];
  if (!ALLOWED.includes(status) || !(await leads.get(id))) return new NextResponse("bad request", { status: 400 });
  await leads.update(id, (prev) => ({ ...(prev as LeadRecord), status, updatedAt: new Date().toISOString() }));
  void audit({ action: "lead.status_changed", actor: "admin", target: id, detail: { status } });
  return new NextResponse(null, { status: 303, headers: { Location: `/admin/leads/${id}` } });
}
