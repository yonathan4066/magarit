"use client";

import { useId, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { Arrow } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { STYLE_DEFAULTS, inferStyle } from "@/lib/visualizer/scene";
import { ARROW_GLYPH, ARROW_LABEL, isoLtr, safeColor } from "../labels";
import type { BlockCtx, BlockOf } from "./types";
import { GhostButton, PrimaryButton } from "./ui";

const field =
  "h-12 w-full rounded-sm border border-iron bg-ink/60 px-3 text-lg text-chalk outline-none transition-colors duration-300 placeholder:text-steel focus:border-amber/60";

/* ───────── dimensions: width × height with a live proportion drawing ───────── */

export function DimensionsBlock({ block, ctx }: { block: BlockOf<"dimensions">; ctx: BlockCtx }) {
  const id = useId();
  const min = block.minCm ?? 10;
  const max = block.maxCm ?? 2000;
  const [w, setW] = useState<string>(String(block.widthCm ?? ctx.project.widthCm ?? ""));
  const [h, setH] = useState<string>(String(block.heightCm ?? ctx.project.heightCm ?? ""));
  const wn = Number(w);
  const hn = Number(h);
  const [touched, setTouched] = useState(false);

  const problem = useMemo(() => {
    if (!w || !h) return "הזינו רוחב וגובה בס״מ";
    if (!Number.isFinite(wn) || !Number.isFinite(hn) || wn <= 0 || hn <= 0) return "המידות צריכות להיות מספרים חיוביים";
    if (wn < min || hn < min) return `המידה המינימלית היא ${min} ס״מ`;
    if (wn > max || hn > max) return `מעל ${max} ס״מ זה כבר פרויקט מדידה — נשמח לבדוק עם נציג`;
    return null;
  }, [w, h, wn, hn, min, max]);

  const ratio = wn > 0 && hn > 0 ? Math.max(wn / hn, hn / wn) : 1;
  const warn = !problem && ratio > 12 ? "יחס חריג בין רוחב לגובה — שווה לוודא שהמידות נכונות." : null;
  const looksLikeMeters = !problem && wn < 15 && hn < 15 && min < 15;

  // placeholders echo the size the visualizer assumes until real numbers arrive — one story across chat & preview
  const ex = STYLE_DEFAULTS[inferStyle(ctx.project)];

  const submit = () => {
    if (ctx.busy) return;
    setTouched(true);
    if (problem) return;
    ctx.act({ blockId: block.id, type: "submit", patch: { widthCm: wn, heightCm: hn }, label: `${isoLtr(`${wn} × ${hn}`)} ס״מ` });
  };

  // proportion drawing (fits a 220×120 box)
  const BW = 220;
  const BH = 120;
  const s = wn > 0 && hn > 0 ? Math.min(BW / wn, BH / hn) : 0;
  const rw = s ? Math.max(6, wn * s) : BW * 0.6;
  const rh = s ? Math.max(6, hn * s) : BH * 0.6;

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1.5" htmlFor={`${id}-w`}>
          <span className="text-[0.8125rem] text-steel">רוחב (ס״מ)</span>
          <input
            id={`${id}-w`}
            inputMode="decimal"
            dir="rtl"
            value={w}
            onChange={(e) => setW(e.target.value.replace(/[^\d.]/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder={`למשל ${ex.w}`}
            className={cn(field, "w-full text-center tabular-nums")}
            aria-invalid={touched && !!problem}
          />
        </label>
        <label className="grid gap-1.5" htmlFor={`${id}-h`}>
          <span className="text-[0.8125rem] text-steel">גובה (ס״מ)</span>
          <input
            id={`${id}-h`}
            inputMode="decimal"
            dir="rtl"
            value={h}
            onChange={(e) => setH(e.target.value.replace(/[^\d.]/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder={`למשל ${ex.h}`}
            className={cn(field, "w-full text-center tabular-nums")}
            aria-invalid={touched && !!problem}
          />
        </label>
      </div>

      {/* live drawing with dimension lines */}
      <figure className="relative grid place-items-center rounded-sm border border-iron/50 bg-ink/50 py-5" aria-hidden>
        <svg viewBox={`0 0 ${BW + 60} ${BH + 50}`} className="w-full max-w-[300px] text-steel">
          <g transform={`translate(${30 + (BW - rw) / 2} ${30 + (BH - rh) / 2})`}>
            <rect width={rw} height={rh} fill="#26262a" stroke="#b9bcc2" strokeWidth="1" className="transition-all duration-500" />
            {/* width line (above) */}
            <g stroke="currentColor" strokeWidth="0.75">
              <path d={`M0 -14 V-6 M${rw} -14 V-6 M0 -10 H${rw}`} />
            </g>
            <text x={rw / 2} y={-16} textAnchor="middle" fontSize="10" fill="#d9d7d2" direction="rtl">
              {wn > 0 ? `${wn} ס״מ` : "רוחב"}
            </text>
            {/* height line (right side, RTL start) */}
            <g stroke="currentColor" strokeWidth="0.75">
              <path d={`M${rw + 6} 0 H${rw + 14} M${rw + 6} ${rh} H${rw + 14} M${rw + 10} 0 V${rh}`} />
            </g>
            <text x={rw + 16} y={rh / 2 + 3} fontSize="10" fill="#d9d7d2" direction="ltr">
              {hn > 0 ? `${hn}` : "גובה"}
            </text>
          </g>
        </svg>
        {wn > 0 && hn > 0 && !problem && (
          <figcaption className="text-xs text-steel">
            <span className="num">{((wn * hn) / 10000).toFixed(2)}</span> מ״ר
          </figcaption>
        )}
      </figure>

      {block.presets?.length ? (
        <div className="flex flex-wrap gap-2">
          {block.presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setW(String(p.widthCm));
                setH(String(p.heightCm));
              }}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-300",
                wn === p.widthCm && hn === p.heightCm ? "border-amber/70 text-chalk" : "border-iron text-mist hover:border-aluminium/60",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      ) : null}

      {block.hint && <p className="text-[0.8125rem] leading-relaxed text-steel">{block.hint}</p>}
      <div aria-live="polite" className="text-[0.8125rem]">
        {touched && problem && <p className="text-amber-soft">{problem}</p>}
        {warn && <p className="text-amber-soft">{warn}</p>}
        {looksLikeMeters && <p className="text-amber-soft">המידות קטנות מאוד — אולי התכוונתם למטרים? המידות כאן בס״מ.</p>}
      </div>

      <div className="flex justify-end">
        <PrimaryButton data-testid="dims-submit" disabled={ctx.busy} onClick={submit}>
          אישור מידות
        </PrimaryButton>
      </div>
    </div>
  );
}

/* ───────── quantity: stepper + presets ───────── */

export function QuantityBlock({ block, ctx }: { block: BlockOf<"quantity">; ctx: BlockCtx }) {
  const [n, setN] = useState(block.value ?? ctx.project.quantity ?? 1);
  const set = (v: number) => setN(Math.max(1, Math.min(9999, Math.round(v) || 1)));
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center rounded-full border border-iron bg-ink/60">
          <button type="button" onClick={() => set(n + 1)} className="grid size-12 place-items-center text-mist hover:text-chalk" aria-label="הוספה">
            <Plus className="size-4" aria-hidden />
          </button>
          <input
            inputMode="numeric"
            dir="ltr"
            value={n}
            onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")))}
            className="num h-12 w-16 bg-transparent text-center text-xl text-chalk outline-none"
            aria-label="כמות"
          />
          <button type="button" onClick={() => set(n - 1)} className="grid size-12 place-items-center text-mist hover:text-chalk disabled:opacity-30" disabled={n <= 1} aria-label="הפחתה">
            <Minus className="size-4" aria-hidden />
          </button>
        </div>
        <span className="text-sm text-steel">{block.unit?.many ?? "יחידות"}</span>
      </div>
      {block.presets?.length ? (
        <div className="flex flex-wrap gap-2">
          {block.presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => set(p)}
              className={cn(
                "num min-w-11 rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-300",
                n === p ? "border-amber/70 text-chalk" : "border-iron text-mist hover:border-aluminium/60",
              )}
            >
              {p}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex justify-end">
        <PrimaryButton
          data-testid="qty-submit"
          disabled={ctx.busy}
          onClick={() => !ctx.busy && ctx.act({ blockId: block.id, type: "submit", patch: { quantity: n }, label: n === 1 ? (block.unit?.one ?? "יחידה אחת") : `${n} ${block.unit?.many ?? "יחידות"}` })}
        >
          אישור כמות
        </PrimaryButton>
      </div>
    </div>
  );
}

/* ───────── text-content: sign text + arrow (parking / wayfinding) ───────── */

// RTL grid: first item sits on the right, so → is rightmost and ← leftmost
const ARROWS: Arrow[] = ["right", "up-right", "up", "none", "down", "up-left", "left"];

export function TextContentBlock({ block, ctx }: { block: BlockOf<"text-content">; ctx: BlockCtx }) {
  const id = useId();
  /** the engine reuses this block for the installation city — that answer must never touch the sign text */
  const isCity = block.id === "install-city";
  const [text, setText] = useState(block.text ?? (isCity ? ctx.project.installation?.city : ctx.project.text) ?? "");
  const [arrow, setArrow] = useState<Arrow>(block.arrow ?? ctx.project.arrow ?? "none");
  const ok = text.trim().length > 0;
  const submit = () => {
    if (!ok || ctx.busy) return;
    const t = text.trim();
    if (isCity) {
      ctx.act({ blockId: block.id, type: "submit", patch: { installation: { ...(ctx.project.installation ?? {}), city: t } }, label: t });
      return;
    }
    ctx.act({
      blockId: block.id,
      type: "submit",
      patch: block.allowArrow ? { text: t, arrow } : { text: t },
      label: block.allowArrow && arrow !== "none" ? `״${t}״ + חץ ${ARROW_LABEL[arrow]}` : `״${t}״`,
    });
  };
  return (
    <div className="grid gap-4">
      <label htmlFor={id} className="sr-only">
        {block.title}
      </label>
      <input
        id={id}
        dir="auto"
        value={text}
        maxLength={120}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder={block.placeholder || (isCity ? "למשל: חיפה" : "מה ייכתב על השלט?")}
        autoComplete={isCity ? "address-level2" : "off"}
        className={field}
      />
      {block.allowArrow && !isCity && (
        <fieldset>
          <legend className="mb-2 text-[0.8125rem] text-steel">חץ הכוונה</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {ARROWS.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={arrow === a}
                aria-label={ARROW_LABEL[a]}
                title={ARROW_LABEL[a]}
                onClick={() => setArrow(a)}
                className={cn(
                  "grid aspect-square place-items-center rounded-sm border text-xl transition-colors duration-300",
                  arrow === a ? "border-amber/70 bg-carbon text-amber" : "border-iron text-mist hover:border-aluminium/60",
                )}
              >
                <span aria-hidden>{ARROW_GLYPH[a]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {/* preview: what the sign reads */}
      {ok && !isCity && (
        <div className="flex items-center justify-center gap-4 rounded-sm bg-paper px-4 py-5 text-ink" aria-hidden>
          <span className="text-2xl font-[850] tracking-tight">{text}</span>
          {block.allowArrow && arrow !== "none" && <span className="text-3xl font-bold leading-none">{ARROW_GLYPH[arrow]}</span>}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {isCity && (
          <GhostButton disabled={ctx.busy} onClick={() => !ctx.busy && ctx.act({ blockId: block.id, type: "skip", label: "נמסור את העיר בהמשך" })}>
            בהמשך
          </GhostButton>
        )}
        <PrimaryButton data-testid="text-submit" disabled={!ok || ctx.busy} onClick={submit}>
          {isCity ? "אישור" : "אישור טקסט"}
        </PrimaryButton>
      </div>
    </div>
  );
}

/* ───────── color-picker: background + foreground with contrast check ───────── */

function lum(hex: string): number | null {
  const m = hex.replace("#", "").match(/^([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number | null {
  const la = lum(a);
  const lb = lum(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function ColorBlock({ block, ctx }: { block: BlockOf<"color-picker">; ctx: BlockCtx }) {
  const pal = block.palette;
  const [bg, setBg] = useState(block.background ?? ctx.project.colors?.background ?? pal[0]?.value ?? "#ffffff");
  const [fg, setFg] = useState(block.foreground ?? ctx.project.colors?.foreground ?? pal[1]?.value ?? "#0a0a0b");
  const name = (v: string) => pal.find((p) => p.value.toLowerCase() === v.toLowerCase())?.name ?? v;
  const c = contrast(bg, fg);
  const row = (label: string, value: string, set: (v: string) => void) => (
    <fieldset>
      <legend className="mb-2 text-[0.8125rem] text-steel">
        {label}: <span className="text-mist">{name(value)}</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {pal.map((p) => (
          <button
            key={p.value + p.name}
            type="button"
            aria-pressed={value === p.value}
            aria-label={p.name}
            title={p.name}
            onClick={() => set(p.value)}
            className={cn(
              "size-9 rounded-full ring-1 ring-white/15 transition-[box-shadow,transform] duration-300",
              value === p.value && "scale-105 ring-2 ring-amber ring-offset-2 ring-offset-graphite",
            )}
            style={{ background: safeColor(p.value) }}
          />
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="grid gap-4">
      {row("רקע", bg, setBg)}
      {row("טקסט / אותיות", fg, setFg)}
      <div className="grid place-items-center rounded-sm px-4 py-6 ring-1 ring-white/10" style={{ background: safeColor(bg) }} aria-hidden>
        <span className="text-2xl font-[850] tracking-tight" style={{ color: safeColor(fg) }}>
          {ctx.project.text || "השלט שלכם"}
        </span>
      </div>
      {c !== null && c < 3 && <p className="text-[0.8125rem] text-amber-soft">ניגודיות נמוכה — הטקסט עלול להיות קשה לקריאה מרחוק.</p>}
      <div className="flex justify-end">
        <PrimaryButton
          disabled={ctx.busy}
          onClick={() =>
            !ctx.busy &&
            ctx.act({
              blockId: block.id,
              type: "submit",
              patch: { colors: { ...(ctx.project.colors ?? {}), foreground: fg, background: bg } },
              label: `${name(fg)} על ${name(bg)}`,
            })
          }
        >
          אישור צבעים
        </PrimaryButton>
      </div>
    </div>
  );
}
