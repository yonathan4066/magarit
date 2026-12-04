"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowUpLeft, Check, CheckCircle2, Copy, Info, Loader2, Mail, MessageCircle, Phone, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { track } from "@/components/composer/client-lib";
import { handoffLinks } from "../contact";
import { SpecSheet } from "../SpecSheet";
import { projectRef } from "../labels";
import { DeliveryNotice, QuoteSlot } from "../QuoteSlot";
import type { LeadDelivery } from "@/components/forms/LeadForm";
import type { BlockCtx, BlockOf } from "./types";
import { GhostButton, PrimaryButton } from "./ui";

/* ───────── visualization pointer ───────── */

const SceneThumb = dynamic(() => import("../SceneThumb"), {
  ssr: false,
  loading: () => <span aria-hidden className="absolute inset-0 animate-pulse bg-graphite motion-reduce:animate-none" />,
});

/** The first visual of the conversation (mobile): a 16:9 preview card in the stream — the WOW moment, one tap from the tab. */
export function VisualPreviewCard({ ctx, title, caption }: { ctx: Pick<BlockCtx, "project" | "isMobile" | "showVisual">; title?: string; caption?: string }) {
  return (
    <button
      type="button"
      data-testid="visual-preview-card"
      onClick={() => {
        ctx.showVisual();
        track("visualization_viewed", { from: "chat-card", device: ctx.isMobile ? "mobile" : "desktop" });
      }}
      className="group block w-full overflow-hidden rounded-md border border-iron/70 bg-graphite text-start transition-colors duration-300 hover:border-aluminium/50"
    >
      <span className="relative block aspect-video w-full overflow-hidden bg-ink">
        {/* always the live scene (the customer's current text, colours and photo) — a stored snapshot may be stale */}
        <SceneThumb project={ctx.project} id={ctx.project.id.slice(0, 6)} className="absolute inset-0 h-full w-full" />
        <span className="absolute top-2 start-2 rounded-xs bg-ink/80 px-1.5 py-0.5 text-[0.6875rem] font-medium text-mist">הדמיה רעיונית</span>
      </span>
      <span className="flex items-center gap-3 px-3.5 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-medium text-chalk">{title || "ההדמיה הראשונה מוכנה"}</span>
          <span className="mt-0.5 block text-[0.8125rem] leading-snug text-steel">{caption || "הקישו לצפייה — יום ולילה, צבע, תאורה וגודל"}</span>
        </span>
        <ArrowUpLeft className="size-4 shrink-0 text-steel transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
      </span>
    </button>
  );
}

export function VisualizationBlock({ block, ctx }: { block: BlockOf<"visualization">; ctx: BlockCtx }) {
  // mobile: the first visual of the conversation is a big inline preview (the visualizer itself lives in a tab)
  const firstVizMsg = ctx.transcript.find((m) => m.ui?.some((b) => b.type === "visualization"))?.id;
  if (ctx.isMobile && firstVizMsg === ctx.messageId) return <VisualPreviewCard ctx={ctx} title={block.title} caption={block.caption} />;
  return (
    <button
      type="button"
      onClick={() => {
        ctx.showVisual();
        track("visualization_viewed", { from: "chat-card", device: ctx.isMobile ? "mobile" : "desktop" });
      }}
      className="group flex w-full items-center gap-4 rounded-md border border-iron/70 bg-graphite p-3 text-start transition-colors duration-300 hover:border-aluminium/50"
    >
      <span className="relative grid h-14 w-[5.5rem] shrink-0 place-items-center overflow-hidden rounded-sm bg-ink">
        <SceneThumb project={ctx.project} id={`r${ctx.messageId.slice(-5)}`} focus="sign" className="absolute inset-0 h-full w-full" />
        <span aria-hidden className="absolute inset-0 rounded-sm ring-1 ring-inset ring-amber/30" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-medium text-chalk">{block.title || "ההדמיה עודכנה"}</span>
        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-steel">
          {block.caption || (ctx.isMobile ? "הקישו לצפייה בהדמיה" : "מוצגת בפאנל — שנו צבע, תאורה וגודל ותראו מיד")}
        </span>
      </span>
      <ArrowUpLeft className="size-4 shrink-0 text-steel transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
    </button>
  );
}

/* ───────── comparison table ───────── */

export function ComparisonBlock({ block }: { block: BlockOf<"comparison"> }) {
  return (
    // fits the chat column at any width (no hidden horizontal scroll — closure N-A): fixed layout, cells wrap
    <div>
      <table className="w-full table-fixed border-collapse text-[0.8125rem] [overflow-wrap:anywhere]">
        <thead>
          <tr>
            <th scope="col" className="w-[26%] pb-2 text-start font-normal text-steel sm:w-28">
              <span className="sr-only">מאפיין</span>
            </th>
            {block.columns.map((c) => (
              <th key={c} scope="col" className="pb-2 ps-3 text-start font-medium text-chalk">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((r) => (
            <tr key={r.label} className="border-t border-iron/50">
              <th scope="row" className="py-2.5 text-start font-normal text-steel">
                {r.label}
              </th>
              {r.values.map((v, i) => (
                <td key={i} className="py-2.5 ps-3 align-top text-mist">
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ───────── summary card ───────── */

export function SummaryBlock({ ctx }: { block: BlockOf<"summary">; ctx: BlockCtx }) {
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    track("summary_viewed", { journey: ctx.project.journey });
  }, [ctx.project.journey]);

  const save = async () => {
    setState("saving");
    const r = await ctx.save();
    setState(r ? "idle" : "error");
  };
  const share = async () => {
    if (!ctx.saved) return;
    const url = new URL(ctx.saved.url, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("העתיקו את הקישור:", url);
    }
  };

  return (
    <div className="overflow-hidden rounded-md border border-iron/70 bg-graphite">
      <div className="flex items-center justify-between border-b border-iron/50 px-4 py-3">
        <span className="text-[0.8125rem] text-steel">
          פרויקט <span className="num text-mist">{projectRef(ctx.project.id)}</span>
        </span>
        <span className="rounded-xs border border-iron px-1.5 py-0.5 text-[0.6875rem] text-aluminium">הדמיה רעיונית · טיוטה</span>
      </div>
      <div className="px-4 py-1">
        <SpecSheet project={ctx.project} collapsible={ctx.isMobile} />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-iron/50 px-4 py-3">
        {ctx.saved ? (
          <>
            <Link
              href={ctx.saved.url}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-amber px-5 text-sm font-medium text-ink transition-colors hover:bg-amber-soft"
            >
              לסיכום המלא
              <ArrowUpLeft className="size-4" aria-hidden />
            </Link>
            <GhostButton onClick={share}>
              {copied ? <Check className="size-4 text-amber" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "הקישור הועתק" : "העתקת קישור לשיתוף"}
            </GhostButton>
          </>
        ) : (
          <PrimaryButton onClick={save} disabled={state === "saving"} aria-busy={state === "saving"}>
            {state === "saving" && <Loader2 className="size-4 animate-spin" aria-hidden />}
            שמירה ופתיחת סיכום להדפסה
          </PrimaryButton>
        )}
        {state === "error" && (
          <p role="alert" className="text-xs text-amber-soft">
            השמירה נכשלה. נסו שוב.
          </p>
        )}
      </div>
    </div>
  );
}

/* ───────── quote form ───────── */

export function QuoteBlock({ block, ctx }: { block: BlockOf<"quote-form">; ctx: BlockCtx }) {
  const [delivery, setDelivery] = useState<LeadDelivery | null>(null);
  useEffect(() => {
    track("quote_form_viewed", { journey: ctx.project.journey });
  }, [ctx.project.journey]);
  // survives reloads: the answered label records whether it was really emailed or demo-stored
  const done: LeadDelivery | null = delivery ?? (ctx.answered ? (ctx.answered.includes(DEMO_MARK) ? "mocked" : "sent") : null);
  // focus moves only for a submit made now (delivery state) — never when an old transcript is restored on reload
  if (done) return <DeliveryNotice delivery={done} project={ctx.project} projectUrl={ctx.saved?.url} focusOnMount={!!delivery} />;
  return (
    <div className="rounded-md border border-iron/60 bg-graphite p-4 sm:p-5">
      <QuoteSlot
        project={ctx.project}
        transcript={ctx.transcript}
        compact
        tone="night"
        title={block.title}
        intro={block.note}
        onSubmitted={(r) => {
          setDelivery(r.delivery);
          track("quote_requested", { delivery: r.delivery });
          ctx.act({
            blockId: block.id,
            type: "submit",
            // the engine words its confirmation from this — never "sent" unless the server said so
            optionId: r.delivery,
            patch: {
              stage: "quote-requested",
              ...(r.city ? { installation: { ...(ctx.project.installation ?? {}), city: r.city } } : {}),
            },
            label: r.delivery === "sent" ? "שלחתי בקשה להצעת מחיר" : `שלחתי בקשה להצעת מחיר ${DEMO_MARK}`,
          });
        }}
      />
    </div>
  );
}

export const DEMO_MARK = "(מצב הדגמה)";

/* ───────── human handoff ───────── */

export function HandoffBlock({ block, ctx }: { block: BlockOf<"handoff">; ctx: BlockCtx }) {
  const url = ctx.saved && typeof window !== "undefined" ? new URL(ctx.saved.url, window.location.origin).toString() : undefined;
  const l = handoffLinks(ctx.project, url);
  const items = [
    { href: l.tel, icon: Phone, label: l.phoneDisplay, channel: "phone", num: true },
    { href: l.whatsapp, icon: MessageCircle, label: "וואטסאפ עם סיכום", channel: "whatsapp", external: true },
    { href: l.mailto, icon: Mail, label: "מייל", channel: "email" },
  ];
  return (
    <div className="rounded-md border border-iron/70 bg-graphite p-4">
      {block.reason && <p className="mb-3 text-[0.8125rem] leading-relaxed text-mist">{block.reason}</p>}
      <div className="flex flex-wrap gap-2">
        {items.map((it) => (
          <a
            key={it.channel}
            href={it.href}
            target={it.external ? "_blank" : undefined}
            rel={it.external ? "noopener noreferrer" : undefined}
            onClick={() => track("handoff_clicked", { channel: it.channel, where: "chat" })}
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-iron px-4 text-sm text-mist transition-colors duration-300 hover:border-aluminium/60 hover:text-chalk"
          >
            <it.icon className="size-4" strokeWidth={1.5} aria-hidden />
            <span className={cn(it.num && "num")}>{it.label}</span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-xs text-steel">הקישורים פותחים את האפליקציה שלכם — שום דבר לא נשלח אוטומטית.</p>
    </div>
  );
}

/* ───────── notice ───────── */

export function NoticeBlock({ block }: { block: BlockOf<"notice"> }) {
  const Icon = block.tone === "warning" ? TriangleAlert : block.tone === "success" ? CheckCircle2 : Info;
  return (
    <p
      role={block.tone === "warning" ? "note" : undefined}
      className={cn(
        "flex items-start gap-2.5 rounded-sm border-s-2 py-1.5 ps-3 text-[0.8125rem] leading-relaxed",
        block.tone === "warning" && "border-amber text-amber-soft",
        block.tone === "success" && "border-aluminium text-mist",
        block.tone === "info" && "border-iron text-steel",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden />
      <span>{block.text}</span>
    </p>
  );
}
