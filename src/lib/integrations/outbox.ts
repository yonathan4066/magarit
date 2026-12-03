import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR, ensureDir, log } from "@/lib/server/store";
import { isValidId, newId } from "@/lib/server/ids";

/**
 * MOCK delivery sink: every message that WOULD be sent (email / WhatsApp / CRM webhook) is written here
 * and rendered in /admin/outbox exactly as it would be delivered. Nothing leaves the machine.
 */
export const OUTBOX_DIR = path.join(DATA_DIR, "outbox");

export interface OutboxEntry {
  id: string;
  ts: string;
  channel: "email" | "whatsapp" | "crm";
  mode: "mock" | "live";
  status: "mocked" | "sent" | "failed";
  tag: string;
  to: string[];
  subject?: string;
  refId?: string;
  /** file name inside OUTBOX_DIR holding the full payload (HTML for email, JSON otherwise) */
  file?: string;
  error?: string;
}

export const outboxLog = log<OutboxEntry>("outbox");

export async function writeOutbox(entry: Omit<OutboxEntry, "id" | "ts" | "file">, body?: { content: string; ext: "html" | "json" | "txt" }): Promise<OutboxEntry> {
  const id = newId();
  let file: string | undefined;
  if (body) {
    await ensureDir(OUTBOX_DIR);
    file = `${id}.${body.ext}`;
    await fs.writeFile(path.join(OUTBOX_DIR, file), body.content, "utf8");
  }
  const full: OutboxEntry = { id, ts: new Date().toISOString(), ...entry, ...(file ? { file } : {}) };
  await outboxLog.append(full);
  return full;
}

export async function readOutboxFile(entry: OutboxEntry): Promise<string | null> {
  if (!entry.file || !isValidId(entry.id) || !/^[A-Za-z0-9_-]{10,40}\.(html|json|txt)$/.test(entry.file)) return null;
  try {
    return await fs.readFile(path.join(OUTBOX_DIR, entry.file), "utf8");
  } catch {
    return null;
  }
}
