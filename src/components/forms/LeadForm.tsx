"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { nanoid } from "nanoid";
import { AlertTriangle, Check, Info, Loader2, Phone, Mail } from "lucide-react";
import type { ChatMessage, ProjectSpec } from "@/lib/agent/types";
import { business } from "@/lib/site";
import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics/track";
import { getAttribution } from "@/lib/analytics/attribution";
import { EMAIL_RE, normalizeIsraeliPhone } from "./phone";
import { saveProjectClient } from "./project-client";
import { dims } from "@/components/studio/labels";

export type LeadKind = "contact" | "quote";
export type LeadDelivery = "sent" | "mocked";
export type FormTone = "day" | "night";

export interface LeadFormProps {
  kind: LeadKind;
  project?: ProjectSpec;
  transcript?: ChatMessage[];
  compact?: boolean;
  tone?: FormTone;
  title?: string;
  intro?: string;
  submitLabel?: string;
  onSubmitted?: (r: { leadId: string; delivery: LeadDelivery; projectId?: string; city?: string }) => void;
  className?: string;
}

type Fields = { name: string; phone: string; email: string; company: string; city: string; message: string; consentMarketing: boolean; website: string };
type FieldKey = "name" | "phone" | "email" | "message";
type Errors = Partial<Record<FieldKey, string>>;
type Status = { s: "idle" } | { s: "sending" } | { s: "success"; delivery: LeadDelivery; customerCopy?: string; projectUrl?: string } | { s: "error"; message: string; saved: boolean };

const EMPTY: Fields = { name: "", phone: "", email: "", company: "", city: "", message: "", consentMarketing: false, website: "" };

/** Mirrors the server's anti-bot minimum fill time (lead-rules MIN_FILL_MS = 2500). A fast (autofill) submit
 *  waits out the remainder quietly behind the spinner instead of failing with an error. */
const MIN_FILL_MS = 2600;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function validate(kind: LeadKind, f: Fields, hasProject: boolean): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = "נא להזין שם (לפחות 2 תווים)";
  if (!f.phone.trim()) e.phone = "נא להזין מספר טלפון";
  else if (!normalizeIsraeliPhone(f.phone)) e.phone = "מספר טלפון ישראלי לא תקין (לדוגמה 050-1234567)";
  const email = f.email.trim();
  if (email && !EMAIL_RE.test(email)) e.email = "כתובת דוא״ל לא תקינה";
  if (kind === "contact" && !hasProject && f.message.trim().length < 2) e.message = "ספרו לנו בקצרה במה נוכל לעזור";
  return e;
}

const ORDER: FieldKey[] = ["name", "phone", "email", "message"];

/** Shared engine of QuoteForm / ContactForm. Success is shown ONLY after a 2xx with ok:true (E3). */
export function LeadForm({ kind, project, transcript, compact, tone = "day", title, intro, submitLabel, onSubmitted, className }: LeadFormProps) {
  const uid = useId();
  const askCity = kind === "quote" && project?.installation?.needed === true;
  const [f, setF] = useState<Fields>(() => ({ ...EMPTY, city: project?.installation?.city ?? "" }));
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  /** fields the user actually edited — a blur without an edit (focus passing through) never shows an error (M4) */
  const dirty = useRef<Partial<Record<FieldKey, boolean>>>({});
  const [status, setStatus] = useState<Status>({ s: "idle" });
  const startedAt = useRef(0);
  const requestId = useRef("");
  const resultRef = useRef<HTMLDivElement>(null);
  const focusField = (k: FieldKey) => document.getElementById(`${uid}-${k}`)?.focus();
  const night = tone === "night";
  const hasProject = Boolean(project);

  useEffect(() => {
    startedAt.current = Date.now();
    requestId.current = nanoid(21);
    track(kind === "quote" ? "quote_form_viewed" : "contact_form_viewed", { has_project: hasProject });
  }, [kind, hasProject]);

  useEffect(() => {
    if (status.s === "success" || status.s === "error") resultRef.current?.focus();
  }, [status.s]);

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    const next = { ...f, [k]: v };
    setF(next);
    if ((ORDER as string[]).includes(k)) dirty.current[k as FieldKey] = true;
    if (touched[k as FieldKey]) setErrors(validate(kind, next, hasProject));
  };
  const blur = (k: FieldKey) => {
    // touched = edited, or a submit was attempted (that sets every field touched)
    if (!dirty.current[k] && !touched[k]) return;
    setTouched((t) => ({ ...t, [k]: true }));
    const all = validate(kind, f, hasProject);
    setErrors((prev) => ({ ...prev, [k]: all[k] }));
  };

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (status.s === "sending") return;
    const errs = validate(kind, f, hasProject);
    setErrors(errs);
    setTouched({ name: true, phone: true, email: true, message: true });
    const first = ORDER.find((k) => errs[k]);
    if (first) {
      focusField(first);
      return;
    }
    setStatus({ s: "sending" });

    // anti-bot floor: never punish a fast human (autofill) — wait out the rest silently
    const early = startedAt.current + MIN_FILL_MS - Date.now();
    if (early > 0) await sleep(early);

    const city = askCity ? f.city.trim().slice(0, 80) : "";
    const projectToSave: ProjectSpec | undefined =
      project && city ? { ...project, installation: { ...(project.installation ?? {}), city } } : project;

    let projectId: string | undefined;
    let projectUrl: string | undefined;
    let message = [f.message.trim(), city && `עיר / יישוב ההתקנה: ${city}`].filter(Boolean).join("\n");
    if (projectToSave) {
      const saved = await saveProjectClient(projectToSave, transcript);
      if (saved.ok) {
        projectId = saved.id;
        projectUrl = saved.url;
      } else {
        // never lose the spec: fall back to a compact text version inside the message
        // plain text for the team: the lead API rejects bidi isolates, so each number carries its own label
        // (reads width-first in any RTL viewer, M5)
        const spec = [projectToSave.productName, projectToSave.text && `«${projectToSave.text}»`, projectToSave.widthCm && projectToSave.heightCm && `רוחב ${projectToSave.widthCm} × גובה ${projectToSave.heightCm} ס״מ`, projectToSave.quantity && `כמות ${projectToSave.quantity}`].filter(Boolean).join(" · ");
        message = [message, spec && `מפרט מהסטודיו (לא נשמר כפרויקט): ${spec}`].filter(Boolean).join("\n").slice(0, 2000);
      }
    }

    const utm = getAttribution();
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          name: f.name.trim(),
          phone: f.phone.trim(),
          email: f.email.trim(),
          company: f.company.trim() || undefined,
          message: message || undefined,
          projectId,
          consentMarketing: f.consentMarketing,
          utm,
          website: f.website,
          startedAt: startedAt.current,
          requestId: requestId.current,
          page: window.location.pathname.slice(0, 200),
        }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; leadId?: string; delivery?: string; customerCopy?: string; error?: string; saved?: boolean; issues?: { path: string; message: string }[] } | null;
      if (res.ok && body?.ok && body.leadId && (body.delivery === "sent" || body.delivery === "mocked")) {
        setStatus({ s: "success", delivery: body.delivery, customerCopy: body.customerCopy, projectUrl });
        track(kind === "quote" ? "quote_requested" : "contact_submitted", { delivery: body.delivery, has_project: Boolean(projectId) });
        track("lead_submitted", { kind, delivery: body.delivery });
        onSubmitted?.({ leadId: body.leadId, delivery: body.delivery, projectId, city: city || undefined });
        return;
      }
      if (body?.issues?.length) {
        const map: Errors = {};
        for (const i of body.issues) if (ORDER.includes(i.path as FieldKey)) map[i.path as FieldKey] = i.message;
        if (Object.keys(map).length) {
          setErrors(map);
          setStatus({ s: "idle" });
          focusField(ORDER.find((k) => map[k])!);
          return;
        }
      }
      const msg = res.status === 429 ? "נשלחו כמה פניות בזמן קצר. נסו שוב בעוד כמה דקות, או התקשרו אלינו." : body?.error || "השליחה נכשלה.";
      setStatus({ s: "error", message: msg, saved: Boolean(body?.saved) });
      track("lead_failed", { kind, status: res.status });
    } catch {
      setStatus({ s: "error", message: "בעיית רשת — הפנייה לא נשלחה. בדקו את החיבור ונסו שוב.", saved: false });
      track("lead_failed", { kind, status: 0 });
    }
  }

  /* ─────────── styles ─────────── */
  const label = cn("block font-semibold", compact ? "text-sm" : "text-[0.95rem]", night ? "text-mist" : "text-ink");
  const input = (bad?: string) =>
    cn(
      "mt-1.5 block w-full rounded-[var(--radius-sm)] border px-3.5 text-base outline-none transition-[border-color,box-shadow]",
      compact ? "min-h-11 py-2" : "min-h-12 py-2.5",
      night ? "border-iron bg-graphite text-chalk placeholder:text-steel focus:border-amber focus:shadow-[0_0_0_3px_rgb(255_181_71/0.25)]" : "border-[#cfcac1] bg-chalk text-ink placeholder:text-steel focus:border-ink focus:shadow-[0_0_0_3px_rgb(10_10_11/0.08)]",
      bad && (night ? "border-[#ff9b8f]" : "border-danger"),
    );
  const help = cn("mt-1 text-sm", night ? "text-aluminium" : "text-iron");
  const err = cn("mt-1.5 flex items-start gap-1.5 text-sm font-medium", night ? "text-[#ff9b8f]" : "text-danger");
  const showErr = (k: FieldKey) => (touched[k] ? errors[k] : undefined);
  const describedBy = (k: string, hint?: boolean) => [hint && `${uid}-${k}-h`, showErr(k as FieldKey) && `${uid}-${k}-e`].filter(Boolean).join(" ") || undefined;

  /* ─────────── success ─────────── */
  if (status.s === "success") {
    const mocked = status.delivery === "mocked";
    return (
      <div ref={resultRef} tabIndex={-1} role="status" aria-live="polite" className={cn("rounded-[var(--radius-md)] border p-6 outline-none", night ? "border-iron bg-graphite text-chalk" : "border-line bg-chalk text-ink", className)}>
        <div className={cn("grid size-11 place-items-center rounded-full", mocked ? (night ? "bg-carbon text-amber" : "bg-paper text-amber-deep") : night ? "bg-amber text-ink" : "bg-ink text-chalk")}>
          {mocked ? <Info aria-hidden className="size-5" strokeWidth={1.75} /> : <Check aria-hidden className="size-5" strokeWidth={2} />}
        </div>
        <h3 className="mt-4 text-xl font-extrabold tracking-tight">{mocked ? "נשמר במצב הדגמה — לא נשלח מייל בפועל" : kind === "quote" ? "הבקשה נשלחה לצוות מאגרית" : "הפנייה נשלחה לצוות מאגרית"}</h3>
        {mocked ? (
          <p className={cn("mt-2 leading-relaxed", night ? "text-mist" : "text-iron")}>
            הפנייה נשמרה במערכת, אבל שליחת מיילים אינה מחוברת בסביבה זו (מצב הדגמה) — הצוות <strong>לא</strong> קיבל הודעה. לפנייה אמיתית התקשרו{" "}
            <a href={`tel:${business.phone.e164}`} className="num font-bold underline underline-offset-4">
              {business.phone.display}
            </a>{" "}
            או כתבו ל-
            <a href={`mailto:${business.leadsEmail}`} className="font-bold underline underline-offset-4">
              {business.leadsEmail}
            </a>
            .
          </p>
        ) : (
          <p className={cn("mt-2 leading-relaxed", night ? "text-mist" : "text-iron")}>
            נחזור אליכם בהקדם לטלפון שהשארתם.
            {status.customerCopy === "sent" && f.email ? ` סיכום ${kind === "quote" ? "הפרויקט" : "הפנייה"} נשלח גם אל ${f.email}.` : ""}
          </p>
        )}
        {status.projectUrl && (
          <p className="mt-4">
            <Link href={status.projectUrl} className={cn("font-semibold underline underline-offset-4", night ? "text-amber" : "text-amber-deep")}>
              לצפייה בפרויקט השמור
            </Link>
          </p>
        )}
      </div>
    );
  }

  const sending = status.s === "sending";
  const btn = cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-7 text-base font-bold transition disabled:cursor-wait disabled:opacity-70",
    night ? "bg-amber text-ink hover:bg-amber-soft" : "bg-ink text-chalk hover:bg-graphite",
    compact && "w-full",
  );

  return (
    <form noValidate onSubmit={submit} aria-busy={sending} aria-labelledby={title ? `${uid}-t` : undefined} className={cn(night ? "text-chalk" : "text-ink", className)}>
      {title && (
        <h3 id={`${uid}-t`} className={cn("font-extrabold tracking-tight", compact ? "text-lg" : "text-h3")}>
          {title}
        </h3>
      )}
      {intro && <p className={cn("mt-2 leading-relaxed", night ? "text-mist" : "text-iron")}>{intro}</p>}

      {project && <ProjectChip project={project} night={night} />}

      <div className={cn("mt-5 grid gap-4", !compact && "sm:grid-cols-2")}>
        <div>
          <label htmlFor={`${uid}-name`} className={label}>
            שם מלא <span aria-hidden>*</span>
          </label>
          <input
            id={`${uid}-name`}
            name="name"
            autoComplete="name"
            required
            maxLength={80}
            value={f.name}
            onChange={(e) => set("name", e.target.value)}
            onBlur={() => blur("name")}
            aria-invalid={Boolean(showErr("name"))}
            aria-describedby={describedBy("name")}
            className={input(showErr("name"))}
          />
          <FieldError id={`${uid}-name-e`} msg={showErr("name")} cls={err} />
        </div>
        <div>
          <label htmlFor={`${uid}-phone`} className={label}>
            טלפון <span aria-hidden>*</span>
          </label>
          <input
            id={`${uid}-phone`}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            required
            maxLength={30}
            placeholder="050-1234567"
            value={f.phone}
            onChange={(e) => set("phone", e.target.value)}
            onBlur={() => blur("phone")}
            aria-invalid={Boolean(showErr("phone"))}
            aria-describedby={describedBy("phone")}
            className={cn(input(showErr("phone")), "text-right")}
          />
          <FieldError id={`${uid}-phone-e`} msg={showErr("phone")} cls={err} />
        </div>
        <div>
          <label htmlFor={`${uid}-email`} className={label}>
            דוא״ל <span className={cn("font-normal", night ? "text-aluminium" : "text-steel")}>(רשות)</span>
          </label>
          <input
            id={`${uid}-email`}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            dir="ltr"
            maxLength={254}
            value={f.email}
            onChange={(e) => set("email", e.target.value)}
            onBlur={() => blur("email")}
            aria-invalid={Boolean(showErr("email"))}
            aria-describedby={describedBy("email", kind === "quote")}
            className={cn(input(showErr("email")), "text-right")}
          />
          {kind === "quote" && !showErr("email") && (
            <p id={`${uid}-email-h`} className={help}>
              נשלח לכם עותק אם תמלאו.
            </p>
          )}
          <FieldError id={`${uid}-email-e`} msg={showErr("email")} cls={err} />
        </div>
        <div>
          <label htmlFor={`${uid}-company`} className={label}>
            שם העסק / החברה <span className={cn("font-normal", night ? "text-aluminium" : "text-steel")}>(רשות)</span>
          </label>
          <input id={`${uid}-company`} name="company" autoComplete="organization" maxLength={120} value={f.company} onChange={(e) => set("company", e.target.value)} className={input()} />
        </div>
        {askCity && (
          <div>
            <label htmlFor={`${uid}-city`} className={label}>
              עיר / יישוב ההתקנה <span className={cn("font-normal", night ? "text-aluminium" : "text-steel")}>(רשות)</span>
            </label>
            <input
              id={`${uid}-city`}
              name="city"
              autoComplete="address-level2"
              maxLength={80}
              value={f.city}
              onChange={(e) => set("city", e.target.value)}
              aria-describedby={`${uid}-city-h`}
              className={input()}
            />
            <p id={`${uid}-city-h`} className={help}>
              עוזר לנו לתאם מדידה והתקנה.
            </p>
          </div>
        )}
        <div className={cn(!compact && "sm:col-span-2")}>
          <label htmlFor={`${uid}-message`} className={label}>
            {kind === "quote" ? "הערות לצוות" : "במה נוכל לעזור?"} {kind === "contact" && !hasProject ? <span aria-hidden>*</span> : <span className={cn("font-normal", night ? "text-aluminium" : "text-steel")}>(רשות)</span>}
          </label>
          <textarea
            id={`${uid}-message`}
            name="message"
            rows={compact ? 3 : 4}
            maxLength={2000}
            value={f.message}
            onChange={(e) => set("message", e.target.value)}
            onBlur={() => blur("message")}
            placeholder={kind === "quote" ? "מועד רצוי, שאלות…" : "למשל: שלט מואר לחזית חנות, 4 מטר, בעיר…"}
            aria-invalid={Boolean(showErr("message"))}
            aria-describedby={describedBy("message")}
            className={cn(input(showErr("message")), "resize-y leading-relaxed")}
          />
          <FieldError id={`${uid}-message-e`} msg={showErr("message")} cls={err} />
        </div>
      </div>

      {/* honeypot — invisible to people and assistive tech */}
      <div aria-hidden="true" className="absolute -start-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor={`${uid}-website`}>אתר אינטרנט</label>
        <input id={`${uid}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
      </div>

      <div className="mt-5 flex items-start gap-3">
        <input
          id={`${uid}-consent`}
          type="checkbox"
          checked={f.consentMarketing}
          onChange={(e) => set("consentMarketing", e.target.checked)}
          className={cn("mt-0.5 size-5 shrink-0 cursor-pointer", night ? "accent-[var(--color-amber)]" : "accent-[var(--color-ink)]")}
        />
        <label htmlFor={`${uid}-consent`} className={cn("cursor-pointer text-sm leading-relaxed", night ? "text-mist" : "text-iron")}>
          אשמח לקבל מדי פעם עדכונים והצעות ממאגרית מימד בדוא״ל. לא חובה — אפשר להסיר בכל עת.
        </label>
      </div>

      <p className={cn("mt-3 text-xs leading-relaxed", night ? "text-aluminium" : "text-steel")}>
        הפרטים ישמשו לטיפול בפנייה שלכם בלבד, בהתאם ל
        <Link href="/privacy" className="underline underline-offset-2">
          מדיניות הפרטיות
        </Link>
        . שדות המסומנים ב-* הם חובה.
      </p>

      {status.s === "error" && (
        <div ref={resultRef} tabIndex={-1} role="alert" className={cn("mt-5 rounded-[var(--radius-sm)] border p-4 outline-none", night ? "border-[#ff9b8f]/60 bg-[#2a1614] text-chalk" : "border-danger/40 bg-[#fdf1ef] text-ink")}>
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle aria-hidden className={cn("mt-0.5 size-5 shrink-0", night ? "text-[#ff9b8f]" : "text-danger")} strokeWidth={1.75} />
            <span>{status.message}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <a href={`tel:${business.phone.e164}`} className="inline-flex items-center gap-1.5 underline underline-offset-4">
              <Phone aria-hidden className="size-4" strokeWidth={1.75} />
              <span className="num">{business.phone.display}</span>
            </a>
            <a href={`mailto:${business.leadsEmail}`} className="inline-flex items-center gap-1.5 underline underline-offset-4">
              <Mail aria-hidden className="size-4" strokeWidth={1.75} />
              {business.leadsEmail}
            </a>
          </div>
        </div>
      )}

      <div className={cn("mt-6 flex flex-wrap items-center gap-4", compact && "block")}>
        <button type="submit" disabled={sending} className={btn}>
          {sending ? (
            <>
              <Loader2 aria-hidden className="size-5 animate-spin" />
              שולח…
            </>
          ) : status.s === "error" ? (
            "נסו לשלוח שוב"
          ) : (
            (submitLabel ?? (kind === "quote" ? "שליחת בקשה להצעת מחיר" : "שליחת פנייה"))
          )}
        </button>
        {!compact && <p className={cn("text-sm", night ? "text-aluminium" : "text-steel")}>אין התחייבות. נציג אנושי עובר על כל בקשה.</p>}
      </div>
      <p className="sr-only" aria-live="polite">
        {sending ? "שולח את הפנייה" : ""}
      </p>
    </form>
  );
}

function FieldError({ id, msg, cls }: { id: string; msg?: string; cls: string }) {
  if (!msg) return null;
  return (
    <p id={id} className={cls}>
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      <span>{msg}</span>
    </p>
  );
}

function ProjectChip({ project, night }: { project: ProjectSpec; night: boolean }) {
  // dims(): width-first LTR isolate — the same order as the workspace beside this form (M5)
  const facts = [project.productName, project.text && `«${project.text}»`, dims(project) ?? null, project.quantity ? `${project.quantity} יח׳` : null].filter(Boolean) as string[];
  return (
    <div className={cn("mt-4 rounded-[var(--radius-sm)] border px-4 py-3 text-sm", night ? "border-iron bg-carbon text-mist" : "border-line bg-paper text-iron")}>
      <p className={cn("font-semibold", night ? "text-chalk" : "text-ink")}>המפרט שבניתם יצורף לבקשה</p>
      {facts.length > 0 && <p className="mt-0.5">{facts.join(" · ")}</p>}
    </div>
  );
}
