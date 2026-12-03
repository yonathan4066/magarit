"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FileText, Mic, PencilLine } from "lucide-react";
import type {
  Arrow,
  LightingMode,
  ProjectSpec,
  SignStyle,
  UserAction,
} from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import {
  ARROW_GLYPH,
  ARROW_LABEL,
  designLabel,
  dims,
  isoLtr,
  finishingLabel,
  installLabel,
  KIND_LABEL,
  LIGHTING_LABEL,
  STYLE_LABEL,
} from "./labels";
import { GhostButton, PrimaryButton } from "./blocks/ui";

type FieldKey =
  | "style"
  | "dims"
  | "quantity"
  | "material"
  | "lighting"
  | "text"
  | "colors"
  | "installation"
  | "design";

interface Props {
  project: ProjectSpec;
  /** send an edit as a structured action — undefined = read-only */
  onEdit?: (a: UserAction) => void;
  busy?: boolean;
  tone?: "night" | "day";
  className?: string;
}

/** The live spec sheet — every value is a decision the user can reopen. */
export function SpecSheet({
  project: p,
  onEdit,
  busy,
  tone = "night",
  className,
}: Props) {
  const [open, setOpen] = useState<FieldKey | null>(null);
  const day = tone === "day";

  const rows: {
    key: FieldKey | null;
    label: string;
    value?: React.ReactNode;
    editable?: boolean;
  }[] = [
    {
      key: "style",
      label: "סוג השלט",
      value: p.style ? STYLE_LABEL[p.style] : undefined,
      editable: true,
    },
    { key: null, label: "מוצר", value: p.productName },
    {
      key: "dims",
      label: "מידות",
      value: dims(p) ? <span>{dims(p)}</span> : undefined,
      editable: true,
    },
    {
      key: "quantity",
      label: "כמות",
      value: p.quantity ? <span className="num">{p.quantity}</span> : undefined,
      editable: true,
    },
    { key: "material", label: "חומר", value: p.material, editable: true },
    {
      key: "lighting",
      label: "תאורה",
      value: p.lighting
        ? `${LIGHTING_LABEL[p.lighting]}${p.colorTemperatureK && p.lighting !== "none" ? ` · ${p.colorTemperatureK}K` : ""}`
        : undefined,
      editable: true,
    },
    {
      key: "text",
      label: "טקסט",
      value: p.text ? (
        <span>
          ״{p.text}״
          {p.arrow && p.arrow !== "none" ? (
            <span
              className="ms-2 text-[1.1em]"
              aria-label={`חץ ${ARROW_LABEL[p.arrow]}`}
            >
              {ARROW_GLYPH[p.arrow]}
            </span>
          ) : null}
        </span>
      ) : undefined,
      editable: true,
    },
    {
      key: "colors",
      label: "צבעים",
      value: p.colors ? (
        <span className="inline-flex items-center gap-1.5">
          <Dot c={p.colors.background} />
          <Dot c={p.colors.foreground} />
          {p.colors.accent && <Dot c={p.colors.accent} />}
        </span>
      ) : undefined,
      editable: true,
    },
    {
      key: null,
      label: "סביבה",
      value: p.environment
        ? p.environment === "outdoor"
          ? "חוץ"
          : "פנים"
        : undefined,
    },
    { key: null, label: "גימור", value: finishingLabel(p) },
    {
      key: "installation",
      label: "התקנה",
      value: installLabel(p),
      editable: true,
    },
    {
      key: "design",
      label: "מקור עיצוב",
      value: designLabel(p),
      editable: true,
    },
  ];

  const visible = rows.filter((r) => r.value || r.editable);

  const submit = (patch: Partial<ProjectSpec>, label: string) => {
    onEdit?.({ blockId: "spec-edit", type: "submit", patch, label });
    setOpen(null);
  };

  return (
    <div className={className}>
      <dl className={cn("divide-y", day ? "divide-line" : "divide-iron/50")}>
        {visible.map((r) => {
          const canEdit = !!onEdit && r.editable && r.key;
          const isOpen = open === r.key && !!r.key;
          return (
            /* dl > div > (dt, dd) only — the edit button and inline editor live inside the <dd> (axe definition-list/dlitem) */
            <div key={r.label} className="flex items-start gap-3 py-0.5">
              <dt
                className={cn(
                  "w-24 shrink-0 pt-3 text-[0.8125rem] leading-5",
                  day ? "text-iron" : "text-steel",
                )}
              >
                {r.label}
              </dt>
              <dd className="min-w-0 flex-1">
                <div className="flex min-h-11 items-center gap-3">
                  <span
                    className={cn(
                      "min-w-0 flex-1 text-[0.9375rem]",
                      r.value
                        ? day
                          ? "text-ink"
                          : "text-chalk"
                        : "text-steel",
                    )}
                  >
                    {r.value ?? "טרם נקבע"}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setOpen(isOpen ? null : r.key)}
                      aria-expanded={isOpen}
                      aria-label={`${r.value ? "שינוי" : "הגדרת"} ${r.label}`}
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-300 disabled:opacity-40",
                        isOpen
                          ? "bg-carbon text-amber"
                          : "text-steel hover:bg-carbon hover:text-chalk",
                      )}
                    >
                      <PencilLine
                        className="size-4"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                    </button>
                  )}
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && r.key && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      {/* full row width: pull back over the label column (w-24 + gap-3) */}
                      <div className="-ms-[6.75rem] pb-4 pt-1">
                        <Editor
                          field={r.key}
                          project={p}
                          onCancel={() => setOpen(null)}
                          onSubmit={submit}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </dd>
            </div>
          );
        })}
      </dl>

      {p.attachments.length > 0 && (
        <div
          className={cn(
            "mt-4 border-t pt-4",
            day ? "border-line" : "border-iron/50",
          )}
        >
          <p
            className={cn(
              "mb-2.5 text-[0.8125rem]",
              day ? "text-iron" : "text-steel",
            )}
          >
            קבצים מצורפים
          </p>
          <ul className="flex flex-wrap gap-2">
            {p.attachments.map((a) => (
              <li key={a.id}>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener"
                  className={cn(
                    "group flex items-center gap-2 rounded-sm border p-1 pe-2.5 text-xs transition-colors duration-300",
                    day
                      ? "border-line text-iron hover:border-ink/30"
                      : "border-iron/60 text-mist hover:border-aluminium/50",
                  )}
                  title={a.name}
                >
                  {a.mime.startsWith("image/") && a.mime !== "image/svg+xml" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.url}
                      alt=""
                      className="size-9 rounded-xs object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-xs",
                        day ? "bg-paper" : "bg-carbon",
                      )}
                    >
                      {a.kind === "voice-note" ? (
                        <Mic className="size-4" strokeWidth={1.5} aria-hidden />
                      ) : (
                        <FileText
                          className="size-4"
                          strokeWidth={1.5}
                          aria-hidden
                        />
                      )}
                    </span>
                  )}
                  <span className="flex flex-col">
                    <span>{KIND_LABEL[a.kind]}</span>
                    <span
                      className={cn(
                        "max-w-[8rem] truncate",
                        day ? "text-steel" : "text-steel",
                      )}
                    >
                      {a.name}
                    </span>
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

function Dot({ c }: { c: string }) {
  return (
    <span
      className="inline-block size-4 rounded-full ring-1 ring-white/20"
      style={{ background: c }}
      title={c}
    />
  );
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

  switch (field) {
    case "style":
      return (
        <Choice<SignStyle>
          options={Object.entries(STYLE_LABEL) as [SignStyle, string][]}
          value={p.style}
          onPick={(v, l) => onSubmit({ style: v }, `שיניתי את סוג השלט ל${l}`)}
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
          options={[
            ["yes", "התקנה ע״י מאגרית"],
            ["no", "בלי התקנה (משלוח / איסוף)"],
          ]}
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
          <div
            className="flex flex-wrap gap-1.5"
            role="radiogroup"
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
                role="radio"
                aria-checked={arrow === a}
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
          {actions(
            () =>
              onSubmit(
                { text: text.trim(), arrow },
                `טקסט: ״${text.trim()}״${arrow !== "none" ? ` + חץ ${ARROW_LABEL[arrow]}` : ""}`,
              ),
            text.trim().length > 0,
          )}
        </div>
      );
    case "colors":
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
