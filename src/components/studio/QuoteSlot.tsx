"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, MessageCircle, Phone, TriangleAlert } from "lucide-react";
import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";
import { QuoteForm } from "@/components/forms/QuoteForm";
import type { LeadDelivery } from "@/components/forms/LeadForm";
import { cn } from "@/lib/utils";
import { track } from "@/components/composer/client-lib";
import { handoffLinks } from "./contact";
import { projectRef } from "./labels";

export interface QuoteSubmitted {
  leadId: string;
  delivery: LeadDelivery;
  projectId?: string;
  /** installation city typed in the form (only when installation is needed) */
  city?: string;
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

/** Truthful one-line confirmation copy (plain text, e.g. for transcripts). */
export function deliveryMessage(d: LeadDelivery): string {
  return d === "sent"
    ? "בקשת הצעת המחיר נשלחה לצוות מאגרית"
    : "נשמר במצב הדגמה — לא נשלח מייל בפועל, והצוות לא קיבל הודעה";
}

/**
 * The confirmation after a quote request — the same truth as the contact page:
 * "sent" only when the server says the team was emailed; otherwise a warning with real phone / WhatsApp fallbacks,
 * and no "what happens next" promises.
 */
export function DeliveryNotice({
  delivery,
  project,
  projectUrl,
  tone = "night",
  className,
  headline,
  detail,
  where = "quote-demo",
  focusOnMount,
}: {
  delivery: LeadDelivery;
  project?: ProjectSpec;
  /** relative (resolved on the client) or absolute (server-rendered pages — same on server and client) */
  projectUrl?: string;
  tone?: "night" | "day";
  className?: string;
  /** not-sent card only: replaces the default headline / explanation (e.g. on the saved project page) */
  headline?: string;
  detail?: string;
  where?: string;
  /** replaces a form that just submitted: take focus if it was lost to <body> (the form's button unmounted — closure N-D) */
  focusOnMount?: boolean;
}) {
  const day = tone === "day";
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const a = document.activeElement;
    if (focusOnMount && (!a || a === document.body)) rootRef.current?.focus({ preventScroll: true });
  }, [focusOnMount]);
  const focusProps = focusOnMount ? { ref: rootRef, tabIndex: -1 } : {};
  const abs = !projectUrl
    ? undefined
    : /^https?:\/\//.test(projectUrl)
      ? projectUrl
      : typeof window !== "undefined"
        ? new URL(projectUrl, window.location.origin).toString()
        : undefined;
  const l = handoffLinks(project, abs);
  const ref = project ? projectRef(project.id) : undefined;

  if (delivery === "sent")
    return (
      <div {...focusProps} role="status" className={cn("rounded-md border px-4 py-4 text-sm leading-relaxed outline-none", day ? "border-line bg-chalk text-ink" : "border-iron/60 bg-graphite text-mist", className)}>
        <p className={cn("flex items-start gap-2 font-semibold", day ? "text-ink" : "text-chalk")}>
          <CheckCircle2 className={cn("mt-0.5 size-4 shrink-0", day ? "text-ok" : "text-amber")} aria-hidden />
          {deliveryMessage("sent")}
        </p>
        {ref && (
          <p className={cn("mt-1 ps-6", day ? "text-iron" : "text-steel")}>
            מספר פרויקט <span className="num">{ref}</span> · נחזור אליכם לטלפון שהשארתם.
          </p>
        )}
        <p className={cn("mt-3 ps-6 font-medium", day ? "text-ink" : "text-chalk")}>מה קורה עכשיו</p>
        <ol className={cn("mt-1 grid gap-0.5 ps-6", day ? "text-iron" : "text-mist")}>
          <li>
            <span className="num">1.</span> איש מקצוע עובר על המפרט והקבצים
          </li>
          <li>
            <span className="num">2.</span> הצעת מחיר מסודרת לפי המפרט המלא
          </li>
          <li>
            <span className="num">3.</span> סקיצה לאישור לפני כל ייצור
          </li>
        </ol>
      </div>
    );

  const btn = cn(
    "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-300",
    day ? "border-ink/25 text-ink hover:border-ink" : "border-amber/50 text-chalk hover:border-amber",
  );
  return (
    <div
      {...focusProps}
      role="status"
      className={cn(
        "rounded-md border border-s-2 px-4 py-4 text-sm leading-relaxed outline-none",
        day ? "border-warn/40 border-s-warn bg-chalk text-ink" : "border-amber/40 border-s-amber bg-graphite text-mist",
        className,
      )}
    >
      <p className={cn("flex items-start gap-2 font-semibold", day ? "text-ink" : "text-amber-soft")}>
        <TriangleAlert className={cn("mt-0.5 size-4 shrink-0", day ? "text-warn" : "text-amber")} aria-hidden />
        {headline ?? "נשמר במצב הדגמה — לא נשלח מייל בפועל"}
      </p>
      <p className={cn("mt-1.5 ps-6", day ? "text-iron" : "text-mist")}>
        {detail ?? (
          <>
            הבקשה נשמרה במערכת, אבל שליחת מיילים אינה מחוברת בסביבה זו — הצוות <strong className={day ? "text-ink" : "text-chalk"}>לא</strong> קיבל הודעה. לבקשה
            אמיתית התקשרו או כתבו לנו:
          </>
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2 ps-6">
        <a href={l.tel} className={btn} onClick={() => track("handoff_clicked", { channel: "phone", where })}>
          <Phone className="size-4" strokeWidth={1.5} aria-hidden />
          <span className="num">{l.phoneDisplay}</span>
        </a>
        <a href={l.whatsapp} target="_blank" rel="noopener noreferrer" className={btn} onClick={() => track("handoff_clicked", { channel: "whatsapp", where })}>
          <MessageCircle className="size-4" strokeWidth={1.5} aria-hidden />
          וואטסאפ עם סיכום הפרויקט
        </a>
      </div>
    </div>
  );
}
