import { clients, nationalProjects } from "@/lib/site";
import s from "./Daybreak.module.css";

const national = new Set<string>(nationalProjects.map((p) => p.client));

/** Night → day transition, the 30+ statement and the client roster (names as type, not logos — D-007). */
export function Daybreak() {
  return (
    <section aria-labelledby="trust-title" className="bg-paper text-ink">
      <div aria-hidden className={s.dawnBand} />
      <div className={s.track}>
        <div className={s.stage}>
          <div className="px-5">
            <h2 id="trust-title">
              <span className={`${s.number} num`}>30+</span>
              <span className={s.caption}>
                שלושה עשורים של ייצור, התקנה ואחריות.
              </span>
            </h2>
            <p className={`${s.sub} mx-auto mt-4 max-w-[34rem] text-[1.0625rem] leading-relaxed`}>
              מהשלט הבודד לחנות ועד החלפת שילוט בפריסה ארצית, בהובלת גדי הלפרין.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1440px] gap-10 px-5 pt-16 pb-24 md:px-8 md:pt-24 md:pb-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)] lg:gap-16">
        <div>
          <h3 className="text-h3 font-[800] tracking-[-0.02em]">בין לקוחותינו</h3>
          <p className="mt-4 max-w-[26rem] leading-relaxed text-iron">
            חברות וגופים ציבוריים שעובדים איתנו. עם ארבעה מהם ביצענו החלפת מיתוג ושילוט בפריסה ארצית.
          </p>
        </div>
        <ul className={`${s.block} grid grid-cols-2 lg:grid-cols-4`}>
          {clients.map((c) => (
            <li key={c} className={`${s.cell} flex min-h-28 flex-col justify-between gap-5 py-5 ps-1 pe-3 max-sm:even:ps-4 sm:px-5 md:min-h-36`}>
              <span className="text-[1.4rem] leading-tight font-[750] tracking-[-0.02em] sm:text-[1.75rem] lg:text-[1.85rem]">{c}</span>
              {national.has(c) ? (
                <span className="flex items-center gap-2 text-[0.8rem] text-amber-deep sm:text-sm">
                  <span aria-hidden className="size-1.5 rounded-full bg-amber-deep" />
                  החלפת מיתוג ארצית
                </span>
              ) : (
                <span aria-hidden className="h-5" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
