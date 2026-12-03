import "server-only";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";

/** Best-effort client IP (behind proxies). Used only for rate limiting — never stored raw. */
/**
 * Rate-limit key. The LEFTMOST X-Forwarded-For entry is client-controlled (spoofable), so we take the entry
 * appended by our own proxy: TRUSTED_PROXY_HOPS from the right (default 1 = one reverse proxy / platform edge).
 * Set TRUSTED_PROXY_HOPS=0 when the app is exposed directly (then XFF is ignored entirely).
 */
export function clientKey(req: Request): string {
  const hops = Math.max(0, Number(process.env.TRUSTED_PROXY_HOPS ?? 1) || 0);
  const chain = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const fromChain = hops > 0 && chain.length ? chain[Math.max(0, chain.length - hops)] : undefined;
  const realIp = hops > 0 ? req.headers.get("x-real-ip")?.trim() : undefined;
  return fromChain || realIp || "local";
}

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonOk<T extends object>(body: T, init?: ResponseInit) {
  return NextResponse.json(body, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) } });
}

/** Parse JSON body with a size cap and zod schema. Returns [data, errorResponse]. */
export async function parseJson<T>(req: Request, schema: ZodType<T>, maxBytes = 256_000): Promise<[T, null] | [null, NextResponse]> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) return [null, jsonError(413, "הבקשה גדולה מדי")];
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > maxBytes) return [null, jsonError(413, "הבקשה גדולה מדי")];
    raw = JSON.parse(text);
  } catch {
    return [null, jsonError(400, "גוף הבקשה אינו JSON תקין")];
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return [null, jsonError(422, "נתונים לא תקינים", { issues: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) })];
  return [parsed.data, null];
}

/** Same-origin check for state-changing requests (CSRF defence in depth). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser / same-origin navigation
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}
