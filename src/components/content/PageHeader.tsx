import type { ReactNode } from "react";
import type { Crumb } from "@/lib/seo/jsonld";
import { Breadcrumbs } from "./Breadcrumbs";
import { DimLine } from "./DimLine";
import { wrap } from "./ui";

/** כותרת עריכתית אחידה לעמודי תוכן: פירורי לחם, eyebrow, H1, פסקת פתיחה וקו מידה תחתון. */
export function PageHeader({
  crumbs,
  eyebrow,
  title,
  lead,
  aside,
  dim,
  titleClassName,
}: {
  crumbs?: Crumb[];
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
  dim?: ReactNode;
  titleClassName?: string;
}) {
  return (
    <header className="border-b border-ink/10 bg-paper">
      <div className={`${wrap} pb-8 pt-8 md:pb-12 md:pt-12`}>
        {crumbs ? <Breadcrumbs items={crumbs} /> : null}
        <div className={`mt-8 grid gap-10 md:mt-12 ${aside ? "md:grid-cols-12 md:items-end" : ""}`}>
          <div className={aside ? "md:col-span-7 lg:col-span-8" : "max-w-[60rem]"}>
            {eyebrow ? <p className="eyebrow mb-4 text-amber-deep">{eyebrow}</p> : null}
            <h1 className={titleClassName ?? "text-h1 font-[850] tracking-[-0.03em] text-balance"}>{title}</h1>
            {lead ? <p className="mt-6 max-w-[60ch] text-lead text-graphite/90 text-pretty">{lead}</p> : null}
          </div>
          {aside ? <div className="md:col-span-5 lg:col-span-4">{aside}</div> : null}
        </div>
        {dim ? <DimLine className="mt-10 md:mt-14">{dim}</DimLine> : null}
      </div>
    </header>
  );
}
