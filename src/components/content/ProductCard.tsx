import Link from "next/link";
import { productHref, shortDescription, getCategory, type Product, displayName } from "@/lib/catalog";
import { ProductArt } from "./ProductArt";
import { ProductTags } from "./ProductTags";
import { productArt } from "./sign-style";

/**
 * כרטיס מוצר — פריט אמיתי לבחירה (לכן כרטיס מוצדק כאן, לפי CREATIVE_DIRECTION). לחיצה על כל הכרטיס.
 * מתחת ל-640px: שורה קומפקטית (תמונה ממוזערת + כותרת + שורת תיאור + תגיות) — קטגוריה של 15 פריטים
 * אינה גלילה של 10,000px. מ-640px: כרטיס בגריד, בגובה אחיד (h-full; התגיות נצמדות לתחתית).
 */
export function ProductCard({ product }: { product: Product }) {
  const cat = getCategory(product.categoryId);
  return (
    <article className="group relative flex h-full w-full items-start gap-4 border-b border-ink/12 py-4 transition-colors duration-200 sm:flex-col sm:items-stretch sm:gap-0 sm:border sm:bg-chalk sm:py-0 sm:hover:border-ink/40">
      <ProductArt
        art={productArt(product, cat?.slug)}
        className="aspect-square w-24 shrink-0 rounded-xs sm:aspect-[8/5] sm:w-full sm:rounded-none"
        captionClassName="bottom-1 end-1 px-1 text-[0.625rem] sm:bottom-2 sm:end-2 sm:px-1.5 sm:text-[0.6875rem]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 self-stretch sm:gap-3 sm:p-5">
        <div>
          <h3 className="text-[1.02rem] font-bold leading-snug tracking-[-0.01em] text-balance sm:text-[1.15rem]">
            <Link href={productHref(product)} className="after:absolute after:inset-0 after:content-['']">
              {displayName(product)}
            </Link>
          </h3>
          <p lang="en" dir="ltr" className="mt-1 hidden text-end text-[0.8125rem] text-steel sm:block">
            {product.nameEn}
          </p>
        </div>
        <p className="line-clamp-1 text-[0.9rem] leading-relaxed text-graphite/85 sm:line-clamp-3 sm:text-[0.94rem]">{shortDescription(product, 140)}</p>
        <ProductTags product={product} className="mt-auto pt-1 sm:pt-2" />
      </div>
    </article>
  );
}
