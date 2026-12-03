import { products, type Category, type Product } from "@/lib/catalog";

/** תווית כמות — כנה: קטגוריות בלי פריטים בקטלוג המקוון מוצגות כ"בהתאמה אישית", לא כרשימה ריקה. */
export function countLabel(c: Pick<Category, "availableCount" | "plannedCount">): { main: string; custom: boolean; partial: boolean } {
  if (c.availableCount === 0) return { main: "בהתאמה אישית", custom: true, partial: false };
  const n = c.availableCount === 1 ? "פריט אחד בקטלוג" : `${c.availableCount} פריטים בקטלוג`;
  if (c.availableCount < c.plannedCount) return { main: n, custom: false, partial: true };
  return { main: n, custom: false, partial: false };
}

export const ENV_FILTERS = ["indoor", "outdoor"] as const;
export const LIGHT_FILTERS = ["lit", "none", "optional"] as const;
export const ROUTE_FILTERS = ["online", "hybrid", "measure"] as const;

export interface CatalogFilters {
  env?: (typeof ENV_FILTERS)[number];
  lit?: (typeof LIGHT_FILTERS)[number];
  route?: (typeof ROUTE_FILTERS)[number];
}

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** whitelist בלבד — לעולם לא מחזירים ערך חופשי מה-URL. */
export function parseFilters(sp: Raw): CatalogFilters {
  const env = first(sp.env);
  const lit = first(sp.lit);
  const route = first(sp.route);
  return {
    env: (ENV_FILTERS as readonly string[]).includes(env ?? "") ? (env as CatalogFilters["env"]) : undefined,
    lit: (LIGHT_FILTERS as readonly string[]).includes(lit ?? "") ? (lit as CatalogFilters["lit"]) : undefined,
    route: (ROUTE_FILTERS as readonly string[]).includes(route ?? "") ? (route as CatalogFilters["route"]) : undefined,
  };
}

export const hasFilters = (f: CatalogFilters) => Boolean(f.env || f.lit || f.route);

export function filterProducts(f: CatalogFilters, list: Product[] = products): Product[] {
  return list.filter(
    (p) =>
      (!f.env || p.environment === f.env || p.environment === "both") &&
      (!f.lit || p.lighting === f.lit) &&
      (!f.route || p.orderRoute === f.route),
  );
}

/** בונה href עם שינוי פרמטר אחד ושמירת השאר. */
export function filterHref(base: string, current: CatalogFilters, patch: Partial<Record<keyof CatalogFilters, string | undefined>>): string {
  const next: Record<string, string | undefined> = { ...current, ...patch };
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
  const s = q.toString();
  return `${base}${s ? `?${s}` : ""}#results`;
}

/** שם קטגוריה להצגה: מסיר סימוני SEO פנימיים מהקטלוג (למשל "(SEO וכוונת חיפוש)") — לא קהל היעד של הלקוח. */
export function catName(c: Pick<Category, "name">): string {
  return c.name.replace(/\s*\((?:SEO[^)]*)\)/, "").trim();
}
