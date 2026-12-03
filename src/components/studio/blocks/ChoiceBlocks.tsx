"use client";

import { useState } from "react";
import { Check, ThumbsUp } from "lucide-react";
import type { ChoiceOption } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ArtSlot } from "../ArtSlot";
import { track } from "@/components/composer/client-lib";
import type { BlockCtx, BlockOf } from "./types";
import { PrimaryButton, GhostButton, Recommended } from "./ui";

/* ───────── choices: cards (with sign art) or understated chips ───────── */

export function ChoicesBlock({ block, ctx }: { block: BlockOf<"choices">; ctx: BlockCtx }) {
  const [picked, setPicked] = useState<string[]>([]);
  const ICONIC = ["material", "color", "install", "upload", "unknown"];
  const cards = block.layout !== "chips" && block.options.some((o) => o.visual);
  /** cards whose visuals are only line icons → compact rows (big art tiles are for real sign styles) */
  const iconOnly = cards && block.options.every((o) => !o.visual || ICONIC.includes(o.visual));

  const choose = (o: ChoiceOption) => {
    if (block.multi) {
      setPicked((p) => (p.includes(o.id) ? p.filter((x) => x !== o.id) : [...p, o.id]));
      return;
    }
    ctx.act({ blockId: block.id, type: "choose", optionId: o.id, patch: o.patch, label: o.label });
  };

  const submitMulti = () => {
    const chosen = block.options.filter((o) => picked.includes(o.id));
    if (!chosen.length) return;
    const patch = chosen.reduce((acc, o) => ({ ...acc, ...(o.patch ?? {}) }), {});
    ctx.act({ blockId: block.id, type: "choose", optionId: chosen.map((o) => o.id).join(","), patch, label: chosen.map((o) => o.label).join(" · ") });
  };

  return (
    <div>
      {iconOnly ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {block.options.map((o) => {
            const on = picked.includes(o.id);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={ctx.busy}
                  onClick={() => choose(o)}
                  aria-pressed={block.multi ? on : undefined}
                  className={cn(
                    "flex h-full w-full items-center gap-3 rounded-md border bg-graphite p-3 text-start transition-colors duration-300 hover:border-aluminium/60 disabled:opacity-60",
                    on ? "border-amber/70" : "border-iron/70",
                  )}
                >
                  {o.visual && <ArtSlot visual={o.visual} className="!aspect-square !w-11 shrink-0" />}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-[0.9375rem] font-medium text-chalk">
                      {o.label}
                      {o.recommended && <Recommended />}
                    </span>
                    {o.description && <span className="text-[0.8125rem] leading-snug text-steel">{o.description}</span>}
                  </span>
                  {on && <Check className="size-4 shrink-0 text-amber" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : cards ? (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-2">
          {block.options.map((o, i) => {
            const on = picked.includes(o.id);
            return (
              <li key={o.id} className={cn(block.options.length % 2 === 1 && i === block.options.length - 1 && "col-span-2 sm:col-span-1")}>
                <button
                  type="button"
                  disabled={ctx.busy}
                  onClick={() => choose(o)}
                  aria-pressed={block.multi ? on : undefined}
                  className={cn(
                    "group relative flex h-full w-full flex-col overflow-hidden rounded-md border text-start transition-[border-color,transform,background-color] duration-300 ease-out-expo",
                    "border-iron/70 bg-graphite hover:border-aluminium/60 active:scale-[0.985] disabled:opacity-60",
                    on && "border-amber/70",
                  )}
                >
                  {o.visual && <ArtSlot visual={o.visual} className="rounded-none transition-transform duration-700 ease-out-expo group-hover:scale-[1.03]" />}
                  <span className="flex flex-1 flex-col gap-1 p-3">
                    <span className="flex items-center gap-2 text-[0.9375rem] font-medium text-chalk">
                      {o.swatch && <Swatch color={o.swatch} />}
                      {o.label}
                    </span>
                    {o.description && <span className="text-[0.8125rem] leading-snug text-steel">{o.description}</span>}
                  </span>
                  {o.recommended && <Recommended className="absolute top-2 start-2" />}
                  {on && (
                    <span className="absolute top-2 end-2 grid size-6 place-items-center rounded-full bg-amber text-ink">
                      <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {block.options.map((o) => {
            const on = picked.includes(o.id);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={ctx.busy}
                  onClick={() => choose(o)}
                  aria-pressed={block.multi ? on : undefined}
                  title={o.description}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors duration-300 disabled:opacity-60",
                    on ? "border-amber/70 text-chalk" : "border-iron text-mist hover:border-aluminium/60 hover:text-chalk",
                    o.recommended && !on && "border-amber/35",
                  )}
                >
                  {o.swatch && <Swatch color={o.swatch} />}
                  {o.label}
                  {o.recommended && <span className="text-[0.6875rem] text-amber">מומלץ</span>}
                  {on && <Check className="size-3.5 text-amber" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {block.multi && (
        <div className="mt-3 flex justify-end">
          <PrimaryButton disabled={!picked.length || ctx.busy} onClick={submitMulti}>
            אישור הבחירה{picked.length ? ` (${picked.length})` : ""}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}

export function Swatch({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-3.5 shrink-0 rounded-full ring-1 ring-white/20", className)} style={{ background: color }} />;
}

/* ───────── material picker: swatch + pros/cons ───────── */

export function MaterialBlock({ block, ctx }: { block: BlockOf<"material-picker">; ctx: BlockCtx }) {
  return (
    <ul className="divide-y divide-iron/60 overflow-hidden rounded-md border border-iron/70">
      {block.options.map((o) => (
        <li key={o.id}>
          <button
            type="button"
            disabled={ctx.busy}
            onClick={() => ctx.act({ blockId: block.id, type: "choose", optionId: o.id, patch: o.patch, label: o.label })}
            className="group flex w-full gap-3.5 bg-graphite p-3.5 text-start transition-colors duration-300 hover:bg-carbon disabled:opacity-60"
          >
            <span
              aria-hidden
              className="brushed mt-0.5 h-12 w-10 shrink-0 rounded-xs ring-1 ring-white/10"
              style={o.swatch ? { background: o.swatch } : undefined}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[0.9375rem] font-medium text-chalk">{o.label}</span>
                {o.recommended && <Recommended />}
              </span>
              {o.description && <span className="text-[0.8125rem] leading-snug text-steel">{o.description}</span>}
              {(o.pros?.length || o.cons?.length) && (
                <span className="grid gap-x-4 gap-y-1 text-[0.8125rem] leading-snug sm:grid-cols-2">
                  {o.pros?.length ? (
                    <span className="flex flex-col gap-0.5 text-mist">
                      {o.pros.map((p) => (
                        <span key={p} className="flex gap-1.5">
                          <span aria-hidden className="text-amber">+</span>
                          <span>{p}</span>
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {o.cons?.length ? (
                    <span className="flex flex-col gap-0.5 text-steel">
                      {o.cons.map((c) => (
                        <span key={c} className="flex gap-1.5">
                          <span aria-hidden>−</span>
                          <span>{c}</span>
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ───────── recommendation: accept / decline ───────── */

export function RecommendationBlock({ block, ctx }: { block: BlockOf<"recommendation">; ctx: BlockCtx }) {
  return (
    <div className="relative overflow-hidden rounded-md border border-amber/30 bg-graphite p-4">
      <span aria-hidden className="absolute inset-y-0 start-0 w-[2px] bg-amber" />
      <p className="flex items-center gap-2 text-[0.9375rem] font-medium text-chalk">
        <ThumbsUp className="size-4 text-amber" strokeWidth={1.5} aria-hidden />
        {block.title}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-mist">{block.body}</p>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <PrimaryButton
          disabled={ctx.busy}
          onClick={() => ctx.act({ blockId: block.id, type: "choose", optionId: "accept", patch: block.accept.patch, label: block.accept.label })}
        >
          {block.accept.label}
        </PrimaryButton>
        <GhostButton
          disabled={ctx.busy}
          onClick={() => ctx.act({ blockId: block.id, type: "decline", label: block.decline?.label || "לא, תודה" })}
        >
          {block.decline?.label || "לא, תודה"}
        </GhostButton>
      </div>
    </div>
  );
}

/* ───────── variants: pick one of N design alternatives ───────── */

export function VariantsBlock({ block, ctx }: { block: BlockOf<"variants">; ctx: BlockCtx }) {
  const style = ctx.project.style ?? (ctx.project.journey === "parking" ? "parking-sign" : ctx.project.journey === "banner" ? "banner" : "channel-letters");
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {Array.from({ length: block.count }, (_, i) => (
        <li key={i}>
          <button
            type="button"
            disabled={ctx.busy}
            onClick={() => { track("variant_selected", { variant: i }); ctx.act({ blockId: block.id, type: "choose", optionId: String(i), patch: { variant: i }, label: `חלופה ${i + 1}` }); }}
            className={cn(
              "group w-full overflow-hidden rounded-md border text-start transition-colors duration-300 disabled:opacity-60",
              ctx.project.variant === i ? "border-amber/70" : "border-iron/70 hover:border-aluminium/60",
            )}
          >
            <ArtSlot visual={style} lit={i % 2 === 0} className="rounded-none" />
            <span className="block bg-graphite px-3 py-2 text-sm text-mist">
              חלופה <span className="num">{i + 1}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
