import catalogData from "@/data/catalog.json";

/**
 * קטלוג המוצרים — נבנה מ-source-materials/catalog-csv ע"י scripts/build-catalog.mjs.
 * לשימוש בצד השרת (Server Components / API). אין לייבא לקומפוננטות לקוח — הקובץ כבד (~250KB).
 */

export type OrderRoute = "online" | "hybrid" | "measure";
export type Environment = "indoor" | "outdoor" | "both";
export type Lighting = "lit" | "none" | "optional";

export interface Category {
  id: number;
  slug: string;
  name: string;
  idRange: string;
  plannedCount: number;
  availableCount: number;
  routeCounts: { online: number; hybrid: number; measure: number };
  kind: string;
}

export interface Product {
  id: number;
  categoryId: number;
  nameHe: string;
  nameEn: string;
  description: string;
  materials: string;
  environmentLabel: string;
  environment: Environment;
  lightingLabel: string;
  lighting: Lighting;
  orderRouteLabel: string;
  orderRoute: OrderRoute;
  pricingMethod: string;
  chatQuestions: string;
  upsell: string;
  seoKeyword: string;
  slug: string;
  /** "catalog-csv" = מהקטלוג שסופק. "usage-guide-derived" = שוחזר רק מעובדות שבמדריך השימוש. */
  source: "catalog-csv" | "usage-guide-derived";
}

export interface ChatFlowRoute {
  route: OrderRoute;
  label: string;
  steps: string[];
  destination: string;
}

const data = catalogData as unknown as {
  missingIds: number[];
  categories: Category[];
  products: Product[];
  chatFlow: ChatFlowRoute[];
};

export const categories: Category[] = data.categories;
export const products: Product[] = data.products;
export const chatFlow: ChatFlowRoute[] = data.chatFlow;
/** מזהי מוצרים שלא סופקו בקבצי המקור (חלקים 4–6 של הקטלוג). */
export const missingProductIds: number[] = data.missingIds;

export const routeLabels: Record<OrderRoute, { short: string; long: string }> = {
  online: { short: "הזמנה אונליין + משלוח", long: "מוצר שניתן לאפיין, לאשר ולשלוח — ללא צורך במדידה בשטח" },
  hybrid: { short: "משלוח או התקנה", long: "אפשר להתקין לבד עם ערכה, או לקבל מתקין מקצועי" },
  measure: { short: "מדידה והתקנה", long: "פרויקט שמחייב מדידה בשטח, התאמה הנדסית והתקנה מקצועית" },
};

export function getCategory(idOrSlug: number | string): Category | undefined {
  return categories.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
}
export function getProduct(idOrSlug: number | string): Product | undefined {
  return products.find((p) => p.id === idOrSlug || p.slug === idOrSlug);
}
export function productsInCategory(categoryId: number): Product[] {
  return products.filter((p) => p.categoryId === categoryId);
}
/** URL קנוני לעמוד מוצר */
export function productHref(p: Pick<Product, "slug">): string {
  return `/signage/p/${p.slug}`;
}
export function categoryHref(c: Pick<Category, "slug">): string {
  return `/signage/${c.slug}`;
}
/** קישור לפתיחת הסטודיו עם מוצר טעון */
export function studioHref(p?: Pick<Product, "id">, prompt?: string): string {
  const q = new URLSearchParams();
  if (p) q.set("product", String(p.id));
  if (prompt) q.set("q", prompt);
  const s = q.toString();
  return s ? `/studio?${s}` : "/studio";
}
/** תיאור קצר (המשפט הראשון) — לכרטיסים ולמטא */
export function shortDescription(p: Product, max = 160): string {
  const first = p.description.split(/(?<=[.!?])\s/)[0] ?? p.description;
  return first.length > max ? first.slice(0, max - 1).trimEnd() + "…" : first;
}
/** פיצול התיאור ל"טיפ מקצועי" אם קיים */
export function splitProTip(p: Product): { body: string; tip: string | null } {
  const idx = p.description.indexOf("טיפ מקצועי:");
  if (idx === -1) return { body: p.description, tip: null };
  return { body: p.description.slice(0, idx).trim(), tip: p.description.slice(idx + "טיפ מקצועי:".length).trim() };
}

/**
 * Display title for headings and chips: the catalog name without parenthetical aliases or internal notes
 * ("(Front-Lit)", "(מאש / Mesh Banner)", "(התאמה מלאה לחזית ולתקציב)"). Verified unique across the catalog.
 * The full catalog name stays in metadata, JSON-LD and the spec.
 */
export function displayName(p: Pick<Product, "nameHe"> | string): string {
  const name = typeof p === "string" ? p : p.nameHe;
  return name.replace(/\s*\([^()]*\)/g, "").replace(/\s{2,}/g, " ").trim() || name;
}
