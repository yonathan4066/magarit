import { nanoid } from "nanoid";

/** All storage ids (projects, uploads, leads, approvals) must match this — path traversal is impossible by construction. */
export const ID_RE = /^[A-Za-z0-9_-]{10,40}$/;

export function isValidId(id: unknown): id is string {
  return typeof id === "string" && ID_RE.test(id);
}

/** Unguessable id (nanoid 21 ≈ 126 bits). */
export function newId(size = 21): string {
  return nanoid(size);
}

/** Constant-time string comparison (tokens, signatures). */
export function safeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
