import { routeLabels, type Product } from "@/lib/catalog";
import { envLabel, lightingLabel } from "./product-text";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center gap-1.5 rounded-pill border border-ink/20 px-2.5 py-1 text-[0.75rem] leading-none text-graphite";

/** תגיות סינון: פנים/חוץ, מואר/לא מואר, מסלול הזמנה. */
export function ProductTags({ product, className, size = "sm" }: { product: Pick<Product, "environment" | "lighting" | "orderRoute">; className?: string; size?: "sm" | "md" }) {
  const lit = product.lighting === "lit";
  return (
    <ul className={cn("flex flex-wrap gap-1.5", size === "md" && "[&_li]:text-[0.8125rem]", className)} aria-label="מאפייני המוצר">
      <li className={pill}>{envLabel[product.environment]}</li>
      <li className={cn(pill, lit && "border-amber-deep/50 text-amber-deep")}>
        {/* daylight surface → amber-deep, not the LED amber (CREATIVE_DIRECTION: AA on paper) */}
        <span aria-hidden className={cn("size-1.5 rounded-full", lit ? "bg-amber-deep" : "border border-steel")} />
        {lightingLabel[product.lighting]}
      </li>
      <li className={pill}>{routeLabels[product.orderRoute].short}</li>
    </ul>
  );
}
