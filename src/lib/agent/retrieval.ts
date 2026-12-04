/**
 * Catalog retrieval (lightweight lexical RAG over catalog.json) + journey/style → product mapping.
 */
import { categories, getProduct, products, type Product } from "@/lib/catalog";
import type { Journey, SignStyle } from "./types";
import { normalize } from "./nlu";

/** Store-sign style → real catalog product (catalog.json ids). */
export const STYLE_PRODUCT: Partial<Record<SignStyle, number>> = {
  lightbox: 2, // ארגז אור חד-צדדי עם חזית פרספקס
  "channel-letters": 16, // אותיות בנויות מוארות חזיתית (Front-Lit)
  "halo-letters": 17, // אותיות בנויות עם תאורת הילה
  "flat-letters": 24, // אותיות חיתוך CNC מאלומיניום / אלוקובונד
  panel: 33, // שלט אלוקובונד (ACM) מודפס
  "glass-spacers": 47, // שלט זכוכית עם ספייסרים
  "neon-flex": 26, // שלט ניאון LED גמיש
  banner: 64,
  "parking-sign": 108,
  "window-decal": 197, // מיתוג חלונות ראווה (ויניל חיתוך / One-Way Vision)
};

export const JOURNEY_PRODUCT: Record<Exclude<Journey, "general">, number> = {
  "store-sign": 169, // שלט ראשי לחנות רחוב
  banner: 64, // שמשונית מודפסת (עם תפירה וטבעות)
  parking: 108, // שלט חניון סטנדרטי (usage-guide-derived)
  "window-decal": 197, // שלט פרופיל עסקי לחלון ראווה — ויניל חיתוך / One-Way Vision, לפי מ״ר
};
export const PRIVATE_PARKING_PRODUCT = 194;
export const BANNER_MESH_PRODUCT = 66;
export const BANNER_BLOCKOUT_PRODUCT = 65;
export const CHAIN_PRODUCTS = [151, 168, 152];

const STOP = new Set(["של", "עם", "על", "את", "אני", "צריך", "צריכה", "רוצה", "שלט", "שלטים", "לי", "לנו", "גם", "או", "זה", "יש", "אין", "מה", "איך", "כמה", "בבקשה", "שילוט"]);

function tokens(s: string): string[] {
  return normalize(s)
    .toLowerCase()
    .replace(/[^֐-׿a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w.length >= 2 && !STOP.has(w));
}

/** strip common Hebrew prefixes for fuzzy matching (ב/ל/ה/מ/ו/ש) */
function stem(w: string): string {
  return w.length > 3 ? w.replace(/^[והבלמש]{1,2}(?=[֐-׿]{3,})/, "") : w;
}

interface Indexed {
  p: Product;
  name: Set<string>;
  keys: Set<string>;
  body: Set<string>;
}
let INDEX: Indexed[] | null = null;
function index(): Indexed[] {
  if (INDEX) return INDEX;
  INDEX = products.map((p) => {
    const cat = categories.find((c) => c.id === p.categoryId);
    return {
      p,
      name: new Set(tokens(`${p.nameHe} ${p.nameEn}`).map(stem)),
      keys: new Set(tokens(`${p.seoKeyword} ${cat?.name ?? ""}`).map(stem)),
      body: new Set(tokens(`${p.materials} ${p.description.slice(0, 400)}`).map(stem)),
    };
  });
  return INDEX;
}

export interface ScoredProduct {
  product: Product;
  score: number;
}

/** Lexical scoring: name ×3, seo keyword/category ×2, materials/description ×0.5 */
export function searchCatalog(text: string, limit = 5): ScoredProduct[] {
  const q = tokens(text).map(stem);
  if (!q.length) return [];
  const out: ScoredProduct[] = [];
  for (const it of index()) {
    let s = 0;
    for (const w of q) {
      if (it.name.has(w)) s += 3;
      if (it.keys.has(w)) s += 2;
      if (it.body.has(w)) s += 0.5;
    }
    if (s > 0) out.push({ product: it.p, score: s / Math.sqrt(q.length) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function productFor(journey: Journey, opts: { style?: SignStyle; privateParking?: boolean; materialKey?: string; doubleSided?: boolean } = {}): Product | undefined {
  if (journey === "parking") return getProduct(opts.privateParking ? PRIVATE_PARKING_PRODUCT : JOURNEY_PRODUCT.parking);
  if (journey === "banner") {
    if (opts.materialKey === "banner-mesh") return getProduct(BANNER_MESH_PRODUCT);
    if (opts.materialKey === "banner-blockout" || opts.doubleSided) return getProduct(BANNER_BLOCKOUT_PRODUCT);
    return getProduct(JOURNEY_PRODUCT.banner);
  }
  if (journey === "window-decal") return getProduct(JOURNEY_PRODUCT["window-decal"]);
  if (journey === "store-sign") {
    const id = opts.style ? STYLE_PRODUCT[opts.style] : undefined;
    return getProduct(id ?? JOURNEY_PRODUCT["store-sign"]);
  }
  return undefined;
}

/** Industry product (category 12) suggested for a business type (from NLU BUSINESS_TYPES) */
export function industryProduct(productId?: number): Product | undefined {
  return productId ? getProduct(productId) : undefined;
}

/** Compact catalog context for the LLM prompt (RAG) — only facts from the catalog row. */
export function productContext(p: Product): string {
  return [
    `#${p.id} ${p.nameHe} (${p.nameEn})${p.source === "usage-guide-derived" ? " [משוחזר ממדריך השימוש]" : ""}`,
    `חומרים: ${p.materials}`,
    `סביבה: ${p.environmentLabel} · תאורה: ${p.lightingLabel} · מסלול: ${p.orderRouteLabel}`,
    `שיטת תמחור (ללא מחירים): ${p.pricingMethod}`,
    `שאלות חובה: ${p.chatQuestions}`,
    `המלצת שדרוג: ${p.upsell}`,
  ].join("\n");
}
