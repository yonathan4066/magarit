/**
 * Pricing engine (D-009, NG §18, REQUIREMENTS E4/E5).
 *
 * RULE: no price is ever invented. The default provider returns `requires-review` with the catalog's pricing method and
 * the inputs still missing. `TablePricing` produces Good/Better/Best *non-binding estimates* ONLY from real entries that
 * Magarit staff configured in `src/data/price-table.json` (shipped empty). The chat engine and LLM never compute prices.
 */
import type { Product } from "@/lib/catalog";
import type { ProjectSpec } from "@/lib/agent/types";
import priceTableJson from "@/data/price-table.json";

/* ───────── price-table schema ───────── */

export type PriceUnit = "unit" | "sqm" | "linear-m" | "letter-cm" | "project";

export interface PriceTier {
  /** "good" | "better" | "best" */
  id: "good" | "better" | "best";
  label: string; // e.g. "חסכוני" / "מומלץ" / "פרימיום"
  /** material/spec that defines this tier, shown to the customer */
  spec: string;
  /** base price (ILS, before VAT unless vatIncluded) per `unit` */
  basePrice: number;
}

export interface PriceEntry {
  productId: number;
  unit: PriceUnit;
  /** minimum charge per order line */
  minCharge?: number;
  tiers: PriceTier[];
  /** optional add-ons, e.g. installation */
  addOns?: { id: "installation" | "design" | "reflective" | "grommets" | "shipping" | string; label: string; price: number; per: "order" | "unit" | "sqm" }[];
  /** quantity breaks: from qty → multiplier (e.g. 10 → 0.9) */
  volumeBreaks?: { minQty: number; multiplier: number }[];
  notes?: string;
}

export interface PriceTable {
  version: number;
  currency: "ILS";
  vatIncluded: boolean;
  updatedAt: string | null;
  approvedBy: string | null;
  conditions: string[];
  entries: Record<string, PriceEntry>;
}

/* ───────── results ───────── */

export interface ReviewResult {
  status: "requires-review";
  pricingMethod: string;
  missingInputs: string[];
  explanation: string;
  isBinding: false;
}

export interface EstimateTier {
  id: PriceTier["id"];
  label: string;
  spec: string;
  /** total estimate, ILS, rounded */
  total: number;
}

export interface EstimateResult {
  status: "estimate";
  pricingMethod: string;
  tiers: EstimateTier[];
  currency: "ILS";
  vatIncluded: boolean;
  conditions: string[];
  isBinding: false;
  explanation: string;
}

export type PricingResult = ReviewResult | EstimateResult;

export interface PricingProvider {
  readonly name: string;
  quote(project: ProjectSpec, product?: Product): PricingResult;
}

/* ───────── helpers ───────── */

/** Inputs every quote needs, by catalog pricing method keywords. Hebrew labels. */
export function pricingInputsMissing(project: ProjectSpec, product?: Product): string[] {
  const m = product?.pricingMethod ?? "";
  const missing: string[] = [];
  if (!product && !project.style) missing.push("סוג השלט");
  const needsSize = !m || /מ״ר|מידה|מטר|יחידה|גובה אות|סוג שלט/.test(m);
  if (needsSize && !(project.widthCm && project.heightCm)) missing.push("מידות");
  if (!project.quantity && project.journey !== "store-sign") missing.push("כמות");
  if (/אותיות|גובה אות/.test(m) && !project.text) missing.push("הכיתוב / הלוגו (מספר וגובה האותיות)");
  if (/התקנה/.test(m) || product?.orderRoute === "measure" || product?.orderRoute === "hybrid") {
    if (project.installation?.needed === undefined) missing.push("התקנה או משלוח");
    else if (project.installation.needed && !project.installation.city) missing.push("עיר ההתקנה");
  }
  if (product?.orderRoute === "measure") missing.push("מדידה בשטח ע״י צוות מאגרית");
  if (/פרויקט|מכרז/.test(m) && project.branches === undefined) missing.push("מספר סניפים ופריסה");
  return missing;
}

function areaSqm(p: ProjectSpec): number {
  return p.widthCm && p.heightCm ? (p.widthCm * p.heightCm) / 10_000 : 0;
}

/* ───────── providers ───────── */

export class ReviewRequiredPricing implements PricingProvider {
  readonly name = "review-required";
  quote(project: ProjectSpec, product?: Product): ReviewResult {
    const pricingMethod = product?.pricingMethod ?? "לפי סוג השלט, מידה, חומר והתקנה";
    const missingInputs = pricingInputsMissing(project, product);
    const explanation =
      `המחיר נקבע ${pricingMethod.startsWith("לפי") ? pricingMethod : `לפי ${pricingMethod}`}. ` +
      (missingInputs.length
        ? `כדי לתמחר צריך עוד: ${missingInputs.join(", ")}. הצעת המחיר תוכן ע״י צוות מאגרית לאחר השלמת המפרט ובדיקתו — לא מוצג כאן מחיר אוטומטי.`
        : "המפרט מוכן לבדיקה. הצעת המחיר תוכן ע״י צוות מאגרית לאחר בדיקת המפרט — לא מוצג כאן מחיר אוטומטי.");
    return { status: "requires-review", pricingMethod, missingInputs, explanation, isBinding: false };
  }
}

export class TablePricing implements PricingProvider {
  readonly name = "price-table";
  constructor(
    private readonly table: PriceTable,
    private readonly fallback: PricingProvider = new ReviewRequiredPricing(),
  ) {}

  quote(project: ProjectSpec, product?: Product): PricingResult {
    const entry = product ? this.table.entries[String(product.id)] : undefined;
    if (!product || !entry || !isUsableEntry(entry)) return this.fallback.quote(project, product);
    const missing = pricingInputsMissing(project, product).filter((m) => m !== "מדידה בשטח ע״י צוות מאגרית");
    // estimates are computed only for complete specs of non-measure products
    if (missing.length || product.orderRoute === "measure") return this.fallback.quote(project, product);

    const qty = project.quantity ?? 1;
    const area = areaSqm(project);
    const units = entry.unit === "sqm" ? area * qty : entry.unit === "linear-m" ? ((project.widthCm ?? 0) / 100) * qty : qty;
    if (!(units > 0)) return this.fallback.quote(project, product);
    const mult = [...(entry.volumeBreaks ?? [])].sort((a, b) => b.minQty - a.minQty).find((b) => qty >= b.minQty)?.multiplier ?? 1;
    const addOns = (entry.addOns ?? []).filter((a) => (a.id === "installation" ? project.installation?.needed : a.id === "design" ? project.design?.needsDesign : a.id === "reflective" ? project.finishing?.reflective : a.id === "grommets" ? project.finishing?.grommets : false));
    const addOnTotal = addOns.reduce((s, a) => s + a.price * (a.per === "order" ? 1 : a.per === "unit" ? qty : area * qty), 0);
    const tiers: EstimateTier[] = entry.tiers.map((t) => ({
      id: t.id,
      label: t.label,
      spec: t.spec,
      total: Math.round(Math.max(entry.minCharge ?? 0, t.basePrice * units * mult) + addOnTotal),
    }));
    return {
      status: "estimate",
      pricingMethod: product.pricingMethod,
      tiers,
      currency: "ILS",
      vatIncluded: this.table.vatIncluded,
      conditions: [...this.table.conditions, ...(entry.notes ? [entry.notes] : [])],
      isBinding: false,
      explanation: "הערכה ראשונית בלבד לפי מחירון בסיס מאושר — אינה הצעה מחייבת. הצעה סופית נשלחת לאחר בדיקת צוות מאגרית.",
    };
  }
}

function isUsableEntry(e: PriceEntry): boolean {
  return Array.isArray(e.tiers) && e.tiers.length > 0 && e.tiers.every((t) => typeof t.basePrice === "number" && t.basePrice > 0);
}

export const priceTable = priceTableJson as unknown as PriceTable;

/** Default provider: TablePricing over the shipped table (which is empty → always review). */
export function getPricingProvider(table: PriceTable = priceTable): PricingProvider {
  const hasEntries = Object.values(table.entries ?? {}).some(isUsableEntry);
  return hasEntries ? new TablePricing(table) : new ReviewRequiredPricing();
}
