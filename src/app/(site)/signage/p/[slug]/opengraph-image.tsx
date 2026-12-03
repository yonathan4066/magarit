import { getCategory, getProduct, routeLabels } from "@/lib/catalog";
import { catName } from "@/components/content/catalog-helpers";
import { envLabel, lightingLabel } from "@/components/content/product-text";
import { brandImage, OG_SIZE } from "@/lib/seo/og";

export const alt = "פריט בקטלוג מאגרית מימד";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProduct(slug);
  if (!p) return brandImage({ title: "מאגרית מימד" });
  const c = getCategory(p.categoryId);
  const name = p.nameHe.replace(/\s*\([^)]*\)/g, "").trim();
  return brandImage({
    eyebrow: c ? catName(c).split(",")[0] : undefined,
    title: name,
    subtitle: `${envLabel[p.environment]} · ${lightingLabel[p.lighting]} · ${routeLabels[p.orderRoute].short}`,
  });
}
