import { Plus } from "lucide-react";
import type { QA } from "@/lib/seo/jsonld";
import { RichText } from "./rich";

/**
 * שאלות ותשובות כ-<details>: נגיש במקלדת וקוראי מסך, פועל ללא JS, והתשובות קיימות ב-HTML לצורך סריקה
 * (חשוב ל-AEO ול-FAQPage: תוכן ה-JSON-LD חייב להיות גלוי בעמוד).
 */
export function FaqList({ items, className }: { items: QA[]; className?: string }) {
  return (
    <div className={className}>
      {items.map((it) => (
        <details key={it.q} className="group border-t border-ink/12 last:border-b">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[1.075rem] font-semibold leading-snug marker:hidden [&::-webkit-details-marker]:hidden">
            <span className="text-balance">{it.q}</span>
            <Plus aria-hidden className="mt-1 size-5 shrink-0 text-amber-deep transition-transform duration-300 group-open:rotate-45" strokeWidth={1.5} />
          </summary>
          <p className="max-w-[68ch] pb-6 ps-0 pe-10 leading-[1.8] text-graphite/90">
            <RichText text={it.a} />
          </p>
        </details>
      ))}
    </div>
  );
}
