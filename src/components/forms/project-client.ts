"use client";

import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";

/**
 * Client helpers for saved projects. The share token (write/delete/approve capability) lives ONLY in this
 * browser's localStorage under `magarit:project-token:<id>` — Studio (Agent B) should use these helpers.
 */
const tokenKey = (id: string) => `magarit:project-token:${id}`;

export function getProjectToken(id: string): string | null {
  try {
    return window.localStorage.getItem(tokenKey(id));
  } catch {
    return null;
  }
}

function setProjectToken(id: string, token: string) {
  try {
    window.localStorage.setItem(tokenKey(id), token);
  } catch {
    /* private mode — project still saved, but this browser can't update it later */
  }
}

export type SaveProjectResult = { ok: true; id: string; url: string; specHash: string; project: ProjectSpec } | { ok: false; error: string; code?: string };

/** Create or update the project on the server (upsert by project.id). */
export async function saveProjectClient(project: ProjectSpec, transcript?: ChatMessage[]): Promise<SaveProjectResult> {
  try {
    const token = getProjectToken(project.id);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { "x-share-token": token } : {}) },
      body: JSON.stringify({ project, ...(transcript ? { transcript } : {}) }),
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; id?: string; url?: string; shareToken?: string; specHash?: string; project?: ProjectSpec; error?: string; code?: string } | null;
    if (res.ok && body?.ok && body.id && body.shareToken) {
      setProjectToken(body.id, body.shareToken);
      return { ok: true, id: body.id, url: body.url ?? `/project/${body.id}`, specHash: body.specHash ?? "", project: body.project ?? project };
    }
    return { ok: false, error: body?.error || "שמירת הפרויקט נכשלה", code: body?.code };
  } catch {
    return { ok: false, error: "בעיית רשת — הפרויקט לא נשמר" };
  }
}

/** Delete the project and its uploads (requires the token stored in this browser). */
export async function deleteProjectClient(id: string): Promise<{ ok: boolean; error?: string }> {
  const token = getProjectToken(id);
  if (!token) return { ok: false, error: "אפשר למחוק פרויקט רק מהדפדפן שבו נוצר" };
  try {
    const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-share-token": token } });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (res.ok && body?.ok) {
      try {
        window.localStorage.removeItem(tokenKey(id));
      } catch {
        /* ignore */
      }
      return { ok: true };
    }
    return { ok: false, error: body?.error || "המחיקה נכשלה" };
  } catch {
    return { ok: false, error: "בעיית רשת — המחיקה לא בוצעה" };
  }
}

export type ApproveResult = { ok: true; approvalId: string; signedAt: string; hash: string; disclaimer: string } | { ok: false; error: string };

/** Local digital design approval (not a certified e-signature). */
export async function approveProjectClient(input: { projectId: string; signerName: string; version: number | string; specHash?: string }): Promise<ApproveResult> {
  const token = getProjectToken(input.projectId);
  try {
    const res = await fetch("/api/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { "x-share-token": token } : {}) },
      body: JSON.stringify({ ...input, agree: true }),
    });
    const body = (await res.json().catch(() => null)) as ({ ok?: boolean; error?: string } & Partial<Extract<ApproveResult, { ok: true }>>) | null;
    if (res.ok && body?.ok && body.approvalId) return { ok: true, approvalId: body.approvalId, signedAt: body.signedAt!, hash: body.hash!, disclaimer: body.disclaimer! };
    return { ok: false, error: body?.error || "האישור לא נשמר" };
  } catch {
    return { ok: false, error: "בעיית רשת — האישור לא נשמר" };
  }
}
