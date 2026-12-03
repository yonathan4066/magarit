import "server-only";
import { writeOutbox } from "./outbox";
import { envMode, fetchWithTimeout, type DeliveryResult } from "./types";

/**
 * CRM hand-off (H5) via a generic webhook (Make / Zapier / HubSpot workflow / Monday).
 * LIVE when CRM_WEBHOOK_URL (https only) is set; optional CRM_WEBHOOK_SECRET is sent as X-Webhook-Secret.
 * MOCK: payload written to the outbox. The payload carries the lead + score + sales summary.
 */
export interface CrmLeadPayload {
  event: "lead.created";
  leadId: string;
  createdAt: string;
  kind: string;
  contact: { name: string; phone: string; email?: string; company?: string };
  score: number;
  tier: string;
  needsHuman: boolean;
  summary: string;
  projectUrl?: string;
  utm?: Record<string, string>;
  consentMarketing: boolean;
}

export async function pushLeadToCrm(payload: CrmLeadPayload): Promise<DeliveryResult> {
  const url = (process.env.CRM_WEBHOOK_URL || "").trim();
  if (envMode("CRM_WEBHOOK_URL") === "mock" || !url.startsWith("https://")) {
    await writeOutbox({ channel: "crm", mode: "mock", status: "mocked", tag: payload.event, to: ["CRM webhook"], refId: payload.leadId }, { content: JSON.stringify(payload, null, 2), ext: "json" });
    return { status: "mocked", provider: "mock-outbox" };
  }
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(process.env.CRM_WEBHOOK_SECRET ? { "X-Webhook-Secret": process.env.CRM_WEBHOOK_SECRET } : {}) },
    body: JSON.stringify(payload),
  });
  const status = res?.ok ? "sent" : "failed";
  await writeOutbox({ channel: "crm", mode: "live", status, tag: payload.event, to: [new URL(url).host], refId: payload.leadId }, { content: JSON.stringify(payload, null, 2), ext: "json" });
  return { status, provider: "crm-webhook", ...(status === "failed" ? { error: res ? `http ${res.status}` : "network" } : {}) };
}
