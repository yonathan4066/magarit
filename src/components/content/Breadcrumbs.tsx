import Link from "next/link";
import type { Crumb } from "@/lib/seo/jsonld";

/** פירורי לחם גלויים — תואמים 1:1 ל-BreadcrumbList ב-JSON-LD. */
export function Breadcrumbs({ items, tone = "day" }: { items: Crumb[]; tone?: "day" | "night" }) {
  return (
    <nav aria-label="פירורי לחם" className={tone === "night" ? "text-steel" : "text-graphite/70"}>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem]">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={c.href} className="flex items-center gap-2">
              {last ? (
                <span aria-current="page" className={tone === "night" ? "text-chalk" : "text-ink"}>
                  {c.name}
                </span>
              ) : (
                <Link href={c.href} className="underline-offset-4 hover:underline">
                  {c.name}
                </Link>
              )}
              {!last && (
                <span aria-hidden className="opacity-40">
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
