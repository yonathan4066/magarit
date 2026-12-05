import { getProduct, products } from "@/lib/catalog";
import { Studio, type InitialProduct } from "@/components/studio/Studio";

type SP = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Pricing *methods* only (how a quote is built) — never prices. Keyed by catalog product id. */
const pricingMethods: Record<number, string> = Object.fromEntries(products.map((p) => [p.id, p.pricingMethod]));

export default async function StudioPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const pid = one(sp.product);
  const p = pid ? getProduct(Number(pid)) ?? getProduct(pid) : undefined;
  const initialProduct: InitialProduct | undefined = p
    ? { id: p.id, name: p.nameHe, categoryId: p.categoryId, orderRoute: p.orderRoute }
    : undefined;
  const q = one(sp.q)?.slice(0, 500);
  return (
    <main id="main" className="contents">
      <h1 className="sr-only">Magarit Studio — אפיון, הדמיה ובקשת הצעת מחיר לשלט, בשיחה אחת</h1>
      <Studio initialProduct={initialProduct} initialQuery={q} pricingMethods={pricingMethods} />
    </main>
  );
}
