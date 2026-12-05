"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, FileText, Mic, PencilLine, Plus } from "lucide-react";
import type { Arrow, DecalSide, DecalType, LightingMode, ProjectSpec, SignStyle, UserAction } from "@/lib/agent/types";
import { signFromProject } from "@/lib/visualizer/scene";
import { cn } from "@/lib/utils";
import {
  ARROW_GLYPH,
  ARROW_LABEL,
  BY_FILE,
  DECAL_SIDE_LABEL,
  DECAL_TYPE_LABEL,
  decalLabel,
  designLabel,
  dims,
  isoLtr,
  finishingLabel,
  installLabel,
  KIND_LABEL,
  LIGHTING_LABEL,
  relevantFields,
  safeColor,
  STYLE_LABEL,
  VINYL_COLOR_NAME,
  type SpecField,
} from "./labels";
import { GhostButton, PrimaryButton } from "./blocks/ui";

type FieldKey = SpecField;

interface Props {
  project: ProjectSpec;
  /** send an edit as a structured action — undefined = read-only */
  onEdit?: (a: UserAction) => void;
  busy?: boolean;
  tone?: "night" | "day";
  /** mobile summary: 4 key rows + "הצגת המפרט המלא" */
  collapsible?: boolean;
  className?: string;
}

type Row = {
  key: FieldKey | null;
  label: string;
  value?: React.ReactNode;
  /** what the visual assumes while the customer has not decided: shown dimmed + tagged */
  ghost?: { value: React.ReactNode; tag: string };
  editable?: boolean;
};

/** SpecSheet row → the slot labels the engine uses in project.missing (src/lib/agent/slots.ts SLOT_DEFS) */
const ENGINE_LABELS: Record<FieldKey, string[]> = {
  style: ["סוג השלט", "סוג המדבקה"],
  dims: ["מידות", "מידות הזגוגית"],
  quantity: ["כמות", "מספר זגוגיות"],
  material: ["חומר"],
  lighting: ["תאורה"],
  text: ["כיתוב / לוגו"],
  colors: ["צבעים", "צבע הוויניל"],
  installation: ["התקנה או משלוח", "פרטי התקנה (גובה, חשמל)", "הדבקה או משלוח", "קומה / גובה ההדבקה"],
  design: ["קובץ עיצוב", "העלאת קובץ העיצוב", "לוגו / ספר מותג / אתר", "ספר מותג / לוגו", "קובץ גרפיקה"],
  decalSide: ["צד ההדבקה (פנים / חוץ)"],
};

const isDecal = (p: Pick<ProjectSpec, "journey" | "style">) => p.journey === "window-decal" || p.style === "window-decal";

/**
 * The live spec sheet — every value is a decision the user can reopen.
 * Only rows that matter for the journey; undecided ones collapse into "מה עוד חסר" chips;
 * values the visual merely assumes are shown as ghosts tagged "משוער".
 */
export function SpecSheet({ project: p, onEdit, busy, tone = "night", collapsible, className }: Props) {
  const [open, setOpen] = useState<FieldKey | null>(null);
  const [full, setFull] = useState(false);
  const day = tone === "day";
  const relevant = relevantFields(p);
  const byFile = !!p.design?.hasPrintReadyFile;
  // what the visualization shows right now (style / size / material / lighting it had to assume)
  const vis = p.journey !== "general" || p.style || p.productId ? signFromProject(p) : undefined;
  const decal = isDecal(p);
  const vinyl = p.colors?.foreground ? VINYL_COLOR_NAME[p.colors.foreground.toLowerCase()] : undefined;

  const all: Row[] = [
    decal
      ? {
          key: "style",
          label: "סוג המדבקה",
          value: decalLabel(p),
          ghost: !p.decal?.type && vis?.decal ? { value: DECAL_TYPE_LABEL[vis.decal.type], tag: "משוער" } : undefined,
          editable: true,
        }
      : {
          key: "style",
          label: "סוג השלט",
          value: p.style ? STYLE_LABEL[p.style] : undefined,
          ghost: !p.style && vis && !p.productName ? { value: STYLE_LABEL[vis.style], tag: "משוער" } : undefined,
          editable: true,
        },
    { key: null, label: "מוצר", value: p.productName },
    {
      key: "dims",
      label: decal ? "מידות הזגוגית" : "מידות",
      value: dims(p) ? <span>{dims(p)}</span> : undefined,
      ghost: !dims(p) && vis ? { value: <span>{dims(vis)}</span>, tag: "משוער" } : undefined,
      editable: true,
    },
    {
      key: "quantity",
      label: decal ? "מספר זגוגיות" : "כמות",
      value: p.quantity ? <span className="num">{p.quantity}</span> : undefined,
      ghost: !p.quantity && p.journey === "store-sign" ? { value: <span className="num">1</span>, tag: "ברירת מחדל" } : undefined,
      editable: true,
    },
    {
      key: "material",
      label: "חומר",
      value: p.material,
      ghost:
        !p.material && vis && !vis.artwork
          ? { value: vis.materialLabel, tag: vis.assumedMaterial ? "משוער" : "לפי המוצר" }
          : undefined,
      editable: true,
    },
    {
      key: "lighting",
      label: "תאורה",
      value: p.lighting
        ? `${LIGHTING_LABEL[p.lighting]}${p.colorTemperatureK && p.lighting !== "none" ? ` · ${p.colorTemperatureK}K` : ""}`
        : undefined,
      ghost: !p.lighting && vis ? { value: LIGHTING_LABEL[vis.lighting], tag: "משוער" } : undefined,
      editable: true,
    },
    {
      key: "text",
      label: decal ? "כיתוב / לוגו" : "טקסט",
      value: byFile ? (
        BY_FILE
      ) : decal && p.decal?.plain && !p.text ? (
        "חלבי חלק, בלי כיתוב"
      ) : p.design?.logoOnly && !p.text ? (
        "רק הלוגו, ללא טקסט"
      ) : p.text ? (
        <span>
          ״{p.text}״
          {p.arrow && p.arrow !== "none" ? (
            <span className="ms-2 text-[1.1em]" aria-label={`חץ ${ARROW_LABEL[p.arrow]}`}>
              {ARROW_GLYPH[p.arrow]}
            </span>
          ) : null}
        </span>
      ) : undefined,
      editable: !byFile,
    },
    {
      key: "colors",
      label: decal ? "צבע הוויניל" : "צבעים",
      value: byFile ? (
        BY_FILE
      ) : decal && p.colors?.foreground ? (
        <span className="inline-flex items-center gap-1.5">
          <Dot c={p.colors.foreground} />
          {vinyl ?? null}
        </span>
      ) : p.colors ? (
        <span className="inline-flex items-center gap-1.5">
          <Dot c={p.colors.background} />
          <Dot c={p.colors.foreground} />
          {p.colors.accent && <Dot c={p.colors.accent} />}
        </span>
      ) : undefined,
      editable: !byFile,
    },
    {
      key: null,
      label: "סביבה",
      value: p.environment ? (p.environment === "outdoor" ? "חוץ" : "פנים") : undefined,
    },
    { key: null, label: "גימור", value: finishingLabel(p) },
    {
      key: "decalSide",
      label: "צד ההדבקה",
      value: p.decal?.side ? DECAL_SIDE_LABEL[p.decal.side] : undefined,
      editable: true,
    },
    { key: "installation", label: decal ? "הדבקה" : "התקנה", value: installLabel(p), editable: true },
    { key: "design", label: decal ? "מקור הגרפיקה" : "מקור עיצוב", value: designLabel(p), editable: true },
  ];
  const rows = all.filter((r) => !r.key || relevant.has(r.key));

  const shown = rows.filter((r) => r.value || r.ghost);
  // one "what's missing" story (closure N-F): once the engine has computed project.missing, a row is listed only when
  // the engine lists it too — the chat can never say "סיימנו" while this card still shows open items
  const engineMissing = p.missing;
  const missing = rows.filter(
    (r) => !r.value && !r.ghost && r.editable && r.key && (!engineMissing || ENGINE_LABELS[r.key].some((l) => engineMissing.includes(l))),
  );
  const limit = collapsible && !full ? 4 : Infinity;
  const visible = shown.slice(0, limit);
  const hidden = shown.length - visible.length;
  const collapsed = collapsible && !full;

  const submit = (patch: Partial<ProjectSpec>, label: string) => {
    onEdit?.({ blockId: "spec-edit", type: "submit", patch, label });
    setOpen(null);
  };
  const missingOpen = open && missing.some((m) => m.key === open) ? open : null;

  return (
    <div className={className}>
      <dl className={cn("divide-y", day ? "divide-line" : "divide-iron/50")}>
        {visible.map((r) => {
          const canEdit = !!onEdit && r.editable && r.key;
          const isOpen = open === r.key && !!r.key;
          return (
            /* dl > div > (dt, dd) only — the edit button and inline editor live inside the <dd> (axe definition-list/dlitem) */
            <div key={r.label} className="flex items-start gap-3 py-0.5">
              <dt className={cn("w-24 shrink-0 pt-3 text-[0.8125rem] leading-5", day ? "text-iron" : "text-steel")}>{r.label}</dt>
              <dd className="min-w-0 flex-1">
                <div className="flex min-h-11 items-center gap-3">
                  <span className={cn("min-w-0 flex-1 text-[0.9375rem]", r.value ? (day ? "text-ink" : "text-chalk") : day ? "text-iron" : "text-steel")}>
                    {r.value ?? (
                      <>
                        {r.ghost!.value}
                        <span
                          className={cn(
                            "ms-2 inline-block rounded-xs border px-1.5 py-px align-middle text-[0.6875rem] leading-4",
                            day ? "border-line text-iron" : "border-iron/80 text-steel",
                          )}
                        >
                          {r.ghost!.tag}
                        </span>
                      </>
                    )}
                  </span>
                  {canEdit && (
                    <EditButton
                      busy={busy}
                      open={isOpen}
                      label={`${r.value ? "שינוי" : "הגדרת"} ${r.label}`}
                      onClick={() => setOpen(isOpen ? null : r.key)}
                    />
                  )}
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && r.key && (
                    // full row width: pull back over the label column (w-24 + gap-3). The pull-out sits on the
                    // shell itself — inside it, its overflow-hidden (height animation) clipped the editor's start
                    // edge: the text field's start and the first arrow buttons were invisible yet focusable.
                    <EditorShell className="-ms-[6.75rem]">
                      <div className="pt-1 pb-4">
                        <Editor field={r.key} project={p} onCancel={() => setOpen(null)} onSubmit={submit} />
                      </div>
                    </EditorShell>
                  )}
                </AnimatePresence>
              </dd>
            </div>
          );
        })}
      </dl>

      {missing.length > 0 && !collapsed && (
        <div className={cn("mt-3 border-t pt-3", day ? "border-line" : "border-iron/50")}>
          <p className={cn("text-[0.8125rem]", day ? "text-iron" : "text-steel")}>מה עוד חסר</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {missing.map((m) =>
              onEdit ? (
                <li key={m.label}>
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    aria-expanded={missingOpen === m.key}
                    onClick={() => !busy && setOpen(missingOpen === m.key ? null : m.key)}
                    className={cn(
                      "inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-xs transition-colors duration-300 aria-disabled:opacity-50",
                      missingOpen === m.key ? "border-amber/70 text-chalk" : "border-iron/80 text-mist hover:border-aluminium/60 hover:text-chalk",
                    )}
                  >
                    <Plus className="size-3" aria-hidden />
                    {m.label}
                  </button>
                </li>
              ) : (
                <li key={m.label} className={cn("rounded-xs border px-2 py-0.5 text-xs", day ? "border-line text-iron" : "border-iron/70 text-mist")}>
                  {m.label}
                </li>
              ),
            )}
          </ul>
          <AnimatePresence initial={false}>
            {missingOpen && (
              <EditorShell key={missingOpen}>
                <div className="pt-3 pb-2">
                  <Editor field={missingOpen} project={p} onCancel={() => setOpen(null)} onSubmit={submit} />
                </div>
              </EditorShell>
            )}
          </AnimatePresence>
        </div>
      )}

      {collapsible && (hidden > 0 || missing.length > 0 || p.attachments.length > 0) && (
        <button
          type="button"
          aria-expanded={full}
          onClick={() => setFull((f) => !f)}
          className={cn("mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm underline underline-offset-4", day ? "text-amber-deep" : "text-amber decoration-amber/40")}
        >
          {full ? "הצגת פחות" : "הצגת המפרט המלא"}
          <ChevronDown className={cn("size-4 transition-transform", full && "rotate-180")} aria-hidden />
        </button>
      )}

      {p.attachments.length > 0 && !collapsed && (
        <div className={cn("mt-4 border-t pt-4", day ? "border-line" : "border-iron/50")}>
          <p className={cn("mb-2.5 text-[0.8125rem]", day ? "text-iron" : "text-steel")}>קבצים מצורפים</p>
          <ul className="flex flex-wrap gap-2">
            {p.attachments.map((a) => (
              <li key={a.id}>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener"
                  className={cn(
                    "group flex items-center gap-2 rounded-sm border p-1 pe-2.5 text-xs transition-colors duration-300",
                    day ? "border-line text-iron hover:border-ink/30" : "border-iron/60 text-mist hover:border-aluminium/50",
                  )}
                  title={a.name}
                >
                  {a.mime.startsWith("image/") && a.mime !== "image/svg+xml" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.url} alt="" className="size-9 rounded-xs object-cover" loading="lazy" />
                  ) : (
                    <span className={cn("grid size-9 place-items-center rounded-xs", day ? "bg-paper" : "bg-carbon")}>
                      {a.kind === "voice-note" ? (
                        <Mic className="size-4" strokeWidth={1.5} aria-hidden />
                      ) : (
                        <FileText className="size-4" strokeWidth={1.5} aria-hidden />
                      )}
                    </span>
                  )}
                  <span className="flex flex-col">
                    <span>{KIND_LABEL[a.kind]}</span>
                    <span className={cn("max-w-[8rem] truncate", day ? "text-iron" : "text-steel")}>{a.name}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function EditButton({ busy, open, label, onClick }: { busy?: boolean; open: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-disabled={busy || undefined}
      onClick={() => !busy && onClick()}
      aria-expanded={open}
      aria-label={label}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-300 aria-disabled:opacity-40",
        open ? "bg-carbon text-amber" : "text-steel hover:bg-carbon hover:text-chalk",
      )}
    >
      <PencilLine className="size-4" strokeWidth={1.5} aria-hidden />
    </button>
  );
}

function EditorShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={cn("overflow-hidden", className)}
    >
      {children}
    </motion.div>
  );
}

function Dot({ c }: { c: string }) {
  const v = safeColor(c);
  return <span className="inline-block size-4 rounded-full ring-1 ring-white/20" style={{ background: v }} title={v} />;
}

/* ───────── inline editors ───────── */

const input =
  "h-11 w-full rounded-sm border border-iron bg-ink/60 px-3 text-chalk outline-none transition-colors duration-300 focus:border-amber/60";

function Choice<T extends string>({
  options,
  value,
  onPick,
}: {
  options: [T, string][];
  value?: T;
  onPick: (v: T, label: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          onClick={() => onPick(v, l)}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-300",
            value === v
              ? "border-amber/70 text-chalk"
              : "border-iron text-mist hover:border-aluminium/60 hover:text-chalk",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Editor({
  field,
  project: p,
  onSubmit,
  onCancel,
}: {
  field: FieldKey;
  project: ProjectSpec;
  onSubmit: (patch: Partial<ProjectSpec>, label: string) => void;
  onCancel: () => void;
}) {
  const [w, setW] = useState(String(p.widthCm ?? ""));
  const [h, setH] = useState(String(p.heightCm ?? ""));
  const [q, setQ] = useState(String(p.quantity ?? 1));
  const [mat, setMat] = useState(p.material ?? "");
  const [text, setText] = useState(p.text ?? "");
  const [arrow, setArrow] = useState<Arrow>(p.arrow ?? "none");
  const [bg, setBg] = useState(p.colors?.background ?? "#ffffff");
  const [fg, setFg] = useState(p.colors?.foreground ?? "#0a0a0b");

  const actions = (onOk: () => void, ok = true) => (
    <div className="mt-3 flex justify-end gap-2">
      <GhostButton onClick={onCancel}>ביטול</GhostButton>
      <PrimaryButton disabled={!ok} onClick={onOk}>
        עדכון
      </PrimaryButton>
    </div>
  );

  const decal = isDecal(p);
  switch (field) {
    case "style":
      if (decal)
        return (
          <Choice<DecalType>
            options={Object.entries(DECAL_TYPE_LABEL) as [DecalType, string][]}
            value={p.decal?.type}
            onPick={(v, l) => onSubmit({ style: "window-decal", decal: { ...(p.decal ?? {}), type: v } }, `סוג המדבקה: ${l}`)}
          />
        );
      return (
        <Choice<SignStyle>
          // a window film is its own journey, not a sign style to switch to from here
          options={(Object.entries(STYLE_LABEL) as [SignStyle, string][]).filter(([v]) => v !== "window-decal")}
          value={p.style}
          onPick={(v, l) => onSubmit({ style: v }, `שיניתי את סוג השלט ל${l}`)}
        />
      );
    case "decalSide":
      return (
        <Choice<DecalSide>
          options={Object.entries(DECAL_SIDE_LABEL) as [DecalSide, string][]}
          value={p.decal?.side}
          onPick={(v, l) => onSubmit({ decal: { ...(p.decal ?? {}), side: v } }, `צד ההדבקה: ${l}`)}
        />
      );
    case "lighting":
      return (
        <Choice<LightingMode>
          options={Object.entries(LIGHTING_LABEL) as [LightingMode, string][]}
          value={p.lighting}
          onPick={(v, l) => onSubmit({ lighting: v }, `תאורה: ${l}`)}
        />
      );
    case "installation":
      return (
        <Choice<"yes" | "no">
          options={
            decal
              ? [
                  ["yes", "הדבקה ע״י מאגרית"],
                  ["no", "בלי הדבקה (משלוח / איסוף)"],
                ]
              : [
                  ["yes", "התקנה ע״י מאגרית"],
                  ["no", "בלי התקנה (משלוח / איסוף)"],
                ]
          }
          value={
            p.installation?.needed === undefined
              ? undefined
              : p.installation.needed
                ? "yes"
                : "no"
          }
          onPick={(v, l) =>
            onSubmit(
              {
                installation: {
                  ...(p.installation ?? {}),
                  needed: v === "yes",
                },
              },
              l,
            )
          }
        />
      );
    case "design":
      return (
        <Choice<"ready" | "design">
          options={[
            ["ready", "יש לי קובץ מוכן לדפוס"],
            ["design", "צריך עיצוב ממאגרית"],
          ]}
          value={
            p.design?.hasPrintReadyFile
              ? "ready"
              : p.design?.needsDesign
                ? "design"
                : undefined
          }
          onPick={(v, l) =>
            onSubmit(
              {
                design: {
                  ...(p.design ?? {}),
                  hasPrintReadyFile: v === "ready",
                  needsDesign: v === "design",
                },
              },
              l,
            )
          }
        />
      );
    case "dims": {
      const wn = Number(w);
      const hn = Number(h);
      const ok = wn > 0 && hn > 0 && wn <= 100000 && hn <= 100000;
      return (
        <div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-[0.8125rem] text-steel">
              רוחב (ס״מ)
              <input
                className={cn(input, "num text-center")}
                dir="ltr"
                inputMode="decimal"
                value={w}
                onChange={(e) => setW(e.target.value.replace(/[^\d.]/g, ""))}
              />
            </label>
            <label className="grid gap-1 text-[0.8125rem] text-steel">
              גובה (ס״מ)
              <input
                className={cn(input, "num text-center")}
                dir="ltr"
                inputMode="decimal"
                value={h}
                onChange={(e) => setH(e.target.value.replace(/[^\d.]/g, ""))}
              />
            </label>
          </div>
          {actions(
            () =>
              onSubmit(
                { widthCm: wn, heightCm: hn },
                `שיניתי מידות ל-${isoLtr(`${wn} × ${hn}`)} ס״מ`,
              ),
            ok,
          )}
        </div>
      );
    }
    case "quantity": {
      const n = Math.round(Number(q));
      return (
        <div>
          <input
            className={cn(input, "num w-28 text-center")}
            dir="ltr"
            inputMode="numeric"
            value={q}
            onChange={(e) => setQ(e.target.value.replace(/\D/g, ""))}
            aria-label="כמות"
          />
          {actions(
            () => onSubmit({ quantity: n }, `שיניתי כמות ל-${n}`),
            n > 0,
          )}
        </div>
      );
    }
    case "material":
      return (
        <div>
          <input
            className={input}
            dir="auto"
            value={mat}
            onChange={(e) => setMat(e.target.value)}
            placeholder="למשל: אלוקובונד 3 מ״מ"
            aria-label="חומר"
          />
          {actions(
            () => onSubmit({ material: mat.trim() }, `חומר: ${mat.trim()}`),
            mat.trim().length > 1,
          )}
        </div>
      );
    case "text":
      return (
        <div className="grid gap-3">
          <input
            className={input}
            dir="auto"
            value={text}
            maxLength={120}
            onChange={(e) => setText(e.target.value)}
            aria-label="טקסט השלט"
          />
          {/* A8: a toggle-button group (aria-pressed), like the other pickers — no radio semantics without arrow keys */}
          {!decal && (
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="חץ"
            >
              {(
                [
                  "right",
                  "up-right",
                  "up",
                  "none",
                  "up-left",
                  "left",
                  "down",
                ] as Arrow[]
              ).map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={arrow === a}
                  aria-label={ARROW_LABEL[a]}
                  onClick={() => setArrow(a)}
                  className={cn(
                    "grid size-10 place-items-center rounded-sm border text-lg",
                    arrow === a
                      ? "border-amber/70 text-amber"
                      : "border-iron text-mist",
                  )}
                >
                  {ARROW_GLYPH[a]}
                </button>
              ))}
            </div>
          )}
          {actions(
            () =>
              onSubmit(
                decal ? { text: text.trim(), decal: { ...(p.decal ?? {}), plain: false } } : { text: text.trim(), arrow },
                `טקסט: ״${text.trim()}״${arrow !== "none" ? ` + חץ ${ARROW_LABEL[arrow]}` : ""}`,
              ),
            text.trim().length > 0,
          )}
        </div>
      );
    case "colors":
      if (decal)
        return (
          <div className="flex flex-wrap gap-2" role="group" aria-label="צבע הוויניל">
            {Object.entries(VINYL_COLOR_NAME).map(([hex, name]) => (
              <button
                key={hex}
                type="button"
                aria-pressed={p.colors?.foreground?.toLowerCase() === hex}
                onClick={() => onSubmit({ colors: { foreground: hex, background: hex } }, `צבע הוויניל: ${name}`)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-300",
                  p.colors?.foreground?.toLowerCase() === hex
                    ? "border-amber/70 text-chalk"
                    : "border-iron text-mist hover:border-aluminium/60 hover:text-chalk",
                )}
              >
                <Dot c={hex} />
                {name}
              </button>
            ))}
          </div>
        );
      return (
        <div>
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2 text-sm text-steel">
              <input
                type="color"
                value={bg}
                onChange={(e) => setBg(e.target.value)}
                className="size-9 cursor-pointer rounded-full border-0 bg-transparent"
              />
              רקע
            </label>
            <label className="flex items-center gap-2 text-sm text-steel">
              <input
                type="color"
                value={fg}
                onChange={(e) => setFg(e.target.value)}
                className="size-9 cursor-pointer rounded-full border-0 bg-transparent"
              />
              טקסט / אותיות
            </label>
          </div>
          {actions(() =>
            onSubmit(
              {
                colors: { ...(p.colors ?? {}), background: bg, foreground: fg },
              },
              "עדכנתי צבעים",
            ),
          )}
        </div>
      );
  }
}
