import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";

/* ───────────────────────── Client identity (rate-limit key) ─────────────────────────
 * Next.js 16 exposes no client-IP API (NextRequest.ip was removed in v15) and route handlers never see the socket
 * address, so the IP can only come from a header that OUR proxy / platform sets. Note that `next start` / `next dev`
 * fill X-Forwarded-For with the socket address ONLY when the client sent none, and keep a client-sent value as is —
 * so without a proxy that overwrites/appends it, XFF is client-controlled. Which header is trusted is a deployment
 * decision, chosen by configuration — never by "whatever header happens to be present":
 *
 *   CLIENT_IP_HEADER=x-forwarded-for + TRUSTED_PROXY_HOPS (default 1): take the entry appended by our own proxy,
 *       counted from the RIGHT (the leftmost entries are client-controlled). TRUSTED_PROXY_HOPS=0 ignores XFF.
 *       Setting only TRUSTED_PROXY_HOPS implies CLIENT_IP_HEADER=x-forwarded-for.
 *   CLIENT_IP_HEADER=x-real-ip | x-vercel-forwarded-for | cf-connecting-ip | …: a single-value header that the
 *       platform OVERWRITES. X-Real-IP is ignored unless it is the configured header.
 *   CLIENT_IP_HEADER=none: the app is exposed directly (no proxy) — no header is trusted.
 *   Neither set: development / tests → x-forwarded-for with 1 hop (next dev fills it with the socket address);
 *       PRODUCTION → fail-safe, the same as "none" (S2 residual): an unconfigured deployment never trusts a header a
 *       client may have written; it logs a one-time [security] warning instead.
 *
 * When no trusted IP is available:
 *   - development / tests → the shared key "local";
 *   - production → a per-browser key from the signed httpOnly cookie `magarit_rl` (issued by guard()). Clients that
 *     drop or forge it get a fresh key per request and are held only by the per-route global ceilings in guard().
 */

export const RL_SESSION_COOKIE = "magarit_rl";
export const RL_SESSION_MAX_AGE_SEC = 24 * 3600;

export type ClientIdentity =
  /** IP (or IPv6 /64) from the configured trusted header */
  | { source: "ip"; key: string }
  /** production fallback: valid signed session cookie */
  | { source: "session"; key: string }
  /** production fallback: no valid cookie → a fresh session (guard() issues it as a cookie) */
  | { source: "anonymous"; key: string; cookieValue: string }
  /** development / tests without a trusted IP */
  | { source: "local"; key: "local" };

const isProd = () => process.env.NODE_ENV === "production";

let warnedConfig = false;
let warnedNoIp = false;
function warnOnce(kind: "config" | "no-ip", msg: string) {
  if (kind === "config" ? warnedConfig : warnedNoIp) return;
  if (kind === "config") warnedConfig = true;
  else warnedNoIp = true;
  console.warn(`[security] ${msg}`);
}

function ipConfig(): { header: string | null; hops: number } {
  const rawHeader = (process.env.CLIENT_IP_HEADER ?? "").trim().toLowerCase();
  const rawHops = (process.env.TRUSTED_PROXY_HOPS ?? "").trim();
  if (!rawHeader && !rawHops) {
    if (!isProd()) return { header: "x-forwarded-for", hops: 1 };
    warnOnce(
      "config",
      "CLIENT_IP_HEADER / TRUSTED_PROXY_HOPS are not set. Fail-safe: no client IP header is trusted in production (as with CLIENT_IP_HEADER=none) — rate limits use a signed per-browser cookie plus per-route global ceilings. Set CLIENT_IP_HEADER (and TRUSTED_PROXY_HOPS) for this host to get per-IP limits (see docs/PLATFORM.md).",
    );
    return { header: null, hops: 0 };
  }
  const hops = rawHops === "" ? 1 : Math.max(0, Math.floor(Number(rawHops)) || 0);
  if (!rawHeader) return { header: "x-forwarded-for", hops };
  if (rawHeader === "none") return { header: null, hops };
  if (!/^[a-z0-9-]{1,64}$/.test(rawHeader)) {
    warnOnce("config", `CLIENT_IP_HEADER="${rawHeader.slice(0, 64)}" is not a valid header name — no client IP header is trusted.`);
    return { header: null, hops };
  }
  return { header: rawHeader, hops };
}

/** First 4 hextets of an IPv6 address (clients usually control a whole /64). */
function ipv6Prefix64(s: string): string {
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [];
  let groups = h;
  if (tail !== undefined) {
    const t = tail ? tail.split(":") : [];
    const width = (xs: string[]) => xs.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
    groups = [...h, ...Array<string>(Math.max(0, 8 - width(h) - width(t))).fill("0"), ...t];
  }
  return groups
    .slice(0, 4)
    .map((g) => (parseInt(g, 16) || 0).toString(16))
    .join(":");
}

/** Validate/normalize an address from a header: strips ports, zone ids, IPv4-mapped prefixes; IPv6 → /64. */
export function normalizeIp(raw: string): string | null {
  let s = raw.trim();
  if (!s || s.length > 100) return null;
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(s);
  if (bracketed) s = bracketed[1];
  else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(s)) s = s.slice(0, s.lastIndexOf(":"));
  s = s.replace(/%.*$/, "");
  const v = isIP(s);
  if (v === 4) return s;
  if (v !== 6) return null;
  const lower = s.toLowerCase();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
  if (mapped) return mapped[1];
  return `${ipv6Prefix64(lower)}::/64`;
}

/** The client IP from the configured trusted header, or null. */
export function trustedClientIp(req: Request): string | null {
  const { header, hops } = ipConfig();
  if (!header) return null;
  const value = req.headers.get(header);
  if (!value) return null;
  const chain = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!chain.length) return null;
  if (header === "x-forwarded-for") {
    // TRUSTED_PROXY_HOPS=0 → no proxy appends XFF → nothing in it can be trusted. Fewer entries than hops →
    // the request did not pass through all our proxies → the remaining entry is client-controlled.
    if (hops === 0 || chain.length < hops) return null;
    return normalizeIp(chain[chain.length - hops]);
  }
  // single-value headers are overwritten by the platform; if a list arrives, the last entry is the most trusted one
  return normalizeIp(chain[chain.length - 1]);
}

let fallbackSecret: string | null = null;
function sessionSecret(): string {
  const env = (process.env.RATE_LIMIT_SECRET || process.env.AUDIT_SALT || process.env.ADMIN_SESSION_SECRET || "").trim();
  if (env) return env;
  fallbackSecret ??= randomBytes(32).toString("hex"); // per process: cookies are re-issued after a restart
  return fallbackSecret;
}

function signSession(id: string): string {
  return createHmac("sha256", sessionSecret()).update(`rl:${id}`).digest("base64url").slice(0, 22);
}

function verifySessionCookie(value: string | null): string | null {
  if (!value) return null;
  const m = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/.exec(value);
  if (!m) return null;
  const expected = Buffer.from(signSession(m[1]));
  const given = Buffer.from(m[2]);
  return expected.length === given.length && timingSafeEqual(expected, given) ? m[1] : null;
}

/** Read one cookie from the request's Cookie header (works in route handlers and in unit tests). */
export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() !== name) continue;
    const v = part.slice(i + 1).trim();
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  }
  return null;
}

const identities = new WeakMap<Request, ClientIdentity>();

/** Who is this request from, for rate limiting? Memoized per Request (one fresh session id per anonymous request). */
export function clientIdentity(req: Request): ClientIdentity {
  const cached = identities.get(req);
  if (cached) return cached;
  let id: ClientIdentity;
  const ip = trustedClientIp(req);
  if (ip) id = { source: "ip", key: ip };
  else if (!isProd()) id = { source: "local", key: "local" };
  else {
    // Only worth a warning when a header IS configured but this request lacks a usable value (proxy bypassed or
    // misconfigured). With "none" / the unconfigured fail-safe, the cookie fallback is the intended mode.
    if (ipConfig().header)
      warnOnce(
        "no-ip",
        `A production request carried no usable client IP in the configured header (CLIENT_IP_HEADER=${process.env.CLIENT_IP_HEADER || "x-forwarded-for"}). Rate limits fall back to a per-browser cookie plus per-route global ceilings — check that the proxy sets it.`,
      );
    const sid = verifySessionCookie(readCookie(req, RL_SESSION_COOKIE));
    if (sid) id = { source: "session", key: `sid:${sid}` };
    else {
      const fresh = randomBytes(16).toString("base64url");
      id = { source: "anonymous", key: `sid:${fresh}`, cookieValue: `${fresh}.${signSession(fresh)}` };
    }
  }
  identities.set(req, id);
  return id;
}

/** Rate-limit key (an IP, "sid:<session>", or "local"). Used only for rate limiting / hashed audit — never stored raw. */
export function clientKey(req: Request): string {
  return clientIdentity(req).key;
}

/** Test hook: re-arm the one-time warnings. */
export function __resetClientIdentityWarningsForTests() {
  warnedConfig = false;
  warnedNoIp = false;
}

/* ───────────────────────── Responses ───────────────────────── */

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonOk<T extends object>(body: T, init?: ResponseInit) {
  return NextResponse.json(body, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) } });
}

/* ───────────────────────── Bodies ───────────────────────── */

/**
 * Read a request body into memory with a hard BYTE cap. Streams chunk by chunk (works for chunked bodies without
 * Content-Length) and cancels the stream as soon as the cap is crossed. Returns null when over the cap.
 */
export async function readBodyCapped(req: Request, maxBytes: number): Promise<Uint8Array | null> {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > maxBytes) return null;
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out;
}

const TOO_LARGE = "הבקשה גדולה מדי";

/**
 * Parse a JSON body with a byte cap and a zod schema. Returns [data, errorResponse].
 * The body is streamed through readBodyCapped → 413 as soon as `maxBytes` BYTES are exceeded (never buffered whole).
 */
export async function parseJson<T>(req: Request, schema: ZodType<T>, maxBytes = 256_000): Promise<[T, null] | [null, NextResponse]> {
  let bytes: Uint8Array | null;
  try {
    bytes = await readBodyCapped(req, maxBytes);
  } catch {
    return [null, jsonError(400, "גוף הבקשה אינו JSON תקין")];
  }
  if (!bytes) return [null, jsonError(413, TOO_LARGE)];
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return [null, jsonError(400, "גוף הבקשה אינו JSON תקין")];
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return [null, jsonError(422, "נתונים לא תקינים", { issues: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) })];
  return [parsed.data, null];
}

/**
 * Read an `application/x-www-form-urlencoded` body (HTML form posts) with a hard BYTE cap — never `req.formData()`,
 * which buffers the whole body first (N1). Multipart is refused: our forms post urlencoded.
 *   → URLSearchParams | "too-large" (cap crossed: the stream is cancelled at once) | "unsupported" (other type)
 */
export async function readFormCapped(req: Request, maxBytes: number): Promise<URLSearchParams | "too-large" | "unsupported"> {
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  if (!/^application\/x-www-form-urlencoded\s*(;|$)/.test(ct)) return "unsupported";
  let bytes: Uint8Array | null;
  try {
    bytes = await readBodyCapped(req, maxBytes);
  } catch {
    return "unsupported"; // aborted / broken stream
  }
  if (!bytes) return "too-large";
  return new URLSearchParams(new TextDecoder("utf-8").decode(bytes));
}

/* ───────────────────────── Origin ───────────────────────── */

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
