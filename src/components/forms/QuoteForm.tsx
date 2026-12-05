"use client";

import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";
import { LeadForm, type FormTone, type LeadDelivery } from "./LeadForm";

export interface QuoteFormProps {
  /** the Studio project — saved to /api/projects and attached to the lead (salesperson gets the full spec) */
  project?: ProjectSpec;
  /** optional chat transcript to store with the project (kept private; not shown on share links) */
  transcript?: ChatMessage[];
  onSubmitted?: (r: { leadId: string; delivery: LeadDelivery; projectId?: string; city?: string }) => void;
  /** single-column, tighter — for side panels / chat blocks */
  compact?: boolean;
  /** "night" for dark surfaces (Studio) */
  tone?: FormTone;
  title?: string;
  intro?: string;
  className?: string;
}

/**
 * Quote request form (E2/E3). Success state appears ONLY after the server confirms (2xx + ok:true) and states
 * truthfully whether the team was emailed ("נשלח") or the lead was only stored in demo mode ("מצב הדגמה").
 */
export function QuoteForm({ project, transcript, onSubmitted, compact, tone, title, intro, className }: QuoteFormProps) {
  return (
    <LeadForm
      kind="quote"
      project={project}
      transcript={transcript}
      onSubmitted={onSubmitted}
      compact={compact}
      tone={tone}
      title={title ?? "בקשת הצעת מחיר"}
      intro={intro ?? "השאירו פרטים ונחזור אליכם עם הצעה מסודרת. המחיר נקבע רק אחרי בדיקה של איש מקצוע — בלי הפתעות."}
      className={className}
    />
  );
}
