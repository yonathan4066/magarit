import type {
  Arrow,
  Attachment,
  DecalType,
  LightingMode,
  ProjectSpec,
  SignStyle,
} from "@/lib/agent/types";
import { emittedColor, kelvinTint, normalizeColor, shade } from "./color";
import { FRAME_CM, MAX_DRAWN_PANES, MULLION_CM, decalEnvelope, decalLayout, decalSillCm } from "./decal";
import { fitText } from "./text";
import type {
  ColorTemperature,
  MaterialLook,
  SceneCamera,
  SceneKind,
  SceneSpec,
  SignPlacement,
  SignRender,
} from "./types";

/* ───────────────────────────── style defaults ───────────────────────────── */

interface StyleDefaults {
  w: number;
  h: number;
  fg: string;
  bg: string;
  accent: string;
  material: MaterialLook;
  lighting: LightingMode;
  depth: number;
  standoff: number;
  label: string;
}

export const STYLE_DEFAULTS: Record<SignStyle, StyleDefaults> = {
  "channel-letters": {
    w: 280,
    h: 60,
    fg: "#ffffff",
    bg: "transparent",
    accent: "#1b1b1e",
    material: "acrylic",
    lighting: "front",
    depth: 10,
    standoff: 0,
    label: "אותיות תלת־ממד מוארות",
  },
  "halo-letters": {
    w: 220,
    h: 50,
    fg: "#c9ccd1",
    bg: "transparent",
    accent: "#8b8e95",
    material: "metal",
    lighting: "halo",
    depth: 5,
    standoff: 4,
    label: "אותיות עם תאורת Halo",
  },
  "flat-letters": {
    w: 220,
    h: 50,
    fg: "#1b1b1e",
    bg: "transparent",
    accent: "#3a3a40",
    material: "pvc",
    lighting: "none",
    depth: 2,
    standoff: 0,
    label: "אותיות CNC לא מוארות",
  },
  lightbox: {
    w: 300,
    h: 80,
    fg: "#111113",
    bg: "#ffffff",
    accent: "#2a2a2f",
    material: "acrylic",
    lighting: "internal",
    depth: 15,
    standoff: 0,
    label: "ארגז מואר",
  },
  panel: {
    w: 300,
    h: 80,
    fg: "#ffffff",
    bg: "#1b1b1e",
    accent: "#8b8e95",
    material: "alucobond",
    lighting: "none",
    depth: 0.4,
    standoff: 0,
    label: "לוח אלוקובונד",
  },
  banner: {
    w: 300,
    h: 100,
    fg: "#111113",
    bg: "#ffffff",
    accent: "#1b1b1e",
    material: "vinyl",
    lighting: "none",
    depth: 0,
    standoff: 0,
    label: "שמשונית",
  },
  "glass-spacers": {
    w: 80,
    h: 50,
    fg: "#111113",
    bg: "glass",
    accent: "#b9bcc2",
    material: "glass",
    lighting: "none",
    depth: 1,
    standoff: 2.5,
    label: "זכוכית עם ספייסרים",
  },
  "neon-flex": {
    w: 120,
    h: 45,
    fg: "#ffb547",
    bg: "transparent",
    accent: "#d9d7d2",
    material: "acrylic",
    lighting: "internal",
    depth: 1.5,
    standoff: 2,
    label: "ניאון LED גמיש",
  },
  "parking-sign": {
    w: 100,
    h: 100,
    fg: "#ffffff",
    bg: "#0b4ea2",
    accent: "#ffffff",
    material: "aluminium",
    lighting: "none",
    depth: 0.3,
    standoff: 0,
    label: "שלט חניון / הכוונה",
  },
  "window-decal": {
    w: 180,
    h: 220,
    fg: "#ffffff",
    bg: "transparent",
    accent: "#e8a33d",
    material: "vinyl",
    lighting: "none",
    depth: 0,
    standoff: 0,
    label: "מדבקה לחלון ראווה",
  },
};

/** the film a window decal is made of (matches the engine's material line) */
export const DECAL_FILM_LABEL: Record<DecalType, string> = {
  "cut-vinyl": "ויניל חיתוך",
  "full-print": "ויניל מודפס",
  frosted: "ויניל חלבי (אמרקי)",
  perforated: "ויניל מחורר (One Way Vision)",
};

export const STYLE_LABELS: Record<SignStyle, string> = Object.fromEntries(
  Object.entries(STYLE_DEFAULTS).map(([k, v]) => [k, v.label]),
) as Record<SignStyle, string>;

/** Which lighting modes are physically meaningful per style (DfM: never offer impossible combos). */
export function allowedLighting(style: SignStyle): LightingMode[] {
  switch (style) {
    case "channel-letters":
      return ["front", "halo", "none"];
    case "halo-letters":
      return ["halo", "none"];
    case "flat-letters":
      return ["none", "front"];
    case "lightbox":
      return ["internal", "none"];
    case "panel":
    case "banner":
      return ["none", "front"];
    case "glass-spacers":
      return ["none", "halo"];
    case "neon-flex":
      return ["internal", "none"];
    case "parking-sign":
      return ["none", "internal", "front"];
    case "window-decal":
      // a film on glass has no light of its own — at night it is seen against the lit interior
      return ["none"];
  }
}

export const LIGHTING_LABELS: Record<LightingMode, string> = {
  none: "ללא תאורה",
  front: "תאורה חזיתית",
  halo: "Halo (אחורית)",
  internal: "תאורה פנימית",
};

/** Normalise a requested lighting mode to one the style supports. */
export function resolveLighting(
  style: SignStyle,
  requested?: LightingMode,
): LightingMode {
  const allowed = allowedLighting(style);
  if (!requested) return STYLE_DEFAULTS[style].lighting;
  if (allowed.includes(requested)) return requested;
  // closest physical equivalent
  if (requested === "internal" && allowed.includes("front")) return "front";
  if (requested === "front" && allowed.includes("internal")) return "internal";
  if (requested === "front" && allowed.includes("halo")) return "halo";
  if (requested === "halo" && allowed.includes("front")) return "front";
  return allowed[0];
}

/* ───────────────────────────── materials ───────────────────────────── */

export const MATERIAL_LABELS: Record<MaterialLook, string> = {
  aluminium: "אלומיניום",
  alucobond: "אלוקובונד",
  acrylic: "אקריליק (פרספקס)",
  vinyl: "ויניל / שמשונית",
  glass: "זכוכית",
  metal: "נירוסטה מוברשת",
  pvc: "PVC מוקצף",
  wood: "עץ",
};

/** Map a free-text Hebrew/English material description to a render look. */
export function materialLook(
  material: string | undefined,
  style: SignStyle,
): MaterialLook {
  const m = (material ?? "").toLowerCase();
  if (!m) return STYLE_DEFAULTS[style].material;
  if (/אלוקובונד|alucobond|דיבונד|dibond|acm/.test(m)) return "alucobond";
  if (/זכוכית|glass/.test(m)) return "glass";
  if (/פרספקס|אקריל|plexi|acrylic/.test(m)) return "acrylic";
  if (/נירוסט|stainless|פליז|brass|נחושת|copper|metal|מתכת/.test(m))
    return "metal";
  if (/אלומיניום|aluminium|aluminum|פח/.test(m)) return "aluminium";
  if (/ויניל|vinyl|מש|mesh|שמשונית|בד|פלקס|flex/.test(m)) return "vinyl";
  if (/pvc|פי\.?וי\.?סי|קאפה|kapa|פוליגל|forex|פורקס/.test(m)) return "pvc";
  if (/עץ|wood|mdf|דיקט/.test(m)) return "wood";
  return STYLE_DEFAULTS[style].material;
}

/**
 * The face material a catalog product is made of, read from its Hebrew name — so a flex lightbox never shows
 * "אקריליק". Returns undefined when the name does not state a material (the caller falls back to the style default).
 */
export function materialFromProduct(
  productName: string | undefined,
): { look: MaterialLook; label: string } | undefined {
  const n = productName ?? "";
  if (!n) return undefined;
  if (/פנפלקס|פלקס|flex/i.test(n)) return { look: "vinyl", label: "פלקס מתוח" };
  if (/רשת|מאש|mesh/i.test(n)) return { look: "vinyl", label: "רשת מאש" };
  if (/פרספקס|אקריל|plexi|acrylic/i.test(n))
    return { look: "acrylic", label: MATERIAL_LABELS.acrylic };
  if (/אלוקובונד|דיבונד|alucobond|dibond/i.test(n))
    return { look: "alucobond", label: MATERIAL_LABELS.alucobond };
  if (/זכוכית|glass/i.test(n)) return { look: "glass", label: MATERIAL_LABELS.glass };
  if (/נירוסט|פליז|stainless|brass/i.test(n))
    return { look: "metal", label: MATERIAL_LABELS.metal };
  const tin = /(^|[^א-ת])מ?פח([^א-ת]|$)/.test(n);
  if (tin || /אלומיניום|aluminium|aluminum/i.test(n))
    return { look: "aluminium", label: tin ? "פח" : MATERIAL_LABELS.aluminium };
  if (/pvc|פורקס|forex|קאפה|kapa/i.test(n)) return { look: "pvc", label: MATERIAL_LABELS.pvc };
  if (/ויניל|vinyl|שמשוני|באנר|banner/i.test(n))
    return { look: "vinyl", label: MATERIAL_LABELS.vinyl };
  if (/(^|[^א-ת])עץ([^א-ת]|$)|wood/i.test(n)) return { look: "wood", label: MATERIAL_LABELS.wood };
  return undefined;
}

/* ───────────────────────────── style inference ───────────────────────────── */

export function inferStyle(
  p: Pick<ProjectSpec, "style" | "journey" | "lighting" | "productName">,
): SignStyle {
  if (p.style) return p.style;
  if (p.journey === "window-decal") return "window-decal";
  const n = p.productName ?? "";
  if (/שמשוני|באנר|banner/.test(n)) return "banner";
  if (/ניאון|neon/.test(n)) return "neon-flex";
  if (/זכוכית|ספייסר/.test(n)) return "glass-spacers";
  if (/ארגז|lightbox/.test(n)) return "lightbox";
  if (/חניון|הכוונה|parking/.test(n)) return "parking-sign";
  if (/halo|הילה/i.test(n)) return "halo-letters";
  if (/אותיות/.test(n))
    return p.lighting === "none" ? "flat-letters" : "channel-letters";
  if (/אלוקובונד|פח|לוח/.test(n)) return "panel";
  switch (p.journey) {
    case "banner":
      return "banner";
    case "parking":
      return "parking-sign";
    case "store-sign":
      return p.lighting === "none" ? "flat-letters" : "channel-letters";
    default:
      return "panel";
  }
}

export function defaultText(
  p: Pick<ProjectSpec, "journey" | "arrow">,
  style: SignStyle,
): string {
  if (style === "parking-sign" || p.journey === "parking")
    return p.arrow && p.arrow !== "none" ? "יציאה" : "חניה";
  if (style === "banner" || p.journey === "banner") return "שם העסק";
  return "שם העסק";
}

/* ───────────────────────────── layout inside the sign ───────────────────────────── */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SignLayout {
  /** text centre x, baseline y (relative to sign centre, cm) */
  textX: number;
  textY: number;
  textSize: number;
  textWidth: number;
  sub?: { x: number; y: number; size: number };
  arrow?: Box & { dir: Arrow };
  logo?: Box;
  /** inner face rect (inside frame / margins) */
  face: Box;
}

const isLetters = (s: SignStyle) =>
  s === "channel-letters" ||
  s === "halo-letters" ||
  s === "flat-letters" ||
  s === "neon-flex";
export const isLetterStyle = isLetters;

/** Pure layout of text / subtext / arrow / logo inside the sign envelope (cm, centred at 0,0). */
export function layoutSign(
  sign: Pick<
    SignRender,
    "style" | "text" | "subtext" | "arrow" | "widthCm" | "heightCm" | "logoUrl"
  > & { logoAspect?: number },
): SignLayout {
  const { style, widthCm: w, heightCm: h } = sign;
  const letters = isLetters(style);
  const pad = letters
    ? 0
    : style === "banner"
      ? Math.min(w, h) * 0.1
      : Math.min(w, h) * (style === "parking-sign" ? 0.1 : 0.14);
  const frame = style === "lightbox" ? Math.min(6, h * 0.08) : 0;
  const face: Box = {
    x: -w / 2 + frame,
    y: -h / 2 + frame,
    w: w - frame * 2,
    h: h - frame * 2,
  };
  let inner: Box = {
    x: -w / 2 + pad + frame,
    y: -h / 2 + pad + frame,
    w: w - 2 * (pad + frame),
    h: h - 2 * (pad + frame),
  };

  let arrow: SignLayout["arrow"];
  if (sign.arrow && sign.arrow !== "none") {
    const vertical = sign.arrow === "up" || sign.arrow === "down";
    const portrait = inner.h > inner.w * 0.9;
    if (portrait) {
      // arrow on top half (parking 1×1 m "יציאה ←" layout)
      const side = Math.min(inner.w * 0.7, inner.h * 0.5);
      arrow = { x: -side / 2, y: inner.y, w: side, h: side, dir: sign.arrow };
      inner = {
        x: inner.x,
        y: inner.y + side + inner.h * 0.06,
        w: inner.w,
        h: inner.h - side - inner.h * 0.06,
      };
    } else {
      const side = Math.min(inner.h, inner.w * 0.3);
      // arrow sits at the side it points to; vertical / start-side arrows sit at the start (right in RTL)
      const atLeft = sign.arrow === "left" || sign.arrow === "up-left";
      const ax = atLeft ? inner.x : inner.x + inner.w - side;
      arrow = {
        x: ax,
        y: inner.y + (inner.h - side) / 2,
        w: side,
        h: side,
        dir: sign.arrow,
      };
      const gap = side * 0.25;
      inner = {
        x: atLeft ? inner.x + side + gap : inner.x,
        y: inner.y,
        w: inner.w - side - gap,
        h: inner.h,
      };
      void vertical;
    }
  }

  let logo: Box | undefined;
  const logoOnly = !!sign.logoUrl && !sign.text.trim();
  if (sign.logoUrl) {
    // the box follows the logo's own proportions (a wide wordmark in a square box shrank to a ~30 px badge, M3)
    const ar = Math.min(8, Math.max(0.2, sign.logoAspect && Number.isFinite(sign.logoAspect) ? sign.logoAspect : 1));
    const fit = (area: Box): Box => {
      let lw = area.w;
      let lh = lw / ar;
      if (lh > area.h) {
        lh = area.h;
        lw = lh * ar;
      }
      return { x: area.x + (area.w - lw) / 2, y: area.y + (area.h - lh) / 2, w: lw, h: lh };
    };
    if (logoOnly) {
      // the logo IS the sign: scale it to the face (letters: the whole envelope), with a slim margin on plates
      const m = letters ? 0 : Math.min(face.w, face.h) * 0.08;
      const area = arrow ? inner : { x: face.x + m, y: face.y + m, w: face.w - 2 * m, h: face.h - 2 * m };
      logo = fit(area);
    } else {
      // beside the text at the start (right) side in RTL: full text height, up to ~45% of the width
      const b = fit({ x: inner.x + inner.w * 0.55, y: inner.y, w: inner.w * 0.45, h: inner.h });
      logo = { ...b, x: inner.x + inner.w - b.w };
      const gap = Math.min(b.w, b.h) * 0.18;
      inner = { x: inner.x, y: inner.y, w: inner.w - b.w - gap, h: inner.h };
    }
  }
  if (logoOnly)
    return { textX: 0, textY: 0, textSize: 0, textWidth: 0, arrow, logo, face };

  const hasSub = !!sign.subtext?.trim();
  const mainH = hasSub ? inner.h * 0.66 : inner.h;
  const main = fitText(sign.text, inner.w, mainH);
  const mainCy = inner.y + mainH / 2;
  let sub: SignLayout["sub"];
  if (hasSub) {
    const subH = inner.h * 0.24;
    const s = fitText(sign.subtext!, inner.w, subH, 500);
    const subCy = inner.y + inner.h - subH / 2;
    sub = {
      x: inner.x + inner.w / 2,
      y: subCy + s.baseline,
      size: Math.min(s.size, main.size * 0.5),
    };
  }
  return {
    textX: inner.x + inner.w / 2,
    textY: mainCy + main.baseline,
    textSize: main.size,
    textWidth: main.width,
    sub,
    arrow,
    logo,
    face,
  };
}

/* ───────────────────────────── project → sign ───────────────────────────── */

function firstImage(
  atts: Attachment[] | undefined,
  kinds: Attachment["kind"][],
): Attachment | undefined {
  return (atts ?? []).find(
    (a) =>
      kinds.includes(a.kind) &&
      (!a.mime || a.mime.startsWith("image/")) &&
      !!a.url,
  );
}

/**
 * The customer's print-ready design, if any: an image design-file is shown on the face as-is; a PDF/AI/EPS
 * (or the "I have a print file" answer before the upload) becomes a neutral placard naming the file.
 */
export function artworkFor(p: ProjectSpec): SignRender["artwork"] {
  const files = (p.attachments ?? []).filter((a) => a.kind === "design-file");
  // the newest file is the current design ("החלפת קובץ" sends a new upload; the older one stays on record)
  const latest = files[files.length - 1];
  if (latest && !!latest.url && latest.mime?.startsWith("image/") && !/hei[cf]/i.test(latest.mime))
    return { kind: "image", url: latest.url, name: latest.name };
  if (latest) return { kind: "file", name: latest.name };
  if (p.design?.hasPrintReadyFile) return { kind: "file" };
  return undefined;
}

export function signFromProject(p: ProjectSpec): SignRender {
  const style = inferStyle(p);
  const d = STYLE_DEFAULTS[style];
  const temperatureK: ColorTemperature = p.colorTemperatureK ?? 3000;
  const lighting = resolveLighting(style, p.lighting);

  let widthCm = clampCm(p.widthCm);
  let heightCm = clampCm(p.heightCm);
  const assumedDims = !widthCm || !heightCm;
  const aspect = d.w / d.h;
  if (!widthCm && heightCm) widthCm = Math.round(heightCm * aspect);
  if (!heightCm && widthCm) heightCm = Math.round(widthCm / aspect);
  if (!widthCm || !heightCm) {
    widthCm = d.w;
    heightCm = d.h;
  }

  const fgIn = normalizeColor(p.colors?.foreground);
  let fg = fgIn ?? (style === "neon-flex" ? kelvinTint(temperatureK) : d.fg);
  let bg = normalizeColor(p.colors?.background) ?? d.bg;
  const accent = normalizeColor(p.colors?.accent) ?? d.accent;
  // letter styles have no background: if the spec gives one, treat it as the face colour when fg absent
  if (isLetters(style)) {
    if (!fgIn && p.colors?.background)
      fg = normalizeColor(p.colors.background) ?? fg;
    bg = "transparent";
  }
  if (style === "glass-spacers") bg = "glass";

  // face material: the customer's choice › what the catalog product is made of › the style default (assumed)
  const fromProduct = p.material?.trim() ? undefined : materialFromProduct(p.productName);
  const material = p.material?.trim()
    ? materialLook(p.material, style)
    : (fromProduct?.look ?? STYLE_DEFAULTS[style].material);
  const lit = lighting !== "none";
  const glow =
    style === "halo-letters" || lighting === "halo"
      ? kelvinTint(temperatureK)
      : style === "lightbox"
        ? emittedColor(bg === "transparent" ? "#ffffff" : bg, temperatureK)
        : emittedColor(fg, temperatureK);

  const returnColor =
    style === "channel-letters"
      ? (normalizeColor(p.colors?.accent) ?? "#1b1b1e")
      : style === "halo-letters"
        ? shade(fg, 0.35)
        : shade(fg, 0.28);

  const artwork = artworkFor(p);
  const logo = artwork ? undefined : firstImage(p.attachments, ["logo"]);
  const logoFile = !artwork && !logo && (p.attachments ?? []).some((a) => a.kind === "logo");
  // M3: a logo with no sign text (or an explicit "רק הלוגו") fills the face — never "שם העסק" over a real logo.
  // `design.logoOnly` is an optional engine field, read defensively.
  const logoOnly = !!logo && (!(p.text ?? "").trim() || (p.design as { logoOnly?: unknown } | undefined)?.logoOnly === true);
  const text =
    artwork?.kind === "file"
      ? "העיצוב שלכם"
      : logoOnly
        ? ""
        : (p.text ?? "").trim() ||
          (artwork ? "העיצוב שלכם" : logoFile ? "הלוגו שלכם" : defaultText(p, style));
  const sign: SignRender = {
    style,
    text,
    subtext: p.subtext?.trim() || undefined,
    arrow: p.arrow ?? "none",
    widthCm,
    heightCm,
    assumedDims,
    fg,
    bg,
    accent,
    returnColor,
    material,
    materialLabel:
      p.material?.trim() || fromProduct?.label || MATERIAL_LABELS[material],
    assumedMaterial: !p.material?.trim() && !fromProduct,
    lighting,
    temperatureK,
    glow: lit ? glow : fg,
    depthCm: d.depth,
    standoffCm: d.standoff,
    font: { sizeCm: 0, weight: 800, subSizeCm: 0, letterHeightCm: 0 },
    logoUrl: logo?.url,
    ...(logo?.width && logo.height ? { logoAspect: +(logo.width / logo.height).toFixed(4) } : {}),
    artwork,
    grommets: style === "banner" ? p.finishing?.grommets !== false : false,
    reflective:
      style === "parking-sign"
        ? p.finishing?.reflective !== false
        : !!p.finishing?.reflective,
  };
  if (style === "window-decal") return decalSign(p, sign);
  const L = layoutSign(sign);
  sign.font = {
    sizeCm: L.textSize,
    weight: 800,
    subSizeCm: L.sub?.size ?? 0,
    letterHeightCm: +(L.textSize * 0.6).toFixed(1),
  };
  return sign;
}

/** Brand-neutral graphic colours for a generated print (no customer file yet): deep teal + amber. */
export const DECAL_PRINT_BG = "#173a44";
export const DECAL_PRINT_ACCENT = "#e8a33d";

/**
 * A window decal: one pane = widthCm × heightCm, `quantity` identical panes. Cut vinyl takes the foreground colour
 * (default white); a print takes the customer's colours when given, else a neutral example palette.
 */
function decalSign(p: ProjectSpec, base: SignRender): SignRender {
  const type: DecalType = p.decal?.type ?? "cut-vinyl";
  const panes = Math.max(1, Math.min(999, Math.round(p.quantity ?? 1)));
  const side = p.decal?.side ?? (type === "perforated" ? "outside" : "inside");
  const printed = type === "full-print" || type === "perforated";
  const fg = normalizeColor(p.colors?.foreground) ?? "#ffffff";
  const bgIn = normalizeColor(p.colors?.background);
  const sign: SignRender = {
    ...base,
    fg: type === "frosted" ? "#f4f6f7" : fg,
    bg: printed ? (bgIn && bgIn !== fg ? bgIn : DECAL_PRINT_BG) : "transparent",
    accent: normalizeColor(p.colors?.accent) ?? DECAL_PRINT_ACCENT,
    returnColor: fg,
    material: "vinyl",
    materialLabel: DECAL_FILM_LABEL[type],
    assumedMaterial: !p.decal?.type,
    lighting: "none",
    glow: "#ffd39a",
    depthCm: 0,
    standoffCm: 0,
    grommets: false,
    reflective: false,
    arrow: "none",
    decal: {
      type,
      side,
      panes,
      drawnPanes: Math.min(panes, MAX_DRAWN_PANES),
      plain: type === "frosted" && !!p.decal?.plain && !(p.text ?? "").trim(),
      assumedType: !p.decal?.type,
      assumedSide: !p.decal?.side,
      mullionCm: MULLION_CM,
    },
  };
  // a plain frosted film carries no lettering; printed films show the customer's file when there is one
  if (sign.decal!.plain) sign.text = "";
  const L = decalLayout(type, sign.widthCm, sign.heightCm, sign.artwork ? "" : sign.text, sign.logoUrl ? { aspect: sign.logoAspect, only: !sign.text.trim() } : undefined);
  sign.font = {
    sizeCm: L.text?.size ?? 0,
    weight: 800,
    subSizeCm: 0,
    letterHeightCm: printed ? 0 : L.letterHeightCm,
  };
  return sign;
}

function clampCm(v?: number): number | undefined {
  if (!v || !Number.isFinite(v) || v <= 0) return undefined;
  return Math.min(Math.max(v, 5), 5000);
}

/* ───────────────────────────── scene + camera ───────────────────────────── */

export const OUTPUT_WIDTH = 1600;
export const DEFAULT_ASPECT = 16 / 10;

export function sceneKindFor(p: ProjectSpec, sign: SignRender): SceneKind {
  if (photoAttachment(p)) return "photo";
  if (sign.style === "window-decal") return "shopwindow";
  if (sign.style === "banner")
    return sign.heightCm > 210 || sign.widthCm > 900 ? "facade" : "fence";
  if (sign.style === "parking-sign" || p.journey === "parking")
    return p.environment === "outdoor" ? "parking-outdoor" : "parking-indoor";
  switch (p.journey) {
    case "store-sign":
      return "storefront";
    case "banner":
      return sign.heightCm > 210 ? "facade" : "fence";
    default:
      return p.environment === "outdoor" ? "storefront" : "lobby";
  }
}

export function photoAttachment(p: ProjectSpec): Attachment | undefined {
  return firstImage(p.attachments, ["storefront-photo", "site-photo"]);
}

/** Where the sign hangs in each built-in scene (world cm; y=0 is the ground, negative = up). */
export function mountPoint(
  kind: SceneKind,
  sign: Pick<SignRender, "widthCm" | "heightCm">,
): { x: number; y: number } {
  const h = sign.heightCm;
  switch (kind) {
    case "storefront":
      return { x: 0, y: -(318 + h / 2) }; // fascia above a 3 m glazed shopfront
    case "fence":
      return { x: 0, y: -Math.max(125, 22 + h / 2) };
    case "facade":
      return { x: 0, y: -(260 + h / 2) };
    case "parking-indoor":
      return { x: 0, y: -(Math.max(60, 175 - h / 2) + h / 2) };
    case "parking-outdoor":
      return { x: 0, y: -(210 + h / 2) }; // 2.1 m pedestrian clearance under a pole sign
    case "lobby":
      return { x: 0, y: -(Math.max(125, 165 - h / 2) + h / 2) }; // always clears a 105 cm reception desk
    case "shopwindow":
      return { x: 0, y: -(decalSillCm(h) + h / 2) }; // display window: glass from a low stall riser
    default:
      return { x: 0, y: 0 };
  }
}

const MIN_VIEW_W: Record<Exclude<SceneKind, "photo">, number> = {
  storefront: 860,
  fence: 760,
  facade: 1200,
  "parking-indoor": 820,
  "parking-outdoor": 760,
  lobby: 700,
  shopwindow: 720,
};

/** Frame the camera so the whole sign + a human-scale reference + the ground are visible. */
export function frameCamera(
  kind: Exclude<SceneKind, "photo">,
  signX: number,
  signY: number,
  w: number,
  h: number,
  aspect = DEFAULT_ASPECT,
): SceneCamera {
  let W = Math.max(MIN_VIEW_W[kind], w * 1.75);
  let H = W / aspect;
  const groundPad = kind === "storefront" || kind === "facade" ? 70 : 55;
  const top = signY - h / 2;
  const needH = groundPad - top + Math.max(60, h * 0.3);
  if (needH > H) {
    H = needH;
    W = H * aspect;
  }
  const y = groundPad - H;
  return { x: signX - W / 2, y, width: round(W), height: round(H) };
}

const round = (n: number) => Math.round(n * 100) / 100;

export interface SceneOptions {
  /** natural size of the customer photo once loaded (overrides attachment metadata) */
  photoSize?: { width: number; height: number };
  /** user placement of the sign on the photo */
  placement?: SignPlacement;
  aspect?: number;
}

export function defaultPlacement(
  sign: Pick<SignRender, "widthCm" | "heightCm" | "decal">,
  photo: { width: number; height: number },
): SignPlacement {
  if (sign.decal) {
    // window glass sits low and wide in a street photo: the group spans ~60% of the width, ≤ 62% of the height
    const env = decalEnvelope(sign);
    let w = 0.6;
    const hFrac = (w * photo.width) / (env.widthCm / env.heightCm) / photo.height;
    if (hFrac > 0.62) w = (0.62 * photo.height * (env.widthCm / env.heightCm)) / photo.width;
    return { cx: 0.5, cy: 0.58, w: round(w * 1000) / 1000 };
  }
  let w = 0.5;
  const signAspect = sign.widthCm / sign.heightCm;
  // keep the sign at most ~35% of the photo height
  const hFrac = (w * photo.width) / signAspect / photo.height;
  if (hFrac > 0.35) w = (0.35 * photo.height * signAspect) / photo.width;
  return { cx: 0.5, cy: 0.28, w: round(w * 1000) / 1000 };
}

/** The heart of the engine: ProjectSpec → render config. Pure & deterministic. */
export function projectToScene(
  p: ProjectSpec,
  opts: SceneOptions = {},
): SceneSpec {
  const sign = signFromProject(p);
  const kind = sceneKindFor(p, sign);
  const notes: string[] = [];
  if (sign.assumedDims)
    notes.push(
      // width-first in RTL text: the numbers sit in an LTR isolate (U+2066…U+2069), as in the Studio's dims() (M5)
      `מידות משוערות (\u2066${sign.widthCm} × ${sign.heightCm}\u2069 ס״מ) — עדכנו מידות לקבלת קנה מידה מדויק`,
    );
  if (!p.style) notes.push(`סגנון לדוגמה: ${STYLE_DEFAULTS[sign.style].label}`);
  if (sign.artwork?.kind === "image")
    notes.push("העיצוב מוצג מתוך הקובץ שצירפתם — התאמה לייצור תיבדק בסקיצה לאישור");
  else if (sign.artwork)
    notes.push("הקובץ שלכם ייכנס לסקיצה לאישור — כאן מסומן רק מקום העיצוב");
  if (sign.decal) notes.push(...decalNotes(p, sign));
  if (p.lighting && p.lighting !== sign.lighting && !sign.decal)
    notes.push(
      `${LIGHTING_LABELS[p.lighting]} אינה אפשרית ל${STYLE_DEFAULTS[sign.style].label} — מוצג: ${LIGHTING_LABELS[sign.lighting]}`,
    );

  if (kind === "photo") {
    const att = photoAttachment(p)!;
    const width = opts.photoSize?.width ?? att.width ?? 1600;
    const height = opts.photoSize?.height ?? att.height ?? 1000;
    const placement =
      opts.placement ?? defaultPlacement(sign, { width, height });
    const pxPerCmPhoto = (placement.w * width) / decalEnvelope(sign).widthCm;
    notes.push(
      sign.decal
        ? "קנה המידה על התמונה נקבע ידנית — גררו ושנו גודל כדי להתאים לזכוכית"
        : "קנה המידה על התמונה נקבע ידנית — גררו ושנו גודל כדי להתאים לחזית",
    );
    return {
      kind,
      journey: p.journey,
      sign,
      signX: placement.cx * width,
      signY: placement.cy * height,
      camera: { x: 0, y: 0, width, height },
      aspect: width / height,
      pxPerCm: round((pxPerCmPhoto * OUTPUT_WIDTH) / width),
      reference: { kind: "none", label: "", heightCm: 0 },
      figures: [],
      photo: { url: att.url, width, height },
      environment: p.environment ?? "outdoor",
      notes,
    };
  }

  const aspect = opts.aspect ?? DEFAULT_ASPECT;
  if (kind === "shopwindow") return shopwindowScene(p, sign, notes, aspect);
  const m = mountPoint(kind, sign);
  const camera = frameCamera(
    kind,
    m.x,
    m.y,
    sign.widthCm,
    sign.heightCm,
    aspect,
  );
  const reference: SceneSpec["reference"] =
    kind === "storefront"
      ? { kind: "door", label: "דלת 220 ס״מ", heightCm: 220 }
      : kind === "parking-indoor" || kind === "parking-outdoor"
        ? { kind: "car", label: "רכב פרטי ~150 ס״מ", heightCm: 150 }
        : { kind: "person", label: "דמות 175 ס״מ", heightCm: 175 };
  return {
    kind,
    journey: p.journey,
    sign,
    signX: m.x,
    signY: m.y,
    camera,
    aspect,
    pxPerCm: round(OUTPUT_WIDTH / camera.width),
    reference,
    figures: placeFigures(kind, m.x, m.y, sign.widthCm, sign.heightCm, camera),
    environment:
      p.environment ??
      (kind === "lobby" || kind === "parking-indoor" ? "indoor" : "outdoor"),
    notes,
  };
}

/**
 * The illustrated display window: the glazing group (panes + mullions) over a low stall riser, an entrance door on the
 * left, a 175 cm person on the right — far enough out that the height dimension never touches them.
 */
function shopwindowScene(p: ProjectSpec, sign: SignRender, notes: string[], aspect: number): SceneSpec {
  const env = decalEnvelope(sign);
  const m = mountPoint("shopwindow", sign);
  const gl = -env.widthCm / 2 - FRAME_CM;
  const gr = env.widthCm / 2 + FRAME_CM;
  const doorL = gl - SHOPWINDOW_DOOR.gap - SHOPWINDOW_DOOR.w;
  const personX = gr + 165;
  let left = doorL - 70;
  let right = personX + 70;
  const groundPad = 62;
  const top = m.y - env.heightCm / 2 - FRAME_CM - 95; // room for the width dimension above the frame
  let W = Math.max(MIN_VIEW_W.shopwindow, right - left);
  let H = W / aspect;
  if (groundPad - top > H) {
    H = groundPad - top;
    W = H * aspect;
  }
  const cx = (left + right) / 2;
  left = cx - W / 2;
  right = cx + W / 2;
  const camera: SceneCamera = { x: round(left), y: round(groundPad - H), width: round(W), height: round(H) };
  return {
    kind: "shopwindow",
    journey: p.journey,
    sign,
    signX: m.x,
    signY: m.y,
    camera,
    aspect,
    pxPerCm: round(OUTPUT_WIDTH / camera.width),
    reference: { kind: "person", label: "דמות 175 ס״מ", heightCm: 175 },
    figures: [{ kind: "person", x: Math.round(personX), flip: true }],
    environment: "outdoor",
    notes,
  };
}

/** the entrance door beside the display window (world cm, left of the glazing) */
export const SHOPWINDOW_DOOR = { w: 100, h: 225, gap: 34 } as const;

function decalNotes(p: ProjectSpec, sign: SignRender): string[] {
  const d = sign.decal!;
  const out: string[] = [];
  if (d.assumedType) out.push(`סוג מדבקה לדוגמה: ${DECAL_FILM_LABEL[d.type]} — בחרו סוג בשיחה`);
  if (d.panes > d.drawnPanes) out.push(`מוצגות ${d.drawnPanes} זגוגיות מתוך ${d.panes} — כולן באותה מידה`);
  if (d.side === "inside" && !d.assumedSide)
    out.push(
      d.type === "full-print" || d.type === "perforated"
        ? "מודבקת מצד פנים — מודפסת בהיפוך ראי, כך שנקראת נכון מהרחוב"
        : "מודבקת מצד פנים — נחתכת בהיפוך ראי, כך שנקראת נכון מהרחוב",
    );
  if ((d.type === "full-print" || d.type === "perforated") && !sign.artwork)
    out.push("הגרפיקה כאן להמחשה בלבד — העיצוב יותאם לפי הלוגו והתוכן שלכם");
  if (d.type === "perforated") out.push("מבפנים רואים החוצה דרך החורים; בלילה, כשמבפנים מואר, רואים גם מבחוץ פנימה");
  void p;
  return out;
}

const FIGURE_W = { person: 55, car: 450 } as const;
const FIGURE_H = { person: 175, car: 150 } as const;

/**
 * Put human-scale references in free space: never in front of the sign (would hide it),
 * always standing on the ground, inside the frame when possible.
 */
export function placeFigures(
  kind: Exclude<SceneKind, "photo">,
  sx: number,
  sy: number,
  w: number,
  h: number,
  cam: SceneCamera,
) {
  const figs: SceneSpec["figures"] = [];
  const left = cam.x;
  const right = cam.x + cam.width;
  const signL = sx - w / 2;
  const signR = sx + w / 2;
  const signBottom = -(sy + h / 2); // height above ground of the sign's lower edge
  const fits = (kindF: "person" | "car", x: number, partial = 0) => {
    const half = FIGURE_W[kindF] / 2;
    const inFrame = x - half >= left - partial && x + half <= right + partial;
    const clearsSign =
      signBottom > FIGURE_H[kindF] + 5 ||
      x + half < signL - 10 ||
      x - half > signR + 10;
    return inFrame && clearsSign;
  };
  const wantsCar = kind === "parking-indoor" || kind === "parking-outdoor";
  if (wantsCar) {
    // a car parked at the edge of the frame — may be partly cropped, like a real photo
    const xs = [right - 140, left + 140, right - 60, left + 60];
    const x = xs.find((c) => fits("car", c, 300));
    if (x !== undefined) figs.push({ kind: "car", x, flip: x < sx });
  }
  const deskHalf =
    kind === "lobby" ? Math.min(420, Math.max(240, w * 0.9)) / 2 : 0;
  const personXs =
    kind === "storefront"
      ? [left + cam.width * 0.12, signL - 60, right - cam.width * 0.12]
      : kind === "lobby"
        ? [sx - deskHalf - 70, sx + deskHalf + 70, left + 60]
        : [signL - 110, signR + 110, left + 60, right - 60];
  const px = personXs.find(
    (c) =>
      fits("person", c) &&
      !figs.some((f) => Math.abs(f.x - c) < FIGURE_W[f.kind] / 2 + 40),
  );
  if (px !== undefined)
    figs.push({ kind: "person", x: Math.round(px), flip: px > sx });
  return figs;
}

/** Scale the sign envelope by a factor, keeping proportions (size ± quick edit). */
export function scaleDims(
  widthCm: number,
  heightCm: number,
  factor: number,
): { widthCm: number; heightCm: number } {
  const f = Math.max(0.1, factor);
  const w = Math.round(widthCm * f);
  const h = Math.round(heightCm * f);
  return {
    widthCm: Math.min(5000, Math.max(5, w)),
    heightCm: Math.min(5000, Math.max(5, h)),
  };
}
