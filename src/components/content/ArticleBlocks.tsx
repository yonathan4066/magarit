import type { GuideBlock } from "@/data/guides.types";
import { RichText } from "./rich";

/** מציג בלוקים של מאמר. טבלאות עטופות בגלילה אופקית במובייל, עם caption נגיש. */
export function ArticleBlocks({ blocks }: { blocks: GuideBlock[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            return (
              <p key={i} className="max-w-[68ch] text-[1.0625rem] leading-[1.85] text-graphite">
                <RichText text={b.text} />
              </p>
            );
          case "h3":
            return (
              <h3 key={i} className="mt-2 max-w-[68ch] text-h3 font-bold tracking-[-0.015em]">
                {b.text}
              </h3>
            );
          case "ul":
            return (
              <ul key={i} className="max-w-[68ch] list-none space-y-3 text-[1.0625rem] leading-[1.75] text-graphite">
                {b.items.map((it) => (
                  <li key={it} className="relative ps-6 before:absolute before:start-0 before:top-[0.8em] before:h-px before:w-3.5 before:bg-amber-deep">
                    <RichText text={it} />
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={i} className="max-w-[68ch] list-none space-y-4 text-[1.0625rem] leading-[1.75] text-graphite [counter-reset:step]">
                {b.items.map((it) => (
                  <li key={it} className="relative ps-11 [counter-increment:step] before:absolute before:start-0 before:top-0 before:font-serif before:text-[1.6rem] before:font-semibold before:leading-[1.2] before:text-amber-deep before:content-[counter(step)]">
                    <RichText text={it} />
                  </li>
                ))}
              </ol>
            );
          case "table":
            return (
              <div key={i} className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0" tabIndex={0} role="region" aria-label={b.caption}>
                <table className="w-full min-w-[40rem] border-collapse text-start text-[0.94rem] leading-relaxed">
                  <caption className="sr-only">{b.caption}</caption>
                  <thead>
                    <tr className="border-b-2 border-ink">
                      {b.head.map((h) => (
                        <th key={h} scope="col" className="px-3 py-3 text-start text-[0.8125rem] font-semibold tracking-wide text-graphite first:ps-0">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri} className="border-b border-ink/12 align-top">
                        {r.map((c, ci) => (
                          <td key={ci} className={`px-3 py-4 first:ps-0 ${ci === 0 ? "font-semibold" : "text-graphite/90"}`}>
                            <RichText text={c} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "callout":
            return (
              <aside key={i} className="max-w-[68ch] border-s-2 border-amber-deep bg-chalk px-6 py-5">
                <p className="eyebrow mb-2 text-amber-deep">{b.title}</p>
                <p className="leading-[1.8] text-graphite">
                  <RichText text={b.text} />
                </p>
              </aside>
            );
        }
      })}
    </>
  );
}
