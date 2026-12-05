"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Check, ThumbsUp } from "lucide-react";
import type { ChoiceOption } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ArtSlot } from "../ArtSlot";
import { LIGHTING_LABEL, STYLE_LABEL, safeColor } from "../labels";
import { applyVariant, generateVariants } from "@/lib/visualizer/variants";
import { isLight } from "@/lib/visualizer/color";
import type { DesignVariant } from "@/lib/visualizer/types";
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
    if (ctx.busy) return;
    if (block.multi) {
      setPicked((p) => (p.includes(o.id) ? p.filter((x) => x !== o.id) : [...p, o.id]));
      return;
    }
    ctx.act({ blockId: block.id, type: "choose", optionId: o.id, patch: o.patch, label: o.label });
  };

  const submitMulti = () => {
    if (ctx.busy) return;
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
                  aria-disabled={ctx.busy || undefined}
                  onClick={() => choose(o)}
                  aria-pressed={block.multi ? on : undefined}
                  className={cn(
                    "flex h-full w-full items-center gap-3 rounded-md border bg-graphite p-3 text-start transition-colors duration-300 hover:border-aluminium/60 aria-disabled:opacity-60",
                    on ? "border-amber/70" : "border-iron/70",
                  )}
                >
                  {o.visual && <ArtSlot visual={o.visual} size="icon" className="!aspect-square !w-11 shrink-0" />}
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
                  aria-disabled={ctx.busy || undefined}
                  onClick={() => choose(o)}
                  aria-pressed={block.multi ? on : undefined}
                  className={cn(
                    "group relative flex h-full w-full flex-col overflow-hidden rounded-md border text-start transition-[border-color,transform,background-color] duration-300 ease-out-expo",
                    "border-iron/70 bg-graphite hover:border-aluminium/60 active:scale-[0.985] aria-disabled:opacity-60",
                    on && "border-amber/70",
                  )}
                >
                  {o.visual && (
                    <ArtSlot
                      visual={o.visual}
                      decal={o.patch?.decal?.type}
                      text={ctx.project.text || (o.visual === "parking-sign" ? undefined : "שם העסק")}
                      className="rounded-none transition-transform duration-700 ease-out-expo group-hover:scale-[1.03]"
                    />
                  )}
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
                  aria-disabled={ctx.busy || undefined}
                  onClick={() => choose(o)}
                  aria-pressed={block.multi ? on : undefined}
                  title={o.description}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors duration-300 aria-disabled:opacity-60",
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
  return <span aria-hidden className={cn("inline-block size-3.5 shrink-0 rounded-full ring-1 ring-white/20", className)} style={{ background: safeColor(color) }} />;
}

/* ───────── material picker: swatch + pros/cons ───────── */

export function MaterialBlock({ block, ctx }: { block: BlockOf<"material-picker">; ctx: BlockCtx }) {
  return (
    <ul className="divide-y divide-iron/60 overflow-hidden rounded-md border border-iron/70">
      {block.options.map((o) => (
        <li key={o.id}>
          <button
            type="button"
            aria-disabled={ctx.busy || undefined}
            onClick={() => !ctx.busy && ctx.act({ blockId: block.id, type: "choose", optionId: o.id, patch: o.patch, label: o.label })}
            className="group flex w-full gap-3.5 bg-graphite p-3.5 text-start transition-colors duration-300 hover:bg-carbon aria-disabled:opacity-60"
          >
            <span
              aria-hidden
              className="brushed mt-0.5 h-12 w-10 shrink-0 rounded-xs ring-1 ring-white/10"
              style={o.swatch ? { background: safeColor(o.swatch) } : undefined}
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

const SceneThumb = dynamic(() => import("../SceneThumb"), {
  ssr: false,
  loading: () => <span aria-hidden className="absolute inset-0 animate-pulse bg-graphite motion-reduce:animate-none" />,
});

/**
 * The same generator as the workspace "חלופות" panel: the customer's own text, colours and facade photo,
 * three genuinely different manufacturable options, each labelled by what differs.
 */
/** "what differs" from the spec as described (variant 1) — style, light, colours; never a vague "option B" */
function differsFrom(base: DesignVariant, v: DesignVariant): string {
  if (v === base) return "המפרט כפי שנבנה בשיחה";
  const out: string[] = [];
  if (v.patch.style !== base.patch.style) out.push(STYLE_LABEL[v.patch.style]);
  if (v.patch.lighting !== base.patch.lighting) out.push(LIGHTING_LABEL[v.patch.lighting]);
  const c = v.patch.colors;
  const b = base.patch.colors;
  // colours only tell the difference within the same style (letters have no real background)
  if (v.patch.style === base.patch.style && (c.foreground !== b.foreground || c.background !== b.background))
    out.push(c.foreground === b.background && c.background === b.foreground ? "צבעים הפוכים" : isLight(c.background) ? "רקע בהיר" : "רקע כהה");
  if (v.patch.material !== base.patch.material) out.push(v.patch.material);
  return out.slice(0, 3).join(" · ") || v.description;
}

export function VariantsBlock({ block, ctx }: { block: BlockOf<"variants">; ctx: BlockCtx }) {
  const variants = useMemo(() => generateVariants(ctx.project).slice(0, Math.max(1, Math.min(block.count || 3, 3))), [ctx.project, block.count]);
  return (
    <ul className="grid gap-2.5 sm:grid-cols-3">
      {variants.map((v, i) => {
        const vp = applyVariant(ctx.project, v);
        const selected = ctx.project.variant === i;
        const differs = differsFrom(variants[0], v);
        return (
          <li key={v.id}>
            <button
              type="button"
              aria-disabled={ctx.busy || undefined}
              aria-pressed={selected}
              title={v.description}
              onClick={() => {
                if (ctx.busy) return;
                track("variant_selected", { variant: i });
                ctx.act({
                  blockId: block.id,
                  type: "choose",
                  optionId: String(i),
                  patch: { ...v.patch, colors: { ...v.patch.colors } },
                  label: `חלופה ${i + 1}: ${v.label}`,
                });
              }}
              className={cn(
                "group flex w-full overflow-hidden rounded-md border bg-graphite text-start transition-colors duration-300 aria-disabled:opacity-60 max-sm:items-stretch sm:flex-col",
                selected ? "border-amber/70" : "border-iron/70 hover:border-aluminium/60",
              )}
            >
              <span className="relative block aspect-video w-36 shrink-0 overflow-hidden bg-ink sm:w-full">
                <SceneThumb project={vp} id={`${ctx.messageId.slice(-4)}v${i}`} focus="sign" className="absolute inset-0 h-full w-full" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2">
                <span className="text-[0.8125rem] text-steel">
                  חלופה <span className="num">{i + 1}</span>
                </span>
                <span className="text-sm font-medium text-chalk">{v.label}</span>
                <span className="text-xs leading-snug text-steel">{differs}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
