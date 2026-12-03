"use client";

import Link from "next/link";
import { ArrowUpLeft, MessageCircle, Phone, ShieldCheck, UserRound } from "lucide-react";
import type { ProjectSpec, UserAction } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { handoffLinks } from "./contact";
import { STAGES, projectTitle, stageIndex } from "./labels";
import { SpecSheet } from "./SpecSheet";
import type { SavedInfo } from "./useStudioSession";
import { VisualizerSlot } from "./VisualizerSlot";
import { track } from "@/components/composer/client-lib";

/* ───────── stage stepper ───────── */

export function StageStepper({ stage, className }: { stage: ProjectSpec["stage"]; className?: string }) {
  const cur = stageIndex(stage);
  return (
    <ol className={cn("flex items-start", className)} aria-label="שלבי הפרויקט">
      {STAGES.map((s, i) => {
        const done = i < cur;
        const now = i === cur;
        return (
          <li key={s.id} className="relative flex flex-1 flex-col items-center gap-2" aria-current={now ? "step" : undefined}>
            {i > 0 && (
              <span
                aria-hidden
                className={cn("absolute top-[5px] end-1/2 h-px w-full", i <= cur ? "bg-aluminium/60" : "bg-iron/60")}
              />
            )}
            <span
              aria-hidden
              className={cn(
                "relative z-10 size-[11px] rounded-full border transition-all duration-700 ease-out-expo",
                now && "border-amber bg-amber shadow-[0_0_14px_2px_rgb(255_181_71/0.55)]",
                done && "border-aluminium bg-aluminium",
                !now && !done && "border-iron bg-ink",
              )}
            />
            <span className={cn("text-[0.6875rem] leading-none whitespace-nowrap", now ? "text-chalk" : done ? "text-aluminium" : "text-steel")}>
              <span className="hidden xl:inline">{s.label}</span>
              <span className="xl:hidden">{s.short}</span>
              <span className="sr-only">{now ? " (שלב נוכחי)" : done ? " (הושלם)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ───────── visualization panel ───────── */

export function VisualPanel({
  project,
  onPatchLocal,
  onReplaceFile,
  variant = "panel",
  className,
}: {
  project: ProjectSpec;
  onPatchLocal: (p: Partial<ProjectSpec>) => void;
  onReplaceFile?: (file: File) => Promise<string | null>;
  variant?: "panel" | "full" | "compact";
  className?: string;
}) {
  const ready = project.journey !== "general" || !!project.style || !!project.text || !!project.productId;
  if (!ready)
    return (
      <div className={cn("relative grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-md border border-iron/50 bg-night", className)}>
        {/* a calm, unlit wall — no fake dimension line, no "— ס״מ" */}
        <span aria-hidden className="absolute inset-x-[18%] top-[38%] h-[18%] rounded-[3px] border border-iron/40 bg-graphite/40" />
        <div className="relative mt-[22%] max-w-xs px-6 text-center">
          <p className="text-[0.9375rem] text-mist">כאן תופיע ההדמיה</p>
          <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-steel">ספרו בשיחה מה תרצו לשלט — והשלט ייבנה כאן, במידות ובחומרים שתבחרו.</p>
        </div>
      </div>
    );
  return (
    <VisualizerSlot
      project={project}
      variant={variant}
      onPatch={onPatchLocal}
      onSnapshot={(png) => onPatchLocal({ visualizationUrl: png })}
      onReplaceFile={onReplaceFile}
      className={className}
    />
  );
}

/* ───────── pricing status — never a made-up number ───────── */

export function PricingStatus({
  project,
  pricingMethod,
  onRequestQuote,
  busy,
  demo,
}: {
  project: ProjectSpec;
  pricingMethod?: string;
  onRequestQuote: () => void;
  busy?: boolean;
  /** the request was stored in demo mode — nobody was notified, so never say "received" */
  demo?: boolean;
}) {
  const requested = project.stage === "quote-requested";
  const missing = project.missing ?? [];
  return (
    <section aria-labelledby="pricing-h" className="rounded-md border border-iron/60 bg-night p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="pricing-h" className="text-[0.8125rem] text-steel">
            מחיר
          </p>
          <p className="mt-1 text-[1.0625rem] font-medium text-chalk">
            {/* m1: in demo mode the warning (with phone / WhatsApp) lives once, on the quote card in the chat —
                here a short neutral status line, never "received" and never a second alarm */}
            {requested ? (demo ? "נשמר במצב הדגמה" : "בקשת הצעת המחיר נשלחה לצוות") : "הצעת מחיר תוכן ע״י צוות מאגרית"}
          </p>
        </div>
        <ShieldCheck className="mt-1 size-5 shrink-0 text-aluminium" strokeWidth={1.25} aria-hidden />
      </div>
      <p className="mt-2 text-[0.8125rem] leading-relaxed text-steel">
        {requested
          ? demo
            ? "המפרט שמור כאן ובסיכום הפרויקט."
            : "הצוות יעבור על המפרט ויחזור אליכם עם הצעה מסודרת. לא יבוצע חיוב וייצור ללא אישורכם."
          : "אין כאן מחיר אוטומטי: כל הצעה נבנית לפי המפרט המלא ונבדקת ע״י איש מקצוע."}
      </p>
      {pricingMethod && (
        <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[0.8125rem]">
          <span className="text-steel">שיטת תמחור:</span>
          <span className="text-mist">{pricingMethod}</span>
        </p>
      )}
      {!requested && missing.length > 0 && (
        <div className="mt-3">
          <p className="text-[0.8125rem] text-steel">מה עוד חסר להצעה:</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {missing.map((m) => (
              <li key={m} className="rounded-xs border border-iron/70 px-2 py-0.5 text-xs text-mist">
                {m}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!requested && (
        <button
          type="button"
          aria-disabled={busy || undefined}
          onClick={() => !busy && onRequestQuote()}
          className="mt-4 inline-flex items-center gap-1.5 text-sm text-amber underline decoration-amber/30 underline-offset-[6px] transition-colors hover:decoration-amber aria-disabled:opacity-50"
        >
          בקשת הצעת מחיר
          <ArrowUpLeft className="size-4" aria-hidden />
        </button>
      )}
    </section>
  );
}

/* ───────── human handoff strip ───────── */

export function HumanStrip({ project, saved, className }: { project: ProjectSpec; saved?: SavedInfo; className?: string }) {
  const l = handoffLinks(project, saved && typeof window !== "undefined" ? new URL(saved.url, window.location.origin).toString() : undefined);
  return (
    <section className={cn("rounded-md border border-iron/60 p-5", project.needsHuman ? "border-amber/40 bg-graphite" : "bg-night", className)}>
      <p className="flex items-center gap-2 text-[0.9375rem] font-medium text-chalk">
        <UserRound className="size-4 text-aluminium" strokeWidth={1.5} aria-hidden />
        {project.needsHuman ? "כדאי שנציג יעבור על זה איתכם" : "מעדיפים לדבר עם אדם?"}
      </p>
      {project.humanReason && <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-mist">{project.humanReason}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={l.tel}
          onClick={() => track("handoff_clicked", { channel: "phone", where: "workspace" })}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-iron px-4 text-sm text-mist transition-colors hover:border-aluminium/60 hover:text-chalk"
        >
          <Phone className="size-4" strokeWidth={1.5} aria-hidden />
          <span className="num">{l.phoneDisplay}</span>
        </a>
        <a
          href={l.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("handoff_clicked", { channel: "whatsapp", where: "workspace" })}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-iron px-4 text-sm text-mist transition-colors hover:border-aluminium/60 hover:text-chalk"
        >
          <MessageCircle className="size-4" strokeWidth={1.5} aria-hidden />
          וואטסאפ
        </a>
      </div>
    </section>
  );
}

/* ───────── desktop workspace ───────── */

export function Workspace({
  project,
  busy,
  saved,
  pricingMethod,
  onEdit,
  onPatchLocal,
  onRequestQuote,
  onReplaceFile,
  chatHasHandoff,
  quoteDemo,
}: {
  project: ProjectSpec;
  busy: boolean;
  saved?: SavedInfo;
  pricingMethod?: string;
  onEdit: (a: UserAction) => void;
  onPatchLocal: (p: Partial<ProjectSpec>) => void;
  onRequestQuote: () => void;
  onReplaceFile?: (file: File) => Promise<string | null>;
  /** the conversation already shows an expert/handoff card — don't repeat it here */
  chatHasHandoff?: boolean;
  quoteDemo?: boolean;
}) {
  // m5: the display name (no "(Front-Lit)" / internal parentheticals) — the full catalog name stays in the spec rows
  const title = projectTitle(project);
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-6 px-8 pt-6 pb-16 xl:px-12">
      <StageStepper stage={project.stage} />

      <section id="studio-visual" aria-label="הדמיה" className="scroll-mt-6">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            <p className="text-[0.8125rem] text-steel">הדמיה רעיונית</p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-chalk">{title}</h2>
          </div>
        </div>
        <VisualPanel project={project} onPatchLocal={onPatchLocal} onReplaceFile={onReplaceFile} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <section aria-labelledby="spec-h" className="rounded-md border border-iron/60 bg-night p-5">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="spec-h" className="text-[1.0625rem] font-medium text-chalk">
              מפרט
            </h2>
            <span className="text-xs text-steel">לחצו על ✎ כדי לשנות כל החלטה</span>
          </div>
          <SpecSheet project={project} onEdit={onEdit} busy={busy} />
        </section>
        <div className="flex flex-col gap-6">
          <PricingStatus project={project} pricingMethod={pricingMethod} onRequestQuote={onRequestQuote} busy={busy} demo={quoteDemo} />
          {saved && (
            <Link
              href={saved.url}
              className="group flex items-center justify-between rounded-md border border-iron/60 bg-night p-5 text-sm text-mist transition-colors hover:border-aluminium/50 hover:text-chalk"
            >
              <span>
                <span className="block text-[0.8125rem] text-steel">הפרויקט נשמר</span>
                סיכום פרויקט להדפסה ושיתוף
              </span>
              <ArrowUpLeft className="size-4 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
            </Link>
          )}
          {(!chatHasHandoff || quoteDemo) && <HumanStrip project={project} saved={saved} />}
        </div>
      </div>
    </div>
  );
}
