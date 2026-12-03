import type { Arrow, AttachmentKind, Journey, LightingMode, OrderRoute, ProjectSpec, SignStyle, Stage } from "@/lib/agent/types";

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
};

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
export type SpecField = "style" | "dims" | "quantity" | "material" | "lighting" | "text" | "colors" | "installation" | "design";
export function relevantFields(p: Pick<ProjectSpec, "journey" | "style" | "lighting" | "colors" | "design">): Set<SpecField> {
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
