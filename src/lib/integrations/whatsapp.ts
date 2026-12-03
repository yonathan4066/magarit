import "server-only";
import { writeOutbox } from "./outbox";
import { envMode, fetchWithTimeout, type DeliveryResult } from "./types";

/**
 * WhatsApp Business Cloud API (Meta). LIVE when WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID are set.
 * Business-initiated messages require an approved TEMPLATE and the customer's opt-in — we only notify
 * the Magarit team (WHATSAPP_NOTIFY_TO), never customers, until opt-in flows are designed. MOCK: outbox only.
 */
export interface WhatsAppMessage {
  to: string; // E.164
  template: string;
  params: string[];
  refId?: string;
}

export async function sendWhatsApp(msg: WhatsAppMessage): Promise<DeliveryResult> {
  const preview = { to: msg.to, template: msg.template, language: "he", params: msg.params };
  if (envMode("WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID") === "mock") {
    await writeOutbox({ channel: "whatsapp", mode: "mock", status: "mocked", tag: msg.template, to: [msg.to], refId: msg.refId }, { content: JSON.stringify(preview, null, 2), ext: "json" });
    return { status: "mocked", provider: "mock-outbox" };
  }
  const res = await fetchWithTimeout(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: msg.to.replace(/^\+/, ""),
      type: "template",
      template: { name: msg.template, language: { code: "he" }, components: [{ type: "body", parameters: msg.params.map((text) => ({ type: "text", text })) }] },
    }),
  });
  const status = res?.ok ? "sent" : "failed";
  await writeOutbox({ channel: "whatsapp", mode: "live", status, tag: msg.template, to: [msg.to], refId: msg.refId, ...(status === "failed" ? { error: res ? `http ${res.status}` : "network" } : {}) }, { content: JSON.stringify(preview, null, 2), ext: "json" });
  return { status, provider: "whatsapp-cloud", ...(status === "failed" ? { error: res ? `http ${res.status}` : "network" } : {}) };
}

/** Team notification number (E.164). Unset → no WhatsApp notification even in LIVE mode. */
export function whatsappTeamNumber(): string | null {
  const n = (process.env.WHATSAPP_NOTIFY_TO || "").trim();
  return /^\+?\d{9,15}$/.test(n) ? n : null;
}
