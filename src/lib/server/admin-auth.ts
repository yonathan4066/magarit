import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clientIdentity, readCookie, type ClientIdentity } from "./http";
import { hitCount, rateLimit } from "./rate-limit";

/**
 * Local back-office auth (/admin).
 *  - Password: ADMIN_PASSWORD. Dev fallback "magarit-admin" ONLY when NODE_ENV !== "production".
 *    In production the admin is DISABLED without ADMIN_PASSWORD, or when it is shorter than ADMIN_PASSWORD_MIN_LENGTH
 *    (logged once as a [security] warning).
 *  - Session: HMAC-SHA256 signed cookie `<exp>.<nonce>.<sig>`; httpOnly, SameSite=Strict, Secure in production, path=/admin, 8h.
 *  - Secret: ADMIN_SESSION_SECRET, else derived from the password (changing the password revokes all sessions).
 *  - Login throttling (N3): see adminLoginGate().
 * LOCAL: single shared password. Production: SSO / per-user accounts + 2FA.
 */
export const ADMIN_COOKIE = "magarit_admin";
export const ADMIN_TTL_SEC = 8 * 3600;
export const ADMIN_PASSWORD_MIN_LENGTH = 12;
const DEV_FALLBACK = "magarit-admin";

const isProd = () => process.env.NODE_ENV === "production";
let warnedWeak = false;

/** Why the admin is disabled in this environment, or null when it is enabled. */
export function adminDisabledReason(): "unset" | "weak" | null {
  const env = (process.env.ADMIN_PASSWORD || "").trim();
  if (!env) return isProd() ? "unset" : null;
  if (isProd() && [...env].length < ADMIN_PASSWORD_MIN_LENGTH) {
    if (!warnedWeak) {
      warnedWeak = true;
      console.warn(`[security] ADMIN_PASSWORD is shorter than ${ADMIN_PASSWORD_MIN_LENGTH} characters — /admin is DISABLED in production until a stronger password is set.`);
    }
    return "weak";
  }
  return null;
}

export function adminPassword(): string | null {
  if (adminDisabledReason()) return null;
  const env = (process.env.ADMIN_PASSWORD || "").trim();
  if (env) return env;
  return isProd() ? null : DEV_FALLBACK;
}

export function adminEnabled(): boolean {
  return adminPassword() !== null;
}

export function usingDevFallback(): boolean {
  return !(process.env.ADMIN_PASSWORD || "").trim() && !isProd();
}

function secret(): string | null {
  const pw = adminPassword();
  if (!pw) return null;
  return (process.env.ADMIN_SESSION_SECRET || "").trim() || createHash("sha256").update(`magarit-admin-session:${pw}`).digest("hex");
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

/* ───────────────────────── Login throttling (N3) ─────────────────────────
 * 1. Per client: ADMIN_LOGIN_PER_CLIENT attempts (right or wrong) per client key — as before.
 * 2. Global: ADMIN_LOGIN_FAILURES failed logins across all clients mark the login as "under attack". That is a
 *    SIGNAL, not a lock: while it holds, an attempt is refused only when it comes from
 *      - a client key (IPv6: its /48) that has itself failed in the window, or
 *      - a free-to-mint identity (cookie fallback: no trusted client IP), which cannot be told apart from a fresh one,
 *    UNLESS the browser holds a trusted-device cookie from an earlier successful login (signed with the admin secret
 *    and bound to the current password; Path=/admin/api/login).
 *    So the real admin can still log in — from their usual browser always, and from any clean IP when the deployment
 *    has a trusted client-IP header — while a brute force gets ONE guess per fresh IP (/48 for IPv6) per window once
 *    the ceiling is reached, on top of the per-client limit before it. The failure markers live in the never-evicted
 *    store, so a flood of other keys cannot wash them out.
 * RATE_LIMIT_SCALE scales 1 and 2 (not the one-failure marker).
 */
export const ADMIN_LOGIN_PER_CLIENT = { limit: 10, windowMs: 15 * 60_000 };
export const ADMIN_LOGIN_FAILURES = { limit: 30, windowMs: 15 * 60_000 };
export const ADMIN_DEVICE_COOKIE = "magarit_admin_device";
export const ADMIN_DEVICE_TTL_SEC = 30 * 24 * 3600;
const FAIL_KEY = "admin-login-failures";

/** The global failure ceiling is reached (the login is under a brute-force attack). */
export function adminLoginUnderAttack(): boolean {
  return !rateLimit(FAIL_KEY, { ...ADMIN_LOGIN_FAILURES, global: true, peek: true }).ok;
}

/** Failure-marker scope: the client key, widened to the /48 for IPv6 (one holder controls 65 536 /64s). */
function failureScope(id: ClientIdentity): string {
  const v6 = /^([0-9a-f]+:[0-9a-f]+:[0-9a-f]+):[0-9a-f]+::\/64$/.exec(id.key);
  return `admin-login-failed:${v6 ? `${v6[1]}::/48` : id.key}`;
}

/** Identities that cost the client something real (an IP address / prefix). Cookie-fallback ids are free to mint. */
const costly = (id: ClientIdentity) => id.source === "ip" || id.source === "local";

function devicePasswordTag(): string {
  return createHash("sha256").update(`magarit-admin-device:${adminPassword() ?? ""}`).digest("base64url").slice(0, 16);
}

/** A new trusted-device cookie value `<id>.<sig>` (null when the admin is disabled). */
export function createDeviceValue(): string | null {
  const key = secret();
  if (!key) return null;
  const id = randomBytes(16).toString("base64url");
  return `${id}.${sign(`device:${id}:${devicePasswordTag()}`, key)}`;
}

/** The device id of a valid trusted-device cookie value, else null. */
export function verifyDeviceValue(value: string | null | undefined): string | null {
  const key = secret();
  if (!key || !value) return null;
  const m = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!m) return null;
  const expected = Buffer.from(sign(`device:${m[1]}:${devicePasswordTag()}`, key));
  const given = Buffer.from(m[2]);
  return expected.length === given.length && timingSafeEqual(expected, given) ? m[1] : null;
}

export function deviceCookieOptions() {
  return { httpOnly: true, sameSite: "strict" as const, secure: isProd(), path: "/admin/api/login", maxAge: ADMIN_DEVICE_TTL_SEC };
}

export type LoginGate = { ok: true; device: string | null } | { ok: false; reason: "rate" | "locked" };

/**
 * Pre-check for one login attempt (before the body is read). Counts the attempt against the per-client limit
 * (the trusted device's own bucket when the browser holds one), then applies the "under attack" rule above.
 */
export function adminLoginGate(req: Request): LoginGate {
  const device = verifyDeviceValue(readCookie(req, ADMIN_DEVICE_COOKIE));
  const id = clientIdentity(req);
  const rl = rateLimit(`admin-login:${device ? `device:${device}` : id.key}`, ADMIN_LOGIN_PER_CLIENT);
  if (!rl.ok) return { ok: false, reason: "rate" };
  if (!device && adminLoginUnderAttack() && (!costly(id) || hitCount(failureScope(id), { global: true }) > 0)) return { ok: false, reason: "locked" };
  return { ok: true, device };
}

/** Record a failed login: the global signal + this client's failure marker. */
export function recordAdminLoginFailure(req: Request): void {
  rateLimit(FAIL_KEY, { ...ADMIN_LOGIN_FAILURES, global: true });
  const id = clientIdentity(req);
  // markers only for costly identities: a cookie-fallback id is refused under attack anyway, and must not let an
  // attacker grow the never-evicted store with free ids
  if (costly(id)) rateLimit(failureScope(id), { limit: 1, windowMs: ADMIN_LOGIN_FAILURES.windowMs, global: true });
}

/** Constant-time password check. Pure: throttling is adminLoginGate() / recordAdminLoginFailure(). */
export function checkPassword(candidate: string): boolean {
  const pw = adminPassword();
  if (!pw) return false;
  if (typeof candidate !== "string" || candidate.length > 200) return false;
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(pw).digest();
  return timingSafeEqual(a, b);
}

export function createSessionValue(now = Date.now()): string | null {
  const key = secret();
  if (!key) return null;
  const payload = `${Math.floor(now / 1000) + ADMIN_TTL_SEC}.${randomBytes(12).toString("base64url")}`;
  return `${payload}.${sign(payload, key)}`;
}

export function verifySessionValue(value: string | undefined, now = Date.now()): boolean {
  const key = secret();
  if (!key || !value) return false;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  const [exp, nonce, sig] = parts;
  if (!/^\d{9,12}$/.test(exp) || Number(exp) * 1000 < now) return false;
  const expected = Buffer.from(sign(`${exp}.${nonce}`, key));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function sessionCookieOptions() {
  return { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/admin", maxAge: ADMIN_TTL_SEC };
}

export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verifySessionValue(jar.get(ADMIN_COOKIE)?.value);
}

/** Test hook: re-arm the one-time weak-password warning. */
export function __resetAdminAuthWarningsForTests() {
  warnedWeak = false;
}

/** Server-component guard: redirects to the login page when not authenticated. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}
