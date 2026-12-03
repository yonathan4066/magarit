import "server-only";
import { log } from "./store";

/**
 * Append-only audit trail (admin logins, approvals, deletions, lead submissions).
 * Never stores secrets or full PII — only ids, actions and minimal context.
 */
export interface AuditEntry {
  ts: string;
  action:
    | "admin.login"
    | "admin.login_failed"
    | "admin.logout"
    | "project.created"
    | "project.updated"
    | "project.deleted"
    | "approval.signed"
    | "lead.created"
    | "lead.delivery_failed"
    | "lead.status_changed"
    | "upload.created"
    | "upload.deleted";
  actor: "customer" | "admin" | "system";
  target?: string;
  detail?: Record<string, string | number | boolean | null | undefined>;
  /** truncated SHA-256 of the client IP — enough to correlate abuse, not to identify */
  ipHash?: string;
}

export const auditLog = log<AuditEntry>("audit");

export async function audit(entry: Omit<AuditEntry, "ts">): Promise<void> {
  try {
    await auditLog.append({ ts: new Date().toISOString(), ...entry });
  } catch {
    /* audit must never break the request, but should never silently fail in prod: wire to monitoring */
  }
}
