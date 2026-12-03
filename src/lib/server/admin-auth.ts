import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { rateLimit } from "./rate-limit";

/**
 * Local back-office auth (/admin).
 *  - Password: ADMIN_PASSWORD. Dev fallback "magarit-admin" ONLY when NODE_ENV !== "production".
 *    In production without ADMIN_PASSWORD the admin is DISABLED.
 *  - Session: HMAC-SHA256 signed cookie `<exp>.<nonce>.<sig>`; httpOnly, SameSite=Strict, Secure in production, path=/admin, 8h.
 *  - Secret: ADMIN_SESSION_SECRET, else derived from the password (changing the password revokes all sessions).
 * LOCAL: single shared password. Production: SSO / per-user accounts + 2FA.
 */
export const ADMIN_COOKIE = "magarit_admin";
export const ADMIN_TTL_SEC = 8 * 3600;
const DEV_FALLBACK = "magarit-admin";

export function adminPassword(): string | null {
  const env = (process.env.ADMIN_PASSWORD || "").trim();
  if (env) return env;
  return process.env.NODE_ENV !== "production" ? DEV_FALLBACK : null;
}

export function adminEnabled(): boolean {
  return adminPassword() !== null;
}

export function usingDevFallback(): boolean {
  return !(process.env.ADMIN_PASSWORD || "").trim() && process.env.NODE_ENV !== "production";
}

function secret(): string | null {
  const pw = adminPassword();
  if (!pw) return null;
  return (process.env.ADMIN_SESSION_SECRET || "").trim() || createHash("sha256").update(`magarit-admin-session:${pw}`).digest("hex");
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

/**
 * Global (keyless) ceiling on FAILED admin logins — holds even when an attacker rotates the per-client rate-limit key
 * (spoofed proxy headers, dropped cookies). While it is reached, every login is refused, including a correct password,
 * so a brute force cannot keep guessing; it clears when the window ends. RATE_LIMIT_SCALE applies.
 */
export const ADMIN_LOGIN_FAILURES = { limit: 30, windowMs: 15 * 60_000 };
const FAIL_KEY = "admin-login-failures";

export function adminLoginLocked(): boolean {
  return !rateLimit(FAIL_KEY, { ...ADMIN_LOGIN_FAILURES, global: true, peek: true }).ok;
}

function recordLoginFailure() {
  rateLimit(FAIL_KEY, { ...ADMIN_LOGIN_FAILURES, global: true });
}

export function checkPassword(candidate: string): boolean {
  const pw = adminPassword();
  if (!pw) return false;
  if (adminLoginLocked()) return false;
  if (typeof candidate !== "string" || candidate.length > 200) {
    recordLoginFailure();
    return false;
  }
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(pw).digest();
  const ok = timingSafeEqual(a, b);
  if (!ok) recordLoginFailure();
  return ok;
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

/** Server-component guard: redirects to the login page when not authenticated. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}
