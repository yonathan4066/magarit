"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, PencilLine } from "lucide-react";
import type { ChoiceOption, ProjectSpec, UIBlock } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ChoicesBlock, MaterialBlock, RecommendationBlock, VariantsBlock } from "./ChoiceBlocks";
import { ColorBlock, DimensionsBlock, QuantityBlock, TextContentBlock } from "./InputBlocks";
import { UploadBlock } from "./UploadBlock";
import { ComparisonBlock, HandoffBlock, NoticeBlock, QuoteBlock, SummaryBlock, VisualizationBlock } from "./InfoBlocks";
import type { BlockCtx } from "./types";
import { dims } from "../labels";

/** Blocks that ask the user for a decision — they collapse to a read-only answer once given. */
const ANSWERABLE = new Set<UIBlock["type"]>([
  "choices",
  "material-picker",
  "dimensions",
  "quantity",
  "text-content",
  "color-picker",
  "upload-request",
  "recommendation",
  "variants",
]);

/* ───────── "already decided" — a skipped block whose slot the project already holds (e.g. said in free text) ───────── */

function same(a: unknown, b: unknown): boolean {
  if (a && typeof a === "object" && b && typeof b === "object")
    return Object.entries(a as Record<string, unknown>).every(([k, v]) => same(v, (b as Record<string, unknown>)[k]));
  return a === b;
}
function matches(o: Pick<ChoiceOption, "patch">, p: ProjectSpec) {
  const patch = o.patch ?? {};
  const keys = Object.keys(patch) as (keyof ProjectSpec)[];
  return keys.length > 0 && keys.every((k) => p[k] !== undefined && same(patch[k], p[k]));
}

export function answerFromProject(block: UIBlock, p: ProjectSpec): string | undefined {
  switch (block.type) {
    case "choices":
    case "material-picker": {
      const hit = block.options.filter((o) => matches(o, p));
      return hit.length ? hit.map((o) => o.label).join(" · ") : undefined;
    }
    case "recommendation":
      return matches(block.accept, p) ? block.accept.label : undefined;
    case "dimensions":
      return dims(p); // width-first LTR isolate (M5)
    case "quantity":
      return p.quantity ? String(p.quantity) : undefined;
    case "text-content":
      return (block.id === "install-city" ? p.installation?.city : p.text)?.trim() || undefined;
    case "color-picker": {
      const fg = p.colors?.foreground;
      if (!fg) return undefined;
      const named = block.palette.find((c) => c.value.toLowerCase() === fg.toLowerCase());
      return named ? named.name : "נבחרו צבעים";
    }
    case "upload-request": {
      const files = p.attachments.filter((a) => !a.kind || block.kinds.includes(a.kind));
      return files.length ? (files.length === 1 ? files[0].name : `${files.length} קבצים צורפו`) : undefined;
    }
    case "variants":
      return p.variant !== undefined ? `חלופה ${p.variant + 1}` : undefined;
    default:
      return undefined;
  }
}

/**
 * Blocks the customer may skip: optional uploads, the install city, design variants, "(לא חובה)" asks — and a
 * professional recommendation (not taking it keeps the customer's own choice).
 */
export function isOptionalBlock(block: UIBlock, p: ProjectSpec): boolean {
  if (block.type === "upload-request" && block.optional) return true;
  if (block.type === "variants" || block.type === "recommendation" || block.id === "install-city") return true;
  if ("title" in block && /לא חובה|\(רשות\)/.test(block.title ?? "")) return true;
  return !!p.engineState?.deferred?.includes(block.id);
}

/** The same block id is asked again in a later assistant message — the earlier unanswered stub is noise. */
function reissuedLater(block: UIBlock, ctx: BlockCtx): boolean {
  const i = ctx.transcript.findIndex((m) => m.id === ctx.messageId);
  if (i < 0) return false;
  return ctx.transcript.slice(i + 1).some((m) => m.role === "assistant" && m.ui?.some((b) => b.id === block.id && b.type === block.type));
}

/** The quote request was submitted (the stage the quote form sets) — optional asks are moot from here on. */
const quoteSent = (p: ProjectSpec) => p.stage === "quote-requested";

export function BlockRenderer({ block, ctx }: { block: UIBlock; ctx: BlockCtx }) {
  const [reopen, setReopen] = useState(false);
  const answerable = ANSWERABLE.has(block.type);
  const sectionRef = useRef<HTMLElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  /** the user acted from inside this block → once it collapses, keep keyboard focus on its summary (no drop to <body>) */
  const keepFocus = useRef(false);
  const collapsed = answerable && !reopen && (!!ctx.answered || !ctx.latest);
  useEffect(() => {
    if (collapsed && keepFocus.current) {
      keepFocus.current = false;
      const el = summaryRef.current;
      el?.focus({ preventScroll: true });
      // N7: never leave focus on something scrolled out of view
      if (el) {
        const r = el.getBoundingClientRect();
        const box = el.closest<HTMLElement>(".overflow-y-auto")?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
        if (r.top < box.top || r.bottom > box.bottom) el.scrollIntoView({ block: "nearest" });
      }
    }
  }, [collapsed]);

  if (block.type === "notice") {
    // m1: the quote confirmation is said once — by the delivery card on the quote form, with its phone / WhatsApp
    // actions. The engine's "quote-ack" notice would repeat the same sentence right below it.
    if (block.id === "quote-ack" && ctx.transcript.some((m) => m.ui?.some((b) => b.type === "quote-form"))) return null;
    return (
      <div data-block-type="notice" data-block-id={block.id} data-answered="false">
        <NoticeBlock block={block} />
      </div>
    );
  }

  // closure N-C: a summary / quote form re-issued further down (e.g. after a late answer) is not a second live copy —
  // the earlier one points to the current one. A submitted quote keeps its delivery card (ctx.answered).
  if ((block.type === "summary" || block.type === "quote-form") && !ctx.answered && reissuedLater(block, ctx)) {
    return (
      <div data-block-type={block.type} data-block-id={block.id} data-superseded="true" className="rounded-md border border-dashed border-iron/60 px-4 py-3 text-[0.8125rem] text-steel">
        {block.type === "summary" ? "הסיכום עודכן — הגרסה העדכנית מופיעה בהמשך השיחה." : "טופס הבקשה עודכן — הטופס העדכני מופיע בהמשך השיחה."}
      </div>
    );
  }

  // read-only: answered (or superseded) — show the decision, allow changing it
  if (collapsed) {
    const known = ctx.answered ? undefined : answerFromProject(block, ctx.project);
    const shown = ctx.answered ?? known;
    const title = "title" in block ? block.title : "";
    // m3: a stub only where it still means something — the same question asked again later carries the answer
    // (an earlier copy the customer did not answer here is noise), and optional asks are moot once the quote was sent
    const optional = !shown && isOptionalBlock(block, ctx.project);
    if (!ctx.answered && reissuedLater(block, ctx)) return null;
    if (optional && quoteSent(ctx.project)) return null;
    return (
      <motion.div
        ref={summaryRef}
        tabIndex={-1}
        layout="position"
        role="group"
        aria-label={title || undefined}
        data-block-type={block.type}
        data-block-id={block.id}
        data-answered={ctx.answered ? "true" : "false"}
        className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-iron/50 px-3.5 py-2 outline-none focus-visible:ring-1 focus-visible:ring-amber/60"
      >
        <span className="text-[0.8125rem] text-steel">{title}</span>
        {shown ? (
          <span className={cn("inline-flex items-center gap-1.5 text-sm", ctx.answered ? "text-chalk" : "text-mist")}>
            <Check className={cn("size-3.5", ctx.answered ? "text-amber" : "text-steel")} aria-hidden />
            {shown}
          </span>
        ) : (
          <span className="text-sm text-steel">{optional ? "דילגתם" : "לא נענה"}</span>
        )}
        <button
          type="button"
          aria-disabled={ctx.busy || undefined}
          onClick={() => !ctx.busy && setReopen(true)}
          className="ms-auto inline-flex min-h-8 items-center gap-1 rounded-full px-2 py-1 text-xs text-steel transition-colors hover:text-chalk aria-disabled:opacity-40"
        >
          <PencilLine className="size-3.5" aria-hidden />
          {shown ? "שינוי" : "לענות"}
        </button>
      </motion.div>
    );
  }

  const live: BlockCtx = {
    ...ctx,
    act: (a, extra) => {
      const el = sectionRef.current;
      keepFocus.current = !!el && (el.contains(document.activeElement) || document.activeElement === document.body);
      if (reopen) setReopen(false);
      ctx.act(a, extra);
    },
  };

  const body = (() => {
    switch (block.type) {
      case "choices":
        return <ChoicesBlock block={block} ctx={live} />;
      case "material-picker":
        return <MaterialBlock block={block} ctx={live} />;
      case "recommendation":
        return <RecommendationBlock block={block} ctx={live} />;
      case "variants":
        return <VariantsBlock block={block} ctx={live} />;
      case "dimensions":
        return <DimensionsBlock block={block} ctx={live} />;
      case "quantity":
        return <QuantityBlock block={block} ctx={live} />;
      case "text-content":
        return <TextContentBlock block={block} ctx={live} />;
      case "color-picker":
        return <ColorBlock block={block} ctx={live} />;
      case "upload-request":
        return <UploadBlock block={block} ctx={live} />;
      case "visualization":
        return <VisualizationBlock block={block} ctx={live} />;
      case "comparison":
        return <ComparisonBlock block={block} />;
      case "summary":
        return <SummaryBlock block={block} ctx={live} />;
      case "quote-form":
        return <QuoteBlock block={block} ctx={live} />;
      case "handoff":
        return <HandoffBlock block={block} ctx={live} />;
      default:
        return null;
    }
  })();
  if (!body) return null;

  const label = "title" in block && block.title ? block.title : null;
  // these render their own heading (the quote form's is its <form> title) — no duplicate h3 above them
  const title = label && block.type !== "recommendation" && block.type !== "visualization" && block.type !== "quote-form" ? label : null;

  return (
    <motion.section
      ref={sectionRef}
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      aria-label={(title ?? (block.type === "quote-form" ? label : null)) || undefined}
      data-block-type={block.type}
      data-block-id={block.id}
      data-answered={ctx.answered ? "true" : "false"}
      className={cn("grid gap-3")}
    >
      {title && <h3 className="text-[0.9375rem] font-medium text-chalk">{title}</h3>}
      {body}
      {reopen && (
        <button type="button" onClick={() => setReopen(false)} className="justify-self-start text-xs text-steel hover:text-mist">
          ביטול שינוי
        </button>
      )}
    </motion.section>
  );
}
