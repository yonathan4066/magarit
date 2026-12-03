import Link from "next/link";
import { nationalProjects } from "@/lib/site";
import s from "./Rollout.module.css";

const steps = [
  {
    t: "סקר ומדידה",
    d: "מיפוי של כל סניף: חזית, מידות, חומרים קיימים, נקודות חשמל ואילוצי התקנה.",
  },
  {
    t: "התאמה לספר המותג",
    d: "תרגום ספר המותג לשלטים שאפשר לייצר: פרופורציות, גוונים, חומרים ותאורה, לכל סוג חזית.",
  },
  {
    t: "ייצור סדרתי",
    d: "ייצור בסדרות, בהקפדה שכל שלט יהיה זהה לקודמו: אותו גוון, אותה תאורה, אותו גימור.",
  },
  {
    t: "התקנות מתואמות",
    d: "לוח התקנות מתואם מול הסניפים, כדי שהמיתוג החדש יעלה בלי לעצור את הפעילות.",
  },
  {
    t: "פירוק ופינוי",
    d: "הסרת השילוט הקודם ופינויו, כך שבכל סניף נשארת חזית אחת, נקייה, במיתוג החדש.",
  },
];

/** pseudo-random install order, so the field switches the way a real rollout does: everywhere at once */
const order = [12, 71, 33, 90, 5, 58, 24, 82, 41, 66, 2, 49, 95, 17, 74, 29, 61, 8, 86, 38, 53, 20, 78, 45, 98, 14, 69, 36, 87, 0];

export function NationalRollout() {
  return (
    <section aria-labelledby="rollout-title" className="bg-chalk text-ink">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-8 md:py-36">
        <p className="text-sm font-medium text-amber-deep">פרויקטים בפריסה ארצית</p>
        <h2 id="rollout-title" className="mt-4 max-w-[16ch] text-h1 font-[820] tracking-[-0.035em]">
          החלפנו את כל השילוט של דואר ישראל בארץ.
        </h2>
        <p className="mt-6 max-w-[40rem] text-lead text-iron">
          וגם פרויקטים של החלפת מיתוג ושילוט בפריסה ארצית עבור בזק, פלאפון ושקם אלקטריק. כשמותג מחליף פנים, כל חזית
          בארץ צריכה להתחלף איתו, בלי לעצור את העבודה בסניפים.
        </p>

        <ul className="mt-14 grid border-t border-ink sm:grid-cols-2 lg:grid-cols-4">
          {nationalProjects.map((p) => (
            <li key={p.client} className="border-b border-ink/15 py-6 sm:pe-6 lg:border-b-0 lg:border-e lg:px-6 lg:first:ps-0 lg:last:border-e-0">
              <h3 className="text-[1.6rem] leading-tight font-[780] tracking-[-0.02em]">{p.client}</h3>
              <p className="mt-2 text-[0.95rem] leading-relaxed text-iron">{p.summary}</p>
            </li>
          ))}
        </ul>

        <div className={`${s.scope} mt-20 grid gap-14 md:mt-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-20`}>
          <div>
            <h3 className="text-h3 font-[800] tracking-[-0.02em]">מה כוללת החלפת שילוט ארצית</h3>
            <ol className="mt-10 space-y-0">
              {steps.map((st, i) => (
                <li key={st.t} className="grid grid-cols-[3rem_1fr] gap-x-4 border-t border-ink/15 py-7 md:grid-cols-[4.5rem_1fr]">
                  <span className="num font-serif text-[2rem] leading-none text-[#6b6e75] md:text-[2.6rem]" aria-hidden>
                    {i + 1}
                  </span>
                  <div>
                    <h4 className="text-[1.3rem] font-[750] tracking-[-0.01em]">
                      <span className="sr-only">שלב {i + 1}: </span>
                      {st.t}
                    </h4>
                    <p className="mt-2 max-w-[34rem] leading-relaxed text-iron">{st.d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link
              href="/projects"
              className="mt-8 inline-flex min-h-12 items-center rounded-pill bg-ink px-6 font-medium text-chalk transition-colors hover:bg-graphite"
            >
              לפרויקטים שביצענו
            </Link>
          </div>

          <figure className="max-lg:order-first lg:sticky lg:top-[calc(var(--header-h)+2.5rem)] lg:self-start">
            <div className={s.field} aria-hidden>
              {order.map((d, i) => (
                <div key={i} className={`${s.tile} ${i >= 20 ? "max-sm:hidden" : ""}`}>
                  <span className={s.bar} style={{ ["--d" as string]: d }} />
                </div>
              ))}
            </div>
            <figcaption className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-iron">
              <span className="flex items-center gap-2">
                <span aria-hidden className={s.legendOld} /> שילוט קיים
              </span>
              <span className="flex items-center gap-2">
                <span aria-hidden className={s.legendNew} /> מיתוג חדש
              </span>
              <span className="ms-auto text-[#6b6e75]">המחשה, ללא קנה מידה וללא מספר סניפים אמיתי</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
