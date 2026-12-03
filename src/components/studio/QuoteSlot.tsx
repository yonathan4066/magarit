"use client";

import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";
import { QuoteForm } from "@/components/forms/QuoteForm";
import type { LeadDelivery } from "@/components/forms/LeadForm";

export interface QuoteSubmitted {
  leadId: string;
  delivery: LeadDelivery;
  projectId?: string;
}

/** Single integration point for Agent F's QuoteForm (success state only after the server confirms — E3). */
export function QuoteSlot({
  project,
  transcript,
  onSubmitted,
  compact,
  tone = "night",
  title,
  intro,
}: {
  project?: ProjectSpec;
  transcript?: ChatMessage[];
  onSubmitted?: (r: QuoteSubmitted) => void;
  compact?: boolean;
  tone?: "night" | "day";
  title?: string;
  intro?: string;
}) {
  return <QuoteForm project={project} transcript={transcript} onSubmitted={onSubmitted} compact={compact} tone={tone} title={title} intro={intro} />;
}

/** Truthful confirmation copy for a submitted quote request. */
export function deliveryMessage(d: LeadDelivery): string {
  return d === "sent" ? "בקשת הצעת המחיר נשלחה לצוות מאגרית" : "הבקשה נשמרה במערכת (מצב הדגמה — שליחת מייל אמיתית לא מחוברת עדיין)";
}
