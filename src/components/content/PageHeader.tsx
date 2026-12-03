import type { ReactNode } from "react";
import type { Crumb } from "@/lib/seo/jsonld";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "./Breadcrumbs";
import { DimLine } from "./DimLine";
import { wrap } from "./ui";

/**
 * כותרת עריכתית אחידה לעמודי תוכן: פירורי לחם, eyebrow, H1, פסקת פתיחה וקו מידה תחתון.
 *
 * - `aside` — "אובייקט" אחד לצד הכותרת (לוחית, שרטוט, המחשה). `asideWide`: 5 עמודות מ-lg, ומתחת לפתיחה עד lg.
 * - `compact` — כותרת קצרה בלי אובייקט: ה-H1 והפתיחה זה לצד זה מ-md, כך שהחצי השמאלי אינו ריק.
 * הריווח העליון (מיקום פירורי הלחם) זהה בכל הווריאנטים, כדי שכל עמודי התוכן יתחילו באותו קו.
 */
export function PageHeader({
  crumbs,
  eyebrow,
  title,
  lead,
  aside,
  dim,
  titleClassName,
  compact = false,
  asideWide = false,
}: {
  crumbs?: Crumb[];
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
  dim?: ReactNode;
  titleClassName?: string;
  compact?: boolean;
  asideWide?: boolean;
}) {
  const h1Class = titleClassName ?? "text-h1 font-[850] tracking-[-0.03em] text-balance";
  const eyebrowEl = eyebrow ? <p className="eyebrow mb-4 text-amber-deep">{eyebrow}</p> : null;

  return (
    <header className="border-b border-ink/10 bg-paper">
      <div className={cn(wrap, "pt-8 md:pt-12", compact ? "pb-7 md:pb-9" : "pb-8 md:pb-12")}>
        {crumbs ? <Breadcrumbs items={crumbs} /> : null}
        {compact ? (
          <div className="mt-8 grid gap-6 md:mt-10 md:grid-cols-12 md:items-end md:gap-10">
            <div className="md:col-span-6 lg:col-span-6">
              {eyebrowEl}
              <h1 className={h1Class}>{title}</h1>
            </div>
            {lead ? <p className="max-w-[52ch] text-lead text-graphite/90 text-pretty md:col-span-6 lg:col-span-5 lg:col-start-8">{lead}</p> : null}
          </div>
        ) : (
          <div className={cn("mt-8 grid gap-10 md:mt-12", aside && (asideWide ? "lg:grid-cols-12 lg:items-end" : "md:grid-cols-12 md:items-end"))}>
            <div className={aside ? (asideWide ? "lg:col-span-7" : "md:col-span-7 lg:col-span-8") : "max-w-[60rem]"}>
              {eyebrowEl}
              <h1 className={h1Class}>{title}</h1>
              {lead ? <p className="mt-6 max-w-[60ch] text-lead text-graphite/90 text-pretty">{lead}</p> : null}
            </div>
            {aside ? <div className={asideWide ? "lg:col-span-5" : "md:col-span-5 lg:col-span-4"}>{aside}</div> : null}
          </div>
        )}
        {dim ? <DimLine className={compact ? "mt-8 md:mt-10" : "mt-10 md:mt-14"}>{dim}</DimLine> : null}
      </div>
    </header>
  );
}
