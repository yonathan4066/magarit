import type { ReactNode } from "react";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Calm, readable editorial layout shared by the legal / transparency pages. */
export function LegalPage({
  eyebrow,
  title,
  lead,
  updated,
  draft = false,
  sections,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  updated: string;
  draft?: boolean;
  sections: LegalSection[];
}) {
  return (
    <div className="bg-paper text-ink">
      <article className="mx-auto max-w-[70ch] px-5 pb-24 pt-[calc(var(--header-h)+3rem)] sm:px-8">
        <p className="eyebrow text-amber-deep">{eyebrow}</p>
        <h1 className="mt-3 text-[length:var(--text-h2)] font-extrabold leading-[1.05] tracking-[-0.03em]">{title}</h1>
        <p className="mt-5 text-lead text-iron">{lead}</p>

        {draft && (
          <div role="note" className="mt-8 rounded-md border border-warn bg-chalk p-4 text-[0.95rem] leading-relaxed">
            <strong className="font-bold">טיוטה — לבדיקת עורך דין לפני השקה.</strong> מסמך זה נכתב כבסיס לעבודה ואינו ייעוץ
            משפטי. הוא לא אושר על ידי עורך דין ולא יוצג כמסמך סופי לפני בדיקה כזו.
          </div>
        )}

        <p className="mt-6 text-sm text-steel">
          עדכון אחרון: <span className="num">{updated}</span>
        </p>

        <nav aria-label="תוכן העניינים" className="mt-8 border-y border-line py-5">
          <h2 className="eyebrow text-steel">תוכן העניינים</h2>
          <ol className="mt-3 list-decimal space-y-1.5 ps-5 text-[0.98rem]">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="underline decoration-line underline-offset-4 hover:decoration-ink">
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-12">
          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24">
              <h2 id={`${s.id}-h`} className="text-[length:var(--text-h3)] font-bold leading-tight tracking-[-0.02em]">
                {s.title}
              </h2>
              <div className="mt-4 space-y-4 text-[1.0625rem] leading-[1.75] [&_a]:underline [&_a]:underline-offset-4 [&_li]:leading-[1.7] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:ps-5">
                {s.body}
              </div>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    // keyboard-scrollable on narrow screens (axe scrollable-region-focusable)
    <div className="overflow-x-auto focus-visible:outline-2" tabIndex={0} role="region" aria-label={`טבלה: ${head.join(", ")}`}>
      <table className="w-full min-w-[34rem] border-collapse text-start text-[0.95rem]">
        <thead>
          <tr className="border-b border-ink text-start">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pe-4 text-start font-bold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line align-top">
              {r.map((c, j) => (
                <td key={j} className="py-2.5 pe-4 leading-relaxed">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
