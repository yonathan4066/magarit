import type { LightingMode, ProjectSpec, SignStyle } from "@/lib/agent/types";
import { normalizeColor } from "./color";
import {
  MATERIAL_LABELS,
  STYLE_DEFAULTS,
  inferStyle,
  isLetterStyle,
  resolveLighting,
} from "./scene";
import type { DesignVariant, MaterialLook } from "./types";

interface Recipe {
  label: string;
  description: string;
  style: SignStyle;
  fg: string;
  bg: string;
  accent?: string;
  material: MaterialLook;
  lighting: LightingMode;
}

/** Companion "upgrade / alternative" recipes per style — deterministic, manufacturable combos only. */
function alternatives(
  style: SignStyle,
  fg: string,
  bg: string,
): [Recipe, Recipe] {
  const brand =
    !isLetterStyle(style) && bg !== "transparent" && bg !== "glass" ? bg : fg;
  switch (style) {
    case "channel-letters":
      return [
        {
          label: "Halo נירוסטה",
          description: "אותיות מתכת עם הילת אור על הקיר — מראה יוקרתי ושקט",
          style: "halo-letters",
          fg: "#c9ccd1",
          bg: "transparent",
          material: "metal",
          lighting: "halo",
        },
        {
          label: "ארגז מואר",
          description: "ארגז אחד עם חזית מודפסת — פשוט לתחזוקה ולהחלפה",
          style: "lightbox",
          fg: brand === "#ffffff" ? "#111113" : brand,
          bg: "#ffffff",
          material: "acrylic",
          lighting: "internal",
        },
      ];
    case "halo-letters":
      return [
        {
          label: "חזית מוארת",
          description: "אותיות תלת־ממד שהחזית שלהן מאירה — נראות למרחק בלילה",
          style: "channel-letters",
          fg: "#ffffff",
          bg: "transparent",
          accent: "#1b1b1e",
          material: "acrylic",
          lighting: "front",
        },
        {
          label: "שחור מט + Halo",
          description: "אותיות שחורות מט עם הילה חמה — ניגוד דרמטי",
          style: "halo-letters",
          fg: "#1b1b1e",
          bg: "transparent",
          material: "aluminium",
          lighting: "halo",
        },
      ];
    case "flat-letters":
      return [
        {
          label: "Halo נירוסטה",
          description: "אותן אותיות, עם הילת אור אחורית בלילה",
          style: "halo-letters",
          fg: "#c9ccd1",
          bg: "transparent",
          material: "metal",
          lighting: "halo",
        },
        {
          label: "לוח אלוקובונד",
          description: "לוח מודפס אחד — חסכוני ומהיר להתקנה",
          style: "panel",
          fg: "#ffffff",
          bg: fg === "#ffffff" ? "#1b1b1e" : fg,
          material: "alucobond",
          lighting: "none",
        },
      ];
    case "lightbox":
      return [
        {
          label: "אותיות מוארות",
          description: "אותיות נפרדות במקום ארגז — הקיר נשאר חלק מהעיצוב",
          style: "channel-letters",
          fg: "#ffffff",
          bg: "transparent",
          accent: "#1b1b1e",
          material: "acrylic",
          lighting: "front",
        },
        {
          label: "ארגז כהה",
          description: "רקע כהה וטקסט מואר בלבד — פחות סנוור בלילה",
          style: "lightbox",
          fg: "#ffffff",
          bg: "#111113",
          material: "acrylic",
          lighting: "internal",
        },
      ];
    case "panel":
      return [
        {
          label: "אותיות CNC",
          description: "אותיות חתוכות על הקיר במקום לוח — מראה נקי ומדויק",
          style: "flat-letters",
          fg: brand === "#ffffff" ? "#1b1b1e" : brand,
          bg: "transparent",
          material: "pvc",
          lighting: "none",
        },
        {
          label: "לוח בהיר",
          description: "הפוך צבעים — לוח בהיר וטקסט כהה",
          style: "panel",
          fg: bg === "transparent" ? "#111113" : bg,
          bg: fg,
          material: "alucobond",
          lighting: "none",
        },
      ];
    case "banner":
      return [
        {
          label: "רקע כהה",
          description: "רקע כהה וטקסט בהיר — בולט על גדר בהירה",
          style: "banner",
          fg: "#ffffff",
          bg: "#111113",
          material: "vinyl",
          lighting: "none",
        },
        {
          label: "צבע מותג",
          description: "רקע בצבע המותג — זיהוי מרחוק",
          style: "banner",
          fg: "#ffffff",
          bg: fg !== "#111113" && fg !== "#ffffff" ? fg : "#0b4ea2",
          material: "vinyl",
          lighting: "none",
        },
      ];
    case "glass-spacers":
      return [
        {
          label: "טקסט לבן",
          description: "הדפסה לבנה על זכוכית — מתאים לקיר כהה",
          style: "glass-spacers",
          fg: "#ffffff",
          bg: "glass",
          material: "glass",
          lighting: "none",
        },
        {
          label: "אותיות נירוסטה",
          description: "אותיות מתכת ישירות על הקיר במקום זכוכית",
          style: "flat-letters",
          fg: "#c9ccd1",
          bg: "transparent",
          material: "metal",
          lighting: "none",
        },
      ];
    case "neon-flex":
      return [
        {
          label: "ניאון לבן קר",
          description: "אותו קו, בגוון לבן — נקי ומודרני",
          style: "neon-flex",
          fg: "#e3efff",
          bg: "transparent",
          material: "acrylic",
          lighting: "internal",
        },
        {
          label: "אותיות מוארות",
          description: "אותיות תלת־ממד במקום קו ניאון — עמיד יותר בחוץ",
          style: "channel-letters",
          fg: "#ffffff",
          bg: "transparent",
          accent: "#1b1b1e",
          material: "acrylic",
          lighting: "front",
        },
      ];
    case "parking-sign":
      return [
        {
          label: "ירוק / לבן",
          description: "שילוב צבעים מקובל לשלטי יציאה והכוונה",
          style: "parking-sign",
          fg: "#ffffff",
          bg: "#00843d",
          material: "aluminium",
          lighting: "none",
        },
        {
          label: "מואר",
          description: "שלט מואר פנימית — קריא גם בחניון חשוך",
          style: "parking-sign",
          fg: bg === "#ffffff" ? "#0b4ea2" : "#ffffff",
          bg: bg === "#ffffff" ? "#ffffff" : bg,
          material: "acrylic",
          lighting: "internal",
        },
      ];
  }
}

const sameRecipe = (a: Recipe, b: Recipe) =>
  a.style === b.style &&
  a.fg === b.fg &&
  a.bg === b.bg &&
  a.lighting === b.lighting;

/**
 * Three design alternatives derived deterministically from the spec:
 * [0] the spec as described, [1] the natural alternative product, [2] a colour/finish contrast.
 */
export function generateVariants(p: ProjectSpec): DesignVariant[] {
  const style = inferStyle(p);
  const d = STYLE_DEFAULTS[style];
  const fg = normalizeColor(p.colors?.foreground) ?? d.fg;
  const bg = normalizeColor(p.colors?.background) ?? d.bg;
  const base: Recipe = {
    label: "כפי שתיארתם",
    description: "המפרט הנוכחי מהשיחה",
    style,
    fg,
    bg,
    accent: normalizeColor(p.colors?.accent),
    material: d.material,
    lighting: resolveLighting(style, p.lighting),
  };
  const [a, b] = alternatives(style, fg, bg);
  const list = [base, a, b];
  // guarantee three visibly different options
  if (sameRecipe(list[1], base))
    list[1] = {
      ...a,
      fg: base.bg !== "transparent" ? base.bg : "#1b1b1e",
      bg: base.fg,
    };
  if (sameRecipe(list[2], base) || sameRecipe(list[2], list[1]))
    list[2] = { ...b, lighting: allowedFallback(b) };

  return list.map((r, i) => ({
    id: `v${i}`,
    label: r.label,
    description: r.description,
    patch: {
      style: r.style,
      colors: {
        foreground: r.fg,
        background:
          r.bg === "transparent" || r.bg === "glass" ? "#ffffff" : r.bg,
        ...(r.accent ? { accent: r.accent } : {}),
      },
      material:
        i === 0 && p.material ? p.material : MATERIAL_LABELS[r.material],
      lighting: resolveLighting(r.style, r.lighting),
      variant: i,
    },
  }));
}

function allowedFallback(r: Recipe): LightingMode {
  return r.lighting === "none" ? resolveLighting(r.style, "front") : "none";
}

/** Apply a variant to a project (pure) — used for thumbnails. */
export function applyVariant(p: ProjectSpec, v: DesignVariant): ProjectSpec {
  return { ...p, ...v.patch, colors: { ...v.patch.colors } };
}
