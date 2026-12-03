import "server-only";
import type { ProjectSpec } from "@/lib/agent/types";
import { collection, log } from "./store";
import { newId } from "./ids";
import { displayIsraeliPhone, normalizeIsraeliPhone, projectSummaryLines, salesSummary, scoreLead, TIER_LABEL, type LeadInput, type LeadTier } from "./lead-rules";
import { customerSummaryEmail, leadNotificationEmail, type LeadEmailData } from "./email-templates";
import { getProject, setProjectStatus } from "./projects";
import { emailProvider, leadsInbox } from "@/lib/integrations/email";
import { pushLeadToCrm } from "@/lib/integrations/crm";
import { sendWhatsApp, whatsappTeamNumber } from "@/lib/integrations/whatsapp";
import { envMode, type DeliveryStatus } from "@/lib/integrations/types";
import { SITE_URL } from "@/lib/site";

export interface LeadRecord {
  id: string;
  requestId?: string;
  kind: "contact" | "quote";
  createdAt: string;
  updatedAt: string;
  name: string;
  phone: string; // E.164
  email?: string;
  company?: string;
  message?: string;
  projectId?: string;
  consentMarketing: boolean;
  consentMarketingAt?: string;
  utm?: Record<string, string>;
  page?: string;
  score: number;
  tier: LeadTier;
  needsHuman: boolean;
  reasons: string[];
  summary: string;
  delivery: { team: DeliveryStatus; customer: DeliveryStatus | "skipped"; provider: string; attempts: number; error?: string };
  status: "new" | "contacted" | "quoted" | "won" | "lost";
}

export const leads = collection<LeadRecord>("leads");
export const spamLog = log<{ ts: string; reason: string; kind: string }>("spam");

export type CreateLeadResult = { lead: LeadRecord; delivery: DeliveryStatus };

function emailData(lead: LeadRecord, project: ProjectSpec | null): LeadEmailData {
  return {
    leadId: lead.id,
    kind: lead.kind,
    name: lead.name,
    phoneDisplay: displayIsraeliPhone(lead.phone),
    phoneE164: lead.phone,
    email: lead.email,
    company: lead.company,
    message: lead.message,
    score: lead.score,
    tier: lead.tier,
    tierLabel: TIER_LABEL[lead.tier],
    needsHuman: lead.needsHuman,
    reasons: lead.reasons,
    specLines: project ? projectSummaryLines(project) : [],
    projectId: lead.projectId,
    consentMarketing: lead.consentMarketing,
    utm: lead.utm,
    createdAt: lead.createdAt,
  };
}

/** Deliver the team notification (+ customer copy on success). Updates the stored lead with the real outcome. */
async function deliver(lead: LeadRecord, project: ProjectSpec | null): Promise<LeadRecord> {
  const provider = emailProvider();
  const data = emailData(lead, project);
  const team = leadNotificationEmail(data);
  const teamRes = await provider.send({
    to: [leadsInbox()],
    subject: team.subject,
    html: team.html,
    text: team.text,
    replyTo: lead.email || undefined,
    tag: lead.kind === "quote" ? "lead-notification" : "contact-notification",
    refId: lead.id,
  });
  let customer: DeliveryStatus | "skipped" = "skipped";
  // customer copy only after the team actually got (or, in demo mode, would have got) the lead
  if (teamRes.status !== "failed" && lead.email) {
    const c = customerSummaryEmail(data);
    const cRes = await provider.send({ to: [lead.email], subject: c.subject, html: c.html, text: c.text, tag: lead.kind === "quote" ? "customer-summary" : "contact-confirmation", refId: lead.id });
    customer = cRes.status;
  }
  const updated: LeadRecord = {
    ...lead,
    updatedAt: new Date().toISOString(),
    delivery: { team: teamRes.status, customer, provider: teamRes.provider, attempts: lead.delivery.attempts + 1, ...(teamRes.error ? { error: teamRes.error } : {}) },
  };
  await leads.put(updated);
  return updated;
}

/**
 * Persist the lead FIRST (never lose it), then deliver. The returned `delivery` is the truth (E3):
 *  sent   → the email provider accepted the team notification
 *  mocked → demo mode: written to the outbox, NOT emailed
 *  failed → saved, but the team notification could not be sent
 * A retry with the same requestId re-attempts delivery on the same lead instead of duplicating it.
 */
export async function createLead(input: LeadInput): Promise<CreateLeadResult> {
  if (input.requestId) {
    const prev = (await leads.all()).find((l) => l.requestId === input.requestId);
    if (prev) {
      if (prev.delivery.team !== "failed") return { lead: prev, delivery: prev.delivery.team };
      const stored = prev.projectId ? await getProject(prev.projectId) : null;
      const again = await deliver(prev, stored?.project ?? null);
      return { lead: again, delivery: again.delivery.team };
    }
  }
  const phone = normalizeIsraeliPhone(input.phone)!;
  const stored = input.projectId ? await getProject(input.projectId) : null;
  const project = stored?.project ?? null;
  const sc = scoreLead(input, project);
  const now = new Date().toISOString();
  const email = input.email || undefined;
  const lead: LeadRecord = {
    id: newId(),
    ...(input.requestId ? { requestId: input.requestId } : {}),
    kind: input.kind,
    createdAt: now,
    updatedAt: now,
    name: input.name,
    phone,
    ...(email ? { email } : {}),
    ...(input.company ? { company: input.company } : {}),
    ...(input.message ? { message: input.message } : {}),
    ...(stored ? { projectId: stored.id } : {}),
    consentMarketing: Boolean(input.consentMarketing),
    ...(input.consentMarketing ? { consentMarketingAt: now } : {}),
    ...(input.utm && Object.keys(input.utm).length ? { utm: input.utm } : {}),
    ...(input.page ? { page: input.page } : {}),
    score: sc.score,
    tier: sc.tier,
    needsHuman: sc.needsHuman,
    reasons: sc.reasons,
    summary: salesSummary(input, phone, email, project, sc),
    delivery: { team: "failed", customer: "skipped", provider: "pending", attempts: 0 },
    status: "new",
  };
  await leads.put(lead);
  const delivered = await deliver(lead, project);
  if (stored && input.kind === "quote") await setProjectStatus(stored.id, "quote-requested");

  // side channels (never affect the user-facing truth): CRM webhook + WhatsApp alert for hot / human leads
  void pushLeadToCrm({
    event: "lead.created",
    leadId: lead.id,
    createdAt: now,
    kind: lead.kind,
    contact: { name: lead.name, phone, email, company: lead.company },
    score: lead.score,
    tier: lead.tier,
    needsHuman: lead.needsHuman,
    summary: lead.summary,
    projectUrl: stored ? `${SITE_URL}/project/${stored.id}` : undefined,
    utm: lead.utm,
    consentMarketing: lead.consentMarketing,
  }).catch(() => undefined);
  if (lead.tier === "hot" || lead.needsHuman) {
    const to = whatsappTeamNumber() ?? (envMode("WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID") === "mock" ? "WHATSAPP_NOTIFY_TO (לא הוגדר)" : null);
    if (to) void sendWhatsApp({ to, template: "new_lead_alert", params: [lead.name, displayIsraeliPhone(phone), `${lead.score}`, lead.kind === "quote" ? "הצעת מחיר" : "פנייה"], refId: lead.id }).catch(() => undefined);
  }
  return { lead: delivered, delivery: delivered.delivery.team };
}
