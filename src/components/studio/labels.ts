import type { Arrow, AttachmentKind, DecalSide, DecalType, Journey, LightingMode, OrderRoute, ProjectSpec, SignStyle, Stage } from "@/lib/agent/types";

export const STAGES: { id: Stage; label: string; short: string }[] = [
  { id: "discover", label: "הבנת הצורך", short: "צורך" },
  { id: "spec", label: "מפרט", short: "מפרט" },
  { id: "design", label: "קבצים ועיצוב", short: "עיצוב" },
  { id: "visualize", label: "הדמיה", short: "הדמיה" },
  { id: "summary", label: "סיכום", short: "סיכום" },
  { id: "quote-requested", label: "הצעת מחיר", short: "הצעה" },
];

export function stageIndex(s: Stage): number {
  return Math.max(0, STAGES.findIndex((x) => x.id === s));
}

export const JOURNEY_LABEL: Record<Journey, string> = {
  "store-sign": "שלט לחנות",
  banner: "שמשונית",
  parking: "שילוט לחניון",
  "window-decal": "מדבקות לחלון ראווה",
  general: "פרויקט שילוט",
};

export const STYLE_LABEL: Record<SignStyle, string> = {
  "channel-letters": "אותיות תלת־ממד מוארות",
  "halo-letters": "אותיות עם תאורה אחורית",
  "flat-letters": "אותיות תלת־ממד לא מוארות",
  lightbox: "ארגז מואר",
  panel: "לוח מודפס",
  banner: "שמשונית",
  "glass-spacers": "זכוכית עם ספייסרים",
  "neon-flex": "ניאון LED",
  "parking-sign": "שלט חניון / הכוונה",
  "window-decal": "מדבקה לחלון ראווה",
};

/** window films (the same names as the engine's decal cards) */
export const DECAL_TYPE_LABEL: Record<DecalType, string> = {
  "cut-vinyl": "חיתוך ויניל",
  "full-print": "הדפסה מלאה",
  frosted: "ויניל חלבי (אמרקי)",
  perforated: "ויניל מחורר (One Way Vision)",
};
export const DECAL_SIDE_LABEL: Record<DecalSide, string> = {
  inside: "מבפנים (מצד פנים של הזכוכית)",
  outside: "מבחוץ (מצד הרחוב)",
};
export const VINYL_COLOR_NAME: Record<string, string> = {
  "#ffffff": "לבן",
  "#111111": "שחור",
  "#c9a227": "זהב",
  "#b8bcc2": "כסף",
  "#d62828": "אדום",
  "#1d4ed8": "כחול",
};

/** "סוג המדבקה" value: the film, plus "חלבי חלק" when it carries no lettering */
export function decalLabel(p: Pick<ProjectSpec, "decal">): string | undefined {
  const d = p.decal;
  if (!d?.type) return undefined;
  return d.type === "frosted" && d.plain ? `${DECAL_TYPE_LABEL.frosted} · חלק, בלי כיתוב` : DECAL_TYPE_LABEL[d.type];
}

export const LIGHTING_LABEL: Record<LightingMode, string> = {
  none: "ללא תאורה",
  front: "תאורה חזיתית",
  halo: "תאורה אחורית (Halo)",
  internal: "תאורה פנימית",
};

export const ARROW_LABEL: Record<Arrow, string> = {
  none: "ללא חץ",
  left: "שמאלה",
  right: "ימינה",
  up: "ישר",
  down: "למטה",
  "up-left": "אלכסון שמאלה",
  "up-right": "אלכסון ימינה",
};

export const ARROW_GLYPH: Record<Arrow, string> = {
  none: "—",
  left: "←",
  right: "→",
  up: "↑",
  down: "↓",
  "up-left": "↖",
  "up-right": "↗",
};

export const ROUTE_LABEL: Record<OrderRoute, string> = {
  online: "הזמנה אונליין ומשלוח",
  hybrid: "אפיון אונליין + בדיקת צוות",
  measure: "מדידה והתקנה באתר",
};

export const KIND_LABEL: Record<AttachmentKind, string> = {
  "storefront-photo": "תמונת חזית",
  "site-photo": "תמונת אתר",
  logo: "לוגו",
  "brand-book": "ספר מותג",
  "design-file": "קובץ עיצוב",
  "voice-note": "הקלטה קולית",
  other: "קובץ",
};

/** "300 × 80 ס״מ" for plain text: the numeric part is LTR-isolated (U+2066…U+2069) so width always reads first. */
export function dims(p: Pick<ProjectSpec, "widthCm" | "heightCm">): string | undefined {
  if (!p.widthCm || !p.heightCm) return undefined;
  return dimText(p.widthCm, p.heightCm);
}

/** Width-first "W × H ס״מ" for any pair of numbers (UI text only — the lead API rejects bidi isolates). */
export function dimText(widthCm: number, heightCm: number): string {
  return `${isoLtr(`${widthCm} × ${heightCm}`)} ס״מ`;
}

/**
 * Display title of a catalog product name: without parenthetical aliases ("(Front-Lit)", "(מאש / Mesh Banner)").
 * The client-safe twin of `displayName()` in @/lib/catalog — that module carries the whole catalog JSON and must not
 * be imported into client components. Same rule; the full name stays in the spec rows.
 */
export function displayTitle(name: string): string {
  return name.replace(/\s*\([^()]*\)/g, "").replace(/\s{2,}/g, " ").trim() || name;
}

/** Heading for a project: the product's display name, else the style, else the journey. */
export function projectTitle(p: Pick<ProjectSpec, "productName" | "style" | "journey">): string {
  return p.productName ? displayTitle(p.productName) : p.style ? STYLE_LABEL[p.style] : JOURNEY_LABEL[p.journey];
}

export function isoLtr(s: string): string {
  return `\u2066${s}\u2069`;
}

export function installLabel(p: ProjectSpec): string | undefined {
  const i = p.installation;
  if (!i || i.needed === undefined) return undefined;
  if (p.journey === "window-decal") {
    if (!i.needed) return "בלי הדבקה (משלוח / איסוף)";
    const parts = ["הדבקה ע״י צוות מאגרית"];
    if (i.heightM !== undefined) parts.push(i.heightM > 2.5 ? "קומה ראשונה ומעלה" : "קומת קרקע");
    if (i.city) parts.push(i.city);
    return parts.join(" · ");
  }
  if (!i.needed) return "ללא התקנה (משלוח / איסוף)";
  const parts = ["התקנה ע״י צוות מאגרית"];
  if (i.surface) parts.push(`על ${i.surface}`);
  if (i.heightM) parts.push(`בגובה ${i.heightM} מ׳`);
  if (i.city) parts.push(i.city);
  return parts.join(" · ");
}

export function designLabel(p: ProjectSpec): string | undefined {
  const d = p.design;
  if (!d) return undefined;
  if (d.hasPrintReadyFile) return "קובץ מוכן לדפוס";
  if (d.needsDesign) return d.hasBrandBook ? "עיצוב ע״י מאגרית לפי ספר מותג" : "עיצוב ע״י מאגרית";
  if (d.websiteUrl) return `לפי האתר ${d.websiteUrl.replace(/^https?:\/\//, "")}`;
  return undefined;
}

export function finishingLabel(p: ProjectSpec): string | undefined {
  const f = p.finishing;
  if (!f) return undefined;
  const parts: string[] = [];
  if (f.grommets) parts.push("טבעות (אוזניים)");
  if (f.hem) parts.push("קיפול שוליים");
  if (f.reflective) parts.push("מחזיר אור");
  if (f.mountingHoles) parts.push("חורי תלייה");
  if (f.doubleSided) parts.push("דו־צדדי");
  return parts.length ? parts.join(" · ") : undefined;
}

/** A short plain-text summary (WhatsApp / email handoff). No prices — there are none. */
export function projectSummaryText(p: ProjectSpec): string {
  const rows: string[] = [];
  rows.push(`פרויקט ${projectRef(p.id)} — ${p.productName || (p.style ? STYLE_LABEL[p.style] : JOURNEY_LABEL[p.journey])}`);
  if (p.text) rows.push(`טקסט: ${p.text}${p.arrow && p.arrow !== "none" ? ` (חץ ${ARROW_LABEL[p.arrow]})` : ""}`);
  const d = dims(p);
  if (p.journey === "window-decal") {
    const t = decalLabel(p);
    if (t) rows.push(`סוג המדבקה: ${t}`);
    if (d) rows.push(`מידות הזגוגית: ${d}`);
    if (p.quantity) rows.push(`מספר זגוגיות: ${p.quantity}`);
    if (p.decal?.side) rows.push(`צד ההדבקה: ${DECAL_SIDE_LABEL[p.decal.side]}`);
    const c = p.colors?.foreground ? VINYL_COLOR_NAME[p.colors.foreground.toLowerCase()] : undefined;
    if (c && p.decal?.type === "cut-vinyl") rows.push(`צבע הוויניל: ${c}`);
    const inst = installLabel(p);
    if (inst) rows.push(`הדבקה: ${inst}`);
    return rows.join("\n");
  }
  if (d) rows.push(`מידות: ${d}`);
  if (p.quantity) rows.push(`כמות: ${p.quantity}`);
  if (p.material) rows.push(`חומר: ${p.material}`);
  if (p.lighting) rows.push(`תאורה: ${LIGHTING_LABEL[p.lighting]}`);
  const inst = installLabel(p);
  if (inst) rows.push(`התקנה: ${inst}`);
  return rows.join("\n");
}

/** Project colours reach inline styles: accept only plain hex (render-side guard, S4). */
export function safeColor(c: string | undefined | null): string {
  return c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : "transparent";
}

/** Spec rows that mean something for this journey (a parking sign has no lighting, colours or design source). */
export type SpecField = "style" | "dims" | "quantity" | "material" | "lighting" | "text" | "colors" | "installation" | "design" | "decalSide";
export function relevantFields(p: Pick<ProjectSpec, "journey" | "style" | "lighting" | "colors" | "design" | "decal">): Set<SpecField> {
  if (p.journey === "window-decal" || p.style === "window-decal") {
    // a window film: no lighting; the material is the film type itself; colours only for cut vinyl
    const out = new Set<SpecField>(["style", "dims", "quantity", "text", "decalSide", "installation"]);
    if (p.decal?.type === "cut-vinyl" || !p.decal?.type) out.add("colors");
    if (p.decal?.type === "full-print" || p.decal?.type === "perforated" || p.design?.hasPrintReadyFile || p.design?.needsDesign) out.add("design");
    return out;
  }
  const all: SpecField[] = ["style", "dims", "quantity", "material", "lighting", "text", "colors", "installation", "design"];
  const out = new Set(all);
  const parking = p.journey === "parking" || p.style === "parking-sign";
  const banner = p.journey === "banner" || p.style === "banner";
  if (parking) {
    if (!p.lighting) out.delete("lighting");
    if (!p.colors) out.delete("colors");
    if (!p.design?.hasPrintReadyFile && !p.design?.needsDesign) out.delete("design");
  }
  if (banner && !p.lighting) out.delete("lighting");
  return out;
}

/** "לפי הקובץ המצורף" — text and colours are defined by the customer's print file. */
export const BY_FILE = "לפי הקובץ המצורף";

/** Short human project reference (letters & digits only — no stray "-" / "_" from the nanoid). */
export function projectRef(id: string): string {
  return id.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase();
}
