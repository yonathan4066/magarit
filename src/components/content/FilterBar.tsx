import Link from "next/link";
import { routeLabels } from "@/lib/catalog";
import { filterHref, type CatalogFilters } from "./catalog-helpers";
import { cn } from "@/lib/utils";

type Group = { key: keyof CatalogFilters; label: string; options: Array<{ value: string; label: string }> };

const groups: Group[] = [
  {
    key: "env",
    label: "סביבה",
    options: [
      { value: "indoor", label: "פנים" },
      { value: "outdoor", label: "חוץ" },
    ],
  },
  {
    key: "lit",
    label: "תאורה",
    options: [
      { value: "lit", label: "מואר" },
      { value: "none", label: "לא מואר" },
      { value: "optional", label: "תאורה אופציונלית" },
    ],
  },
  {
    key: "route",
    label: "מסלול הזמנה",
    options: [
      { value: "online", label: routeLabels.online.short },
      { value: "hybrid", label: routeLabels.hybrid.short },
      { value: "measure", label: routeLabels.measure.short },
    ],
  },
];

/**
 * סינון כקישורים רגילים (ללא JS): כל בחירה היא כתובת עם פרמטר, ולכן ניתנת לשיתוף, לכפתור "אחורה"
 * ולנגישות מלאה. עמודי הסינון אינם מאונדקסים (canonical → /signage).
 */
export function FilterBar({ current, base = "/signage" }: { current: CatalogFilters; base?: string }) {
  const active = Boolean(current.env || current.lit || current.route);
  return (
    <div role="search" aria-label="סינון הקטלוג" className="space-y-4">
      <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
        {groups.map((g) => (
          <fieldset key={g.key} className="min-w-0">
            <legend className="eyebrow mb-2 text-steel">{g.label}</legend>
            <ul className="flex flex-wrap gap-2">
              {g.options.map((o) => {
                const on = current[g.key] === o.value;
                return (
                  <li key={o.value}>
                    <Link
                      href={filterHref(base, current, { [g.key]: on ? undefined : o.value })}
                      aria-current={on ? "true" : undefined}
                                      className={cn(
                        "inline-flex h-10 items-center rounded-pill border px-4 text-[0.9rem] transition-colors",
                        on ? "border-ink bg-ink text-chalk" : "border-ink/25 text-graphite hover:border-ink",
                      )}
                    >
                      {o.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ))}
        {active ? (
          <Link href={`${base}#results`} className="mt-7 text-[0.9rem] underline underline-offset-4 hover:text-amber-deep">
            נקו סינון
          </Link>
        ) : null}
      </div>
    </div>
  );
}
