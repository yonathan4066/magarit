import "server-only";
import { business } from "@/lib/site";
import { writeOutbox } from "./outbox";
import { envMode, fetchWithTimeout, type DeliveryResult, type IntegrationMode } from "./types";

/**
 * EmailProvider (D-013).
 *  LIVE  — Resend REST API when RESEND_API_KEY is set (from: EMAIL_FROM).
 *  MOCK  — rendered HTML written to .data/outbox + log('outbox'); shown in /admin/outbox. Nothing is sent.
 */
export interface EmailMessage {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  tag: "lead-notification" | "customer-summary" | "contact-notification" | "contact-confirmation";
  refId?: string;
}

export interface EmailProvider {
  name: string;
  mode: IntegrationMode;
  send(msg: EmailMessage): Promise<DeliveryResult>;
}

export function leadsInbox(): string {
  return (process.env.LEADS_EMAIL_TO || "").trim() || business.leadsEmail;
}

class ResendProvider implements EmailProvider {
  name = "resend";
  mode: IntegrationMode = "live";
  async send(msg: EmailMessage): Promise<DeliveryResult> {
    const from = process.env.EMAIL_FROM || "Magarit Studio <onboarding@resend.dev>";
    const res = await fetchWithTimeout("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo, tags: [{ name: "type", value: msg.tag }] }),
    });
    if (!res) {
      await writeOutbox({ channel: "email", mode: "live", status: "failed", tag: msg.tag, to: msg.to, subject: msg.subject, refId: msg.refId, error: "network" }, { content: msg.html, ext: "html" });
      return { status: "failed", provider: this.name, error: "network" };
    }
    if (!res.ok) {
      await writeOutbox({ channel: "email", mode: "live", status: "failed", tag: msg.tag, to: msg.to, subject: msg.subject, refId: msg.refId, error: `http ${res.status}` }, { content: msg.html, ext: "html" });
      return { status: "failed", provider: this.name, error: `http ${res.status}` };
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    await writeOutbox({ channel: "email", mode: "live", status: "sent", tag: msg.tag, to: msg.to, subject: msg.subject, refId: msg.refId }, { content: msg.html, ext: "html" });
    return { status: "sent", provider: this.name, id: data.id };
  }
}

class MockEmailProvider implements EmailProvider {
  name = "mock-outbox";
  mode: IntegrationMode = "mock";
  async send(msg: EmailMessage): Promise<DeliveryResult> {
    try {
      const e = await writeOutbox({ channel: "email", mode: "mock", status: "mocked", tag: msg.tag, to: msg.to, subject: msg.subject, refId: msg.refId }, { content: msg.html, ext: "html" });
      return { status: "mocked", provider: this.name, id: e.id };
    } catch {
      return { status: "failed", provider: this.name, error: "outbox-write" };
    }
  }
}

/** Test hook: force a provider (e.g., a failing one) — never used in app code. */
let override: EmailProvider | null = null;
export function __setEmailProviderForTests(p: EmailProvider | null) {
  override = p;
}

export function emailProvider(): EmailProvider {
  if (override) return override;
  return envMode("RESEND_API_KEY") === "live" ? new ResendProvider() : new MockEmailProvider();
}
