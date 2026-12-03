import Link from "next/link";
import { productHref, shortDescription, getCategory, type Product } from "@/lib/catalog";
import { ProductArt } from "./ProductArt";
import { ProductTags } from "./ProductTags";
import { productSignStyle } from "./sign-style";

/** כרטיס מוצר — פריט אמיתי לבחירה (לכן כרטיס מוצדק כאן, לפי CREATIVE_DIRECTION). לחיצה על כל הכרטיס. */
export function ProductCard({ product }: { product: Product }) {
  const cat = getCategory(product.categoryId);
  return (
    <article className="group relative flex flex-col border border-ink/12 bg-chalk transition-colors duration-200 hover:border-ink/40">
      <ProductArt style={productSignStyle(product, cat?.slug ?? "")} lit={product.lighting === "lit"} className="rounded-none" />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="text-[1.15rem] font-bold leading-snug tracking-[-0.01em] text-balance">
            <Link href={productHref(product)} className="after:absolute after:inset-0 after:content-['']">
              {product.nameHe}
            </Link>
          </h3>
          <p dir="ltr" className="mt-1 text-start text-[0.8125rem] text-steel">
            {product.nameEn}
          </p>
        </div>
        <p className="line-clamp-3 text-[0.94rem] leading-relaxed text-graphite/85">{shortDescription(product, 140)}</p>
        <ProductTags product={product} className="mt-auto pt-2" />
      </div>
    </article>
  );
}
