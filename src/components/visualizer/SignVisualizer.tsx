"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import {
  Download,
  Minus,
  Moon,
  Plus,
  Ruler,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Columns2,
  Check,
  Loader2,
  FileUp,
} from "lucide-react";
import type { DecalSide, DecalType, LightingMode, ProjectSpec, SignStyle } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import {
  DECAL_FILM_LABEL,
  LIGHTING_LABELS,
  STYLE_DEFAULTS,
  STYLE_LABELS,
  allowedLighting,
  applyVariant,
  generateVariants,
  isLetterStyle,
  photoAttachment,
  projectToScene,
  scaleDims,
  type DesignVariant,
  type SignPlacement,
} from "@/lib/visualizer";
import { decalEnvelope } from "@/lib/visualizer/decal";
import { downloadDataUrl, exportSvgToPng } from "@/lib/visualizer/export";
import { SceneSvg } from "./SceneSvg";

export interface SignVisualizerProps {
  project: ProjectSpec;
  /** quick edits / chosen variant → keep the chat spec in sync */
  onPatch?: (p: Partial<ProjectSpec>) => void;
  /** PNG data URL after "הורדת תמונה" */
  onSnapshot?: (pngDataUrl: string) => void;
  variant?: "panel" | "full" | "compact";
  className?: string;
  /** production-state legend: 0 = הדמיה רעיונית (default) … 3 = קובץ לייצור */
  productionStage?: 0 | 1 | 2 | 3;
  /**
   * The customer replaces their print file from the edit panel (the Studio uploads it and sends it as a chat turn —
   * the same flow as a file attached in the conversation). Resolves to an error message, or null when it was sent.
   * Without it, the panel explains how to send a new file.
   */
  onReplaceFile?: (file: File) => Promise<string | null>;
}

/** Accepted print-file formats (the same list as the Studio's uploads). */
const DESIGN_ACCEPT =
  "image/jpeg,image/png,image/webp,image/svg+xml,application/pdf,application/postscript,application/illustrator,.ai,.eps,.svg,.pdf";

export const HONEST_LABEL =
  "הדמיה רעיונית · אינה התחייבות לתוצאה סופית · המידות בקירוב";
const STATES = [
  "הדמיה רעיונית",
  "טיוטת עיצוב",
  "גרסה לאישור",
  "קובץ לייצור",
] as const;

const BOX_SWATCHES = [
  { name: "לבן על שחור", fg: "#ffffff", bg: "#111113" },
  { name: "שחור על לבן", fg: "#111113", bg: "#ffffff" },
  { name: "לבן על כחול", fg: "#ffffff", bg: "#0b4ea2" },
  { name: "לבן על אדום", fg: "#ffffff", bg: "#c8102e" },
  { name: "לבן על ירוק", fg: "#ffffff", bg: "#00843d" },
  { name: "זהב על שחור", fg: "#c9a227", bg: "#111113" },
];
const LETTER_SWATCHES = [
  { name: "לבן", fg: "#ffffff", bg: "#ffffff" },
  { name: "שחור", fg: "#1b1b1e", bg: "#ffffff" },
  { name: "נירוסטה", fg: "#c9ccd1", bg: "#ffffff" },
  { name: "זהב", fg: "#c9a227", bg: "#ffffff" },
  { name: "אדום", fg: "#c8102e", bg: "#ffffff" },
  { name: "כחול", fg: "#0b4ea2", bg: "#ffffff" },
];
// a window film is its own journey: the sign-type picker never offers it, the decal picker offers the films
const STYLES = (Object.keys(STYLE_DEFAULTS) as SignStyle[]).filter((s) => s !== "window-decal");
/** cut-vinyl colours (the same six the chat offers) */
const VINYL_SWATCHES = [
  { name: "לבן", fg: "#ffffff" },
  { name: "שחור", fg: "#111111" },
  { name: "זהב", fg: "#c9a227" },
  { name: "כסף", fg: "#b8bcc2" },
  { name: "אדום", fg: "#d62828" },
  { name: "כחול", fg: "#1d4ed8" },
];
const DECAL_TYPES = Object.keys(DECAL_FILM_LABEL) as DecalType[];
const DECAL_SIDES: [DecalSide, string][] = [
  ["inside", "מבפנים"],
  ["outside", "מבחוץ"],
];
const TEMPS = [3000, 4000, 6500] as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function SignVisualizer({
  project,
  onPatch,
  onSnapshot,
  variant = "panel",
  className,
  productionStage = 0,
  onReplaceFile,
}: SignVisualizerProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const compact = variant === "compact";
  const full = variant === "full";

  /* ── local overrides so edits render instantly; cleared when the parent sends a new project ── */
  const [local, setLocal] = useState<Partial<ProjectSpec>>({});
  const [prevProject, setPrevProject] = useState(project);
  if (prevProject !== project) {
    setPrevProject(project);
    setLocal({});
  }
  const merged = useMemo<ProjectSpec>(
    () => ({ ...project, ...local }),
    [project, local],
  );

  const [night, setNight] = useState(false);
  const [showDims, setShowDims] = useState(true);
  const [editsOpen, setEditsOpen] = useState(full);
  const [variantsOpen, setVariantsOpen] = useState(false);
  const [variantBase, setVariantBase] = useState<ProjectSpec | null>(null);
  const [exporting, setExporting] = useState<
    "idle" | "busy" | "done" | "error"
  >("idle");
  const [announce, setAnnounce] = useState("");

  /* ── photo: natural size, placement, before/after ── */
  const photo = photoAttachment(merged);
  const photoUrl = photo?.url;
  const [photoSize, setPhotoSize] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const [placement, setPlacement] = useState<SignPlacement | undefined>(
    undefined,
  );
  const [placementFor, setPlacementFor] = useState(photoUrl);
  if (placementFor !== photoUrl) {
    setPlacementFor(photoUrl);
    setPlacement(undefined);
  }
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(0.5);
  const [signFocus, setSignFocus] = useState(false);

  useEffect(() => {
    if (!photoUrl) return;
    let alive = true;
    const img = new Image();
    img.onload = () =>
      alive &&
      setPhotoSize({
        url: photoUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    img.src = photoUrl;
    return () => {
      alive = false;
    };
  }, [photoUrl]);

  const scene = useMemo(
    () =>
      projectToScene(merged, {
        photoSize:
          photoSize && photoSize.url === photoUrl
            ? { width: photoSize.width, height: photoSize.height }
            : undefined,
        placement,
      }),
    [merged, photoSize, photoUrl, placement],
  );
  const isPhoto = scene.kind === "photo";
  const sign = scene.sign;

  /* ── patch helpers ── */
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const patch = useCallback(
    (p: Partial<ProjectSpec>, debounce = false) => {
      setLocal((l) => ({ ...l, ...p }));
      if (!onPatch) return;
      if (textTimer.current) clearTimeout(textTimer.current);
      if (debounce) textTimer.current = setTimeout(() => onPatch(p), 450);
      else onPatch(p);
    },
    [onPatch],
  );
  useEffect(
    () => () => void (textTimer.current && clearTimeout(textTimer.current)),
    [],
  );

  const decal = sign.decal;
  const toggleNight = (v: boolean) => {
    setNight(v);
    setAnnounce(v ? (decal ? "מצב לילה — החנות מוארת מבפנים" : "מצב לילה — השלט מוצג מואר") : "מצב יום");
  };

  /* ── export ── */
  const daySvg = useRef<SVGSVGElement>(null);
  const nightSvg = useRef<SVGSVGElement>(null);
  const doExport = async () => {
    const svg = night ? nightSvg.current : daySvg.current;
    if (!svg) return;
    setExporting("busy");
    try {
      const url = await exportSvgToPng(svg, {
        width: 1600,
        stamp: `${HONEST_LABEL} · מאגרית מימד`,
      });
      downloadDataUrl(url, `magarit-hadmaya-${night ? "night" : "day"}.png`);
      onSnapshot?.(url);
      setExporting("done");
      setAnnounce("התמונה נשמרה");
    } catch {
      setExporting("error");
      setAnnounce("שמירת התמונה נכשלה");
    }
    setTimeout(() => setExporting("idle"), 2400);
  };

  /* ── drag / pinch / keyboard placement on a photo ── */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragStart = useRef<{
    px: number;
    py: number;
    cx: number;
    cy: number;
    w: number;
    dist: number;
  } | null>(null);
  const currentPlacement = (): SignPlacement => {
    const c = scene.camera;
    return {
      cx: scene.signX / c.width,
      cy: scene.signY / c.height,
      w: (decalEnvelope(sign).widthCm * scene.pxPerCm * (c.width / 1600)) / c.width,
    };
  };
  const toSvg = (
    e: { clientX: number; clientY: number },
    el: SVGGraphicsElement,
  ) => {
    const svg = el.ownerSVGElement;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return { x: 0, y: 0 };
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };
  const onSignPointerDown = (e: ReactPointerEvent<SVGGElement>) => {
    if (!isPhoto) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = toSvg(e, e.currentTarget);
    pointers.current.set(e.pointerId, p);
    const pl = currentPlacement();
    const pts = [...pointers.current.values()];
    const dist =
      pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    dragStart.current = {
      px: p.x,
      py: p.y,
      cx: pl.cx,
      cy: pl.cy,
      w: pl.w,
      dist,
    };
  };
  const onSignPointerMove = (e: ReactPointerEvent<SVGGElement>) => {
    if (!isPhoto || !dragStart.current || !pointers.current.has(e.pointerId))
      return;
    const p = toSvg(e, e.currentTarget);
    pointers.current.set(e.pointerId, p);
    const c = scene.camera;
    const s = dragStart.current;
    const pts = [...pointers.current.values()];
    if (pts.length > 1 && s.dist > 0) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setPlacement({
        cx: s.cx,
        cy: s.cy,
        w: clamp(s.w * (d / s.dist), 0.05, 1.2),
      });
    } else {
      setPlacement({
        cx: clamp(s.cx + (p.x - s.px) / c.width, 0, 1),
        cy: clamp(s.cy + (p.y - s.py) / c.height, 0, 1),
        w: s.w,
      });
    }
  };
  const onSignPointerUp = (e: ReactPointerEvent<SVGGElement>) => {
    pointers.current.delete(e.pointerId);
    dragStart.current = null;
  };
  const onSignKeyDown = (e: ReactKeyboardEvent<SVGGElement>) => {
    if (!isPhoto) return;
    const pl = currentPlacement();
    const step = e.shiftKey ? 0.05 : 0.01;
    let next: SignPlacement | null = null;
    if (e.key === "ArrowLeft") next = { ...pl, cx: clamp(pl.cx - step, 0, 1) };
    else if (e.key === "ArrowRight")
      next = { ...pl, cx: clamp(pl.cx + step, 0, 1) };
    else if (e.key === "ArrowUp")
      next = { ...pl, cy: clamp(pl.cy - step, 0, 1) };
    else if (e.key === "ArrowDown")
      next = { ...pl, cy: clamp(pl.cy + step, 0, 1) };
    else if (e.key === "+" || e.key === "=")
      next = { ...pl, w: clamp(pl.w * 1.05, 0.05, 1.2) };
    else if (e.key === "-" || e.key === "_")
      next = { ...pl, w: clamp(pl.w / 1.05, 0.05, 1.2) };
    if (next) {
      e.preventDefault();
      setPlacement(next);
    }
  };

  /* ── before / after divider ── */
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(1000);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setStageW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const labelScale = clamp(700 / Math.max(stageW, 1), 1, 1.6);
  const splitDrag = useRef(false);
  const setSplitFromClient = (clientX: number) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    setSplit(clamp((clientX - r.left) / r.width, 0, 1));
  };

  /* ── variants ── */
  const variants = useMemo<DesignVariant[]>(
    () => (variantBase ? generateVariants(variantBase) : []),
    [variantBase],
  );
  const openVariants = () => {
    if (!variantsOpen) setVariantBase(merged);
    setVariantsOpen((v) => !v);
  };
  const chooseVariant = (v: DesignVariant) => {
    patch({ ...v.patch, colors: { ...v.patch.colors } });
    setAnnounce(`נבחרה חלופה: ${v.label}`);
  };

  /* ── the customer's own print file: text and colours come from it — offer a file swap instead (m4) ── */
  const byFile = !!sign.artwork;
  const fileName = sign.artwork && "name" in sign.artwork ? sign.artwork.name : undefined;
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState<{ s: "idle" | "busy" | "sent" } | { s: "error"; msg: string }>({ s: "idle" });
  const replaceFile = async (file: File) => {
    if (!onReplaceFile) return;
    setReplacing({ s: "busy" });
    const err = await onReplaceFile(file).catch(() => "ההעלאה נכשלה. נסו שוב.");
    setReplacing(err ? { s: "error", msg: err } : { s: "sent" });
    setAnnounce(err ? err : "הקובץ החדש נשלח ליועץ");
  };

  const lightingOptions = allowedLighting(sign.style);
  const swatches = isLetterStyle(sign.style) ? LETTER_SWATCHES : BOX_SWATCHES;
  const nightNote = !night
    ? null
    : decal
      ? "בלילה ההדמיה מניחה שהחנות מוארת מבפנים — כך המדבקה נראית מהרחוב"
      : sign.lighting === "none"
        ? "השלט ללא תאורה — בלילה הוא נראה רק באור הסביבה"
        : null;
  const patchDecal = (d: Partial<NonNullable<ProjectSpec["decal"]>>) =>
    patch({ style: "window-decal", decal: { ...(merged.decal ?? {}), ...d } });
  const stageMaxH = compact ? "46vh" : full ? "72vh" : "60vh";
  // width-first in the accessible name too: the numbers sit in an LTR isolate (M5)
  const sceneTitle = decal
    ? `הדמיה: ${DECAL_FILM_LABEL[decal.type]} על חלון ראווה${sign.text ? ` "${sign.text}"` : ""} — ${decal.panes > 1 ? `${decal.panes} זגוגיות של ` : ""}\u2066${sign.widthCm} × ${sign.heightCm}\u2069 ס״מ, ${night ? "לילה" : "יום"}`
    : `הדמיה: ${STYLE_LABELS[sign.style]}${sign.text ? ` "${sign.text}"` : sign.logoUrl ? " — הלוגו שלכם" : ""} \u2066${sign.widthCm} × ${sign.heightCm}\u2069 ס״מ, ${night ? "לילה" : "יום"}`;

  return (
    <section
      data-theme="night"
      data-visualizer={variant}
      aria-label={decal ? "הדמיית מדבקה לחלון ראווה" : "הדמיית שלט"}
      className={cn(
        "vz @container relative overflow-hidden rounded-[var(--radius-lg)] bg-graphite text-mist",
        "ring-1 ring-white/10",
        className,
      )}
    >
      {/* ── toolbar ── */}
      <div
        role="group"
        aria-label="כלי הדמיה"
        className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-2.5 py-2 sm:px-3"
      >
        <div
          className="flex rounded-full bg-ink/70 p-0.5 ring-1 ring-white/10"
          role="group"
          aria-label="תאורת סביבה"
        >
          <SegBtn
            pressed={!night}
            onClick={() => toggleNight(false)}
            label="יום"
          >
            <Sun aria-hidden className="size-3.5" />
          </SegBtn>
          <SegBtn
            pressed={night}
            onClick={() => toggleNight(true)}
            label="לילה"
            lit
          >
            <Moon aria-hidden className="size-3.5" />
          </SegBtn>
        </div>
        {isPhoto ? (
          <ToolBtn
            pressed={compare}
            onClick={() => setCompare((v) => !v)}
            label="לפני / אחרי"
          >
            <Columns2 aria-hidden className="size-3.5" />
          </ToolBtn>
        ) : null}
        <ToolBtn
          pressed={showDims}
          onClick={() => setShowDims((v) => !v)}
          label="מידות"
          hideLabelOnMobile
        >
          <Ruler aria-hidden className="size-3.5" />
        </ToolBtn>
        <ToolBtn
          pressed={variantsOpen}
          onClick={openVariants}
          label="חלופות"
          controls={variantsOpen ? `${uid}-variants` : undefined}
          hideLabelOnMobile={compact}
        >
          <Shuffle aria-hidden className="size-3.5" />
        </ToolBtn>
        {!full ? (
          <ToolBtn
            pressed={editsOpen}
            onClick={() => setEditsOpen((v) => !v)}
            label="עריכה"
            controls={editsOpen ? `${uid}-edits` : undefined}
            hideLabelOnMobile
          >
            <SlidersHorizontal aria-hidden className="size-3.5" />
          </ToolBtn>
        ) : null}
        <button
          type="button"
          onClick={doExport}
          disabled={exporting === "busy"}
          className="ms-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-mist px-3 text-[0.8125rem] font-medium text-ink transition hover:bg-white disabled:opacity-60"
        >
          {exporting === "busy" ? (
            <Loader2 aria-hidden className="size-3.5 animate-spin" />
          ) : exporting === "done" ? (
            <Check aria-hidden className="size-3.5" />
          ) : (
            <Download aria-hidden className="size-3.5" />
          )}
          <span className="@max-md:sr-only">{exporting === "error" ? "נסו שוב" : "הורדת תמונה"}</span>
        </button>
      </div>

      {/* ── stage ── */}
      <div className="relative bg-ink px-0 py-0">
        <div
          ref={stageRef}
          className="relative mx-auto select-none overflow-hidden"
          style={{
            aspectRatio: `${scene.camera.width} / ${scene.camera.height}`,
            width: `min(100%, calc(${stageMaxH} * ${(scene.camera.width / scene.camera.height).toFixed(4)}))`,
          }}
          onPointerMove={(e) =>
            splitDrag.current && setSplitFromClient(e.clientX)
          }
          onPointerUp={() => (splitDrag.current = false)}
          onPointerCancel={() => (splitDrag.current = false)}
          onClick={(e) => {
            // single-pointer alternative to dragging (WCAG 2.5.7): a tap moves the divider, or places the sign
            if (!isPhoto) return;
            const t = e.target as Element;
            if (t.closest?.(".vz-sign, [role=slider], button")) return;
            const r = stageRef.current?.getBoundingClientRect();
            if (!r || !r.width || !r.height) return;
            if (compare) {
              setSplitFromClient(e.clientX);
              return;
            }
            const pl = currentPlacement();
            setPlacement({
              ...pl,
              cx: clamp((e.clientX - r.left) / r.width, 0, 1),
              cy: clamp((e.clientY - r.top) / r.height, 0, 1),
            });
            setAnnounce(decal ? "המדבקה הוזזה למקום שנבחר" : "השלט הוזז למקום שנבחר");
          }}
        >
          {(["day", "night"] as const).map((mode) => {
            const active = (mode === "night") === night;
            return (
              <div
                key={mode}
                className="absolute inset-0 transition-opacity duration-700 ease-[var(--ease-in-out)]"
                style={{
                  opacity: active ? 1 : 0,
                  pointerEvents: active ? "auto" : "none",
                }}
                aria-hidden={!active}
              >
                <SceneSvg
                  scene={scene}
                  night={mode === "night"}
                  idPrefix={`${uid}${mode}`}
                  showDims={showDims}
                  labelScale={labelScale}
                  className="h-full w-full"
                  title={active ? sceneTitle : undefined}
                  svgRef={mode === "night" ? nightSvg : daySvg}
                  focusFrame={isPhoto && active && signFocus}
                  signProps={
                    isPhoto && active
                      ? {
                          tabIndex: 0,
                          role: "group",
                          "aria-roledescription": decal ? "מדבקה ניתנת להזזה" : "שלט ניתן להזזה",
                          "aria-label": decal ? "מיקום המדבקה על התמונה" : "מיקום השלט על התמונה",
                          "aria-describedby": `${uid}-sign-hint`,
                          onPointerDown: onSignPointerDown,
                          onPointerMove: onSignPointerMove,
                          onPointerUp: onSignPointerUp,
                          onPointerCancel: onSignPointerUp,
                          onKeyDown: onSignKeyDown,
                          onFocus: (e) =>
                            setSignFocus(
                              (e.currentTarget as Element).matches?.(":focus-visible") ?? true,
                            ),
                          onBlur: () => setSignFocus(false),
                          style: {
                            cursor: "move",
                            touchAction: "none",
                            // the visible focus indicator is the dashed amber frame drawn by SceneSvg
                            outline: "none",
                          },
                          className: "vz-sign",
                        }
                      : undefined
                  }
                />
              </div>
            );
          })}

          {/* before / after */}
          {isPhoto && compare ? (
            <>
              <div
                className="pointer-events-none absolute inset-0"
                style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}
                aria-hidden
              >
                <SceneSvg
                  scene={scene}
                  night={night}
                  idPrefix={`${uid}before`}
                  hideSign
                  showDims={false}
                  className="h-full w-full"
                />
              </div>
              <div
                className="pointer-events-none absolute inset-y-0 w-px bg-white/80 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
                style={{ left: `${split * 100}%` }}
              />
              <div
                role="slider"
                tabIndex={0}
                aria-label="השוואת לפני ואחרי"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(split * 100)}
                aria-valuetext={`${Math.round((1 - split) * 100)}% לפני`}
                className="absolute top-1/2 z-10 grid size-10 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none place-items-center rounded-full bg-mist text-ink shadow-lg ring-1 ring-black/20"
                style={{ left: `${split * 100}%` }}
                onPointerDown={(e) => {
                  splitDrag.current = true;
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                }}
                onPointerMove={(e) =>
                  splitDrag.current && setSplitFromClient(e.clientX)
                }
                onPointerUp={() => (splitDrag.current = false)}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 0.1 : 0.02;
                  if (e.key === "ArrowLeft" || e.key === "ArrowDown")
                    setSplit((s) => clamp(s - step, 0, 1));
                  else if (e.key === "ArrowRight" || e.key === "ArrowUp")
                    setSplit((s) => clamp(s + step, 0, 1));
                  else if (e.key === "Home") setSplit(0);
                  else if (e.key === "End") setSplit(1);
                  else return;
                  e.preventDefault();
                }}
              >
                <svg viewBox="0 0 20 20" className="size-4" aria-hidden>
                  <path
                    d="M7 5L2 10l5 5M13 5l5 5-5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="pointer-events-none absolute end-auto start-3 top-3 rounded-sm bg-ink/75 px-2 py-0.5 text-[0.6875rem] font-medium text-mist">
                לפני
              </span>
              <span className="pointer-events-none absolute end-3 top-3 rounded-sm bg-ink/75 px-2 py-0.5 text-[0.6875rem] font-medium text-amber-soft">
                אחרי
              </span>
            </>
          ) : null}

          {/* honest label — always visible */}
          <p className="pointer-events-none absolute inset-x-2 bottom-2 mx-auto w-fit max-w-[calc(100%-1rem)] rounded-sm bg-ink/75 px-2 py-1 text-center text-[0.625rem] leading-tight text-mist/90 backdrop-blur-[2px] sm:text-[0.6875rem]">
            {HONEST_LABEL}
          </p>
        </div>
      </div>

      {/* ── spec line ── */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 px-3 py-2 text-[0.75rem] text-steel">
        <span className="font-medium text-mist">
          {decal ? DECAL_FILM_LABEL[decal.type] : STYLE_LABELS[sign.style]}
          {decal?.assumedType ? <span className="font-normal text-steel"> (לדוגמה)</span> : null}
        </span>
        <span className="text-mist">
          {decal && decal.panes > 1 ? `${decal.panes} זגוגיות, ` : null}
          <span className="num" dir="ltr">
            {sign.widthCm} × {sign.heightCm}
          </span>
          &nbsp;ס״מ
          {decal && decal.panes > 1 ? " כל אחת" : null}
          {sign.assumedDims ? <span className="text-steel"> (משוער)</span> : null}
        </span>
        {decal ? (
          <>
            <span aria-hidden>·</span>
            <span>
              {decal.side === "inside" ? "הדבקה מבפנים" : "הדבקה מבחוץ"}
              {decal.assumedSide ? " (לדוגמה)" : null}
            </span>
          </>
        ) : (
          <>
            <span aria-hidden>·</span>
            <span>
              {sign.artwork ? "לפי הקובץ שלכם" : sign.materialLabel}
              {sign.assumedMaterial && !sign.artwork ? " (לדוגמה)" : null}
            </span>
            <span aria-hidden>·</span>
            <span>
              {LIGHTING_LABELS[sign.lighting]}
              {sign.lighting !== "none" ? (
                <>{" "}<span className="num">{sign.temperatureK}K</span></>
              ) : null}
            </span>
          </>
        )}
        {/* logo-only letters have no text → no letter height (closure N-E: "~0 ס״מ") */}
        {(isLetterStyle(sign.style) || decal?.type === "cut-vinyl" || decal?.type === "frosted") &&
        !sign.artwork &&
        Math.round(sign.font.letterHeightCm) >= 1 ? (
          <>
            <span aria-hidden>·</span>
            <span>
              גובה אות ~
              <span className="num">
                {Math.round(sign.font.letterHeightCm)}
              </span>
              &nbsp;ס״מ
            </span>
          </>
        ) : null}
      </div>

      {scene.notes.length || nightNote ? (
        <ul className="space-y-0.5 px-3 pb-2 text-[0.75rem] text-steel">
          {[...scene.notes, ...(nightNote ? [nightNote] : [])].map((n) => (
            <li key={n} className="flex gap-1.5">
              <span
                aria-hidden
                className="mt-[0.45em] inline-block size-1 shrink-0 rounded-full bg-steel"
              />
              {n}
            </li>
          ))}
        </ul>
      ) : null}

      {/* ── variants ── */}
      {variantsOpen ? (
        <div
          id={`${uid}-variants`}
          className="border-t border-white/10 px-3 py-3"
        >
          <p className="mb-2 text-[0.8125rem] font-medium text-mist">
            3 חלופות להשוואה — בחרו אחת
          </p>
          <div className="grid grid-cols-3 gap-2">
            {variants.map((v, i) => {
              const vp = applyVariant(variantBase ?? merged, v);
              const vs = projectToScene(vp, {
                photoSize: photoSize
                  ? { width: photoSize.width, height: photoSize.height }
                  : undefined,
                placement,
              });
              const selected = (merged.variant ?? 0) === i;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => chooseVariant(v)}
                  className={cn(
                    "group overflow-hidden rounded-[var(--radius-md)] bg-ink text-start ring-1 transition",
                    selected
                      ? "ring-2 ring-amber"
                      : "ring-white/10 hover:ring-white/30",
                  )}
                >
                  <SceneSvg
                    scene={vs}
                    night={night}
                    idPrefix={`${uid}v${i}${night ? "n" : "d"}`}
                    quality="thumb"
                    showDims={false}
                    className="aspect-[16/10] h-auto w-full"
                  />
                  <span className="block px-2 pt-1.5 text-[0.75rem] font-medium text-mist">
                    {v.label}
                  </span>
                  <span className="block px-2 pb-2 text-[0.6875rem] leading-snug text-steel max-sm:hidden">
                    {v.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* ── quick edits ── */}
      {editsOpen ? (
        <div
          id={`${uid}-edits`}
          className="grid gap-3 border-t border-white/10 px-3 py-3 sm:grid-cols-2"
        >
          {byFile ? (
            /* m4: a print file defines the text and colours — editing them here would change nothing real */
            <div className="grid content-start gap-1.5 text-[0.75rem] text-steel">
              <p>
                טקסט וצבעים — לפי הקובץ שלכם
                {fileName ? (
                  <>
                    {" · "}
                    <bdi className="text-mist">{fileName}</bdi>
                  </>
                ) : null}
              </p>
              {onReplaceFile ? (
                <>
                  <input
                    ref={replaceRef}
                    type="file"
                    accept={DESIGN_ACCEPT}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void replaceFile(f);
                    }}
                  />
                  <button
                    type="button"
                    disabled={replacing.s === "busy"}
                    onClick={() => replaceRef.current?.click()}
                    className="inline-flex h-9 w-fit items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-mist ring-1 ring-white/20 transition hover:text-chalk hover:ring-white/40 disabled:opacity-70"
                  >
                    {replacing.s === "busy" ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <FileUp aria-hidden className="size-3.5" />}
                    {replacing.s === "busy" ? "מעלה…" : "החלפת קובץ"}
                  </button>
                  {replacing.s === "sent" ? <p className="text-mist">הקובץ החדש נשלח בשיחה — ההדמיה תתעדכן עם תשובת היועץ.</p> : null}
                  {replacing.s === "error" ? <p className="text-amber-soft">{replacing.msg}</p> : null}
                </>
              ) : (
                <p>להחלפת הקובץ צרפו קובץ חדש בשיחה, בכפתור הצירוף שליד תיבת ההודעה.</p>
              )}
            </div>
          ) : (
            <label className="grid gap-1 text-[0.75rem] text-steel">
              {decal ? "כיתוב על המדבקה" : "טקסט על השלט"}
              <input
                type="text"
                dir="rtl"
                maxLength={40}
                value={merged.text ?? ""}
                placeholder={sign.text || "שם העסק"}
                onChange={(e) =>
                  patch(decal ? { text: e.target.value, decal: { ...(merged.decal ?? {}), plain: false } } : { text: e.target.value }, true)
                }
                className="h-9 rounded-[var(--radius-sm)] bg-ink px-2.5 text-[0.9375rem] text-chalk ring-1 ring-white/15 placeholder:text-steel focus:ring-amber/70 focus:outline-none"
              />
            </label>
          )}
          {decal ? (
            <label className="grid gap-1 text-[0.75rem] text-steel">
              סוג המדבקה
              <select
                value={decal.type}
                onChange={(e) => {
                  const type = e.target.value as DecalType;
                  patch({
                    style: "window-decal",
                    decal: { ...(merged.decal ?? {}), type },
                    material: DECAL_FILM_LABEL[type],
                    lighting: "none",
                  });
                }}
                className="h-9 rounded-[var(--radius-sm)] bg-ink px-2 text-[0.875rem] text-chalk ring-1 ring-white/15 focus:ring-amber/70 focus:outline-none"
              >
                {DECAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {DECAL_FILM_LABEL[t]}
                  </option>
                ))}
              </select>
            </label>
          ) : (
          <label className="grid gap-1 text-[0.75rem] text-steel">
            סוג שלט
            <select
              value={sign.style}
              onChange={(e) => {
                const style = e.target.value as SignStyle;
                patch({ style, lighting: STYLE_DEFAULTS[style].lighting });
              }}
              className="h-9 rounded-[var(--radius-sm)] bg-ink px-2 text-[0.875rem] text-chalk ring-1 ring-white/15 focus:ring-amber/70 focus:outline-none"
            >
              {STYLES.map((s) => (
                <option key={s} value={s}>
                  {STYLE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          )}

          {decal ? (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-[0.75rem] text-steel">צד ההדבקה</legend>
              <div className="flex flex-wrap items-center gap-1.5">
                {DECAL_SIDES.map(([side, label]) => (
                  <Chip key={side} pressed={!decal.assumedSide && decal.side === side} onClick={() => patchDecal({ side })}>
                    {label}
                  </Chip>
                ))}
              </div>
            </fieldset>
          ) : null}

          {decal && decal.type === "cut-vinyl" && !byFile ? (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-[0.75rem] text-steel">צבע הוויניל</legend>
              <div className="flex flex-wrap gap-1.5">
                {VINYL_SWATCHES.map((sw) => (
                  <button
                    key={sw.name}
                    type="button"
                    aria-pressed={sign.fg === sw.fg}
                    aria-label={sw.name}
                    title={sw.name}
                    onClick={() => patch({ colors: { foreground: sw.fg, background: sw.fg } })}
                    className={cn(
                      "relative grid size-8 place-items-center rounded-full ring-1 transition",
                      sign.fg === sw.fg ? "ring-2 ring-amber" : "ring-white/20 hover:ring-white/50",
                    )}
                    style={{ background: "#3a3a40" }}
                  >
                    <span className="block size-3.5 rounded-full ring-1 ring-black/20" style={{ background: sw.fg }} />
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {byFile || decal ? null : (
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-[0.75rem] text-steel">
              {isLetterStyle(sign.style) ? "צבע אותיות" : "צבעים"}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {swatches.map((sw) => {
                const active =
                  sign.fg === sw.fg &&
                  (isLetterStyle(sign.style) || sign.bg === sw.bg);
                return (
                  <button
                    key={sw.name}
                    type="button"
                    aria-pressed={active}
                    aria-label={sw.name}
                    title={sw.name}
                    onClick={() =>
                      patch({
                        colors: { foreground: sw.fg, background: sw.bg },
                      })
                    }
                    className={cn(
                      "relative grid size-8 place-items-center rounded-full ring-1 transition",
                      active
                        ? "ring-2 ring-amber"
                        : "ring-white/20 hover:ring-white/50",
                    )}
                    style={{
                      background: isLetterStyle(sign.style) ? "#3a3a40" : sw.bg,
                    }}
                  >
                    <span
                      className="block size-3.5 rounded-full ring-1 ring-black/20"
                      style={{ background: sw.fg }}
                    />
                  </button>
                );
              })}
            </div>
          </fieldset>
          )}

          <fieldset className="grid gap-1">
            <legend className="mb-1 text-[0.75rem] text-steel">{decal ? "מידות הזגוגית" : "גודל"}</legend>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={decal ? "הקטנת המדבקה ב-10%" : "הקטנת השלט ב-10%"}
                onClick={() =>
                  patch(scaleDims(sign.widthCm, sign.heightCm, 0.9))
                }
                className="grid size-8 place-items-center rounded-full bg-ink ring-1 ring-white/15 hover:ring-white/40"
              >
                <Minus aria-hidden className="size-3.5" />
              </button>
              <span
                className="min-w-[7.5rem] text-center text-[0.875rem] text-chalk"
                aria-live="polite"
              >
                <span className="num">
                  {sign.widthCm} × {sign.heightCm}
                </span>
                &nbsp;ס״מ
              </span>
              <button
                type="button"
                aria-label={decal ? "הגדלת המדבקה ב-10%" : "הגדלת השלט ב-10%"}
                onClick={() =>
                  patch(scaleDims(sign.widthCm, sign.heightCm, 1.1))
                }
                className="grid size-8 place-items-center rounded-full bg-ink ring-1 ring-white/15 hover:ring-white/40"
              >
                <Plus aria-hidden className="size-3.5" />
              </button>
            </div>
          </fieldset>

          {decal ? null : (
          <fieldset className="grid gap-1 sm:col-span-2">
            <legend className="mb-1 text-[0.75rem] text-steel">תאורה</legend>
            <div className="flex flex-wrap items-center gap-1.5">
              {lightingOptions.map((m: LightingMode) => (
                <Chip
                  key={m}
                  pressed={sign.lighting === m}
                  onClick={() => {
                    patch({ lighting: m });
                    if (m !== "none") toggleNight(true);
                  }}
                >
                  {LIGHTING_LABELS[m]}
                </Chip>
              ))}
              {sign.lighting !== "none" ? (
                <span
                  className="ms-1 flex items-center gap-1.5 border-s border-white/10 ps-2.5"
                  role="group"
                  aria-label="גוון אור"
                >
                  {TEMPS.map((t) => (
                    <Chip
                      key={t}
                      pressed={sign.temperatureK === t}
                      onClick={() => patch({ colorTemperatureK: t })}
                    >
                      <span
                        aria-hidden
                        className="me-1 inline-block size-2 rounded-full"
                        style={{
                          background:
                            t === 3000
                              ? "#ffc56e"
                              : t === 4000
                                ? "#ffe6c2"
                                : "#e3efff",
                        }}
                      />
                      <span className="num">{t}K</span>
                    </Chip>
                  ))}
                </span>
              ) : null}
            </div>
          </fieldset>
          )}

          {isPhoto ? (
            <label className="grid gap-1 text-[0.75rem] text-steel sm:col-span-2">
              {decal ? "גודל המדבקה על התמונה (גררו את המדבקה כדי להתאים לזכוכית)" : "גודל השלט על התמונה (גררו את השלט כדי להזיז)"}
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(currentPlacement().w * 100)}
                onChange={(e) =>
                  setPlacement({
                    ...currentPlacement(),
                    w: +e.target.value / 100,
                  })
                }
                className="accent-amber"
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {/* ── production-state legend (DfM) ── */}
      <ol
        aria-label="שלבי התוצר"
        className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-white/10 px-3 py-2 text-[0.6875rem]"
      >
        {STATES.map((s, i) => (
          <li
            key={s}
            className="flex items-center gap-1"
            aria-current={i === productionStage ? "step" : undefined}
          >
            {i > 0 ? (
              <span aria-hidden className="mx-0.5 h-px w-3 bg-white/20" />
            ) : null}
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
                i === productionStage
                  ? "bg-amber/15 text-amber-soft ring-1 ring-amber/40"
                  : i < productionStage
                    ? "text-mist"
                    : "text-steel",
              )}
            >
              {i <= productionStage ? (
                <Check aria-hidden className="size-3" />
              ) : (
                <span
                  aria-hidden
                  className="inline-block size-1.5 rounded-full bg-current opacity-60"
                />
              )}
              {s}
            </span>
          </li>
        ))}
      </ol>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {isPhoto ? (
        <p id={`${uid}-sign-hint`} className="sr-only">
          {decal
            ? "חצים להזזה, Shift+חץ לצעד גדול, פלוס ומינוס לשינוי גודל. אפשר גם להקיש על התמונה כדי להציב שם את המדבקה."
            : "חצים להזזה, Shift+חץ לצעד גדול, פלוס ומינוס לשינוי גודל. אפשר גם להקיש על התמונה כדי להציב שם את השלט."}
        </p>
      ) : null}
    </section>
  );
}

function SegBtn({
  pressed,
  onClick,
  label,
  children,
  lit,
}: {
  pressed: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  lit?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-medium transition",
        pressed
          ? lit
            ? "bg-carbon text-amber-soft shadow-[0_0_14px_rgba(255,181,71,0.25)]"
            : "bg-mist text-ink"
          : "text-steel hover:text-mist",
      )}
    >
      {children}
      {label}
    </button>
  );
}

function ToolBtn({
  pressed,
  onClick,
  label,
  children,
  controls,
  hideLabelOnMobile,
}: {
  pressed: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  controls?: string;
  hideLabelOnMobile?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-controls={controls}
      aria-label={hideLabelOnMobile ? label : undefined}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[0.8125rem] ring-1 transition",
        pressed
          ? "bg-white/10 text-chalk ring-white/25"
          : "text-steel ring-white/10 hover:text-mist hover:ring-white/25",
      )}
    >
      {children}
      <span className={cn(hideLabelOnMobile && "@max-lg:sr-only")}>{label}</span>
    </button>
  );
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center rounded-full px-2.5 text-[0.75rem] ring-1 transition",
        pressed
          ? "bg-mist text-ink ring-mist"
          : "text-mist ring-white/15 hover:ring-white/40",
      )}
    >
      {children}
    </button>
  );
}

export default SignVisualizer;
