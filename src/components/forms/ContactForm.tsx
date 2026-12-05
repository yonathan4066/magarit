"use client";

import { LeadForm, type FormTone, type LeadDelivery } from "./LeadForm";

export interface ContactFormProps {
  onSubmitted?: (r: { leadId: string; delivery: LeadDelivery }) => void;
  compact?: boolean;
  tone?: FormTone;
  title?: string;
  intro?: string;
  className?: string;
}

/** General contact form (F2) → magarit4066@gmail.com (LIVE with RESEND_API_KEY; MOCK outbox otherwise). */
export function ContactForm({ onSubmitted, compact, tone, title, intro, className }: ContactFormProps) {
  return <LeadForm kind="contact" onSubmitted={onSubmitted} compact={compact} tone={tone} title={title} intro={intro} className={className} submitLabel="שליחת פנייה" />;
}
