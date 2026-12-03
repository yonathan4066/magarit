import Link from "next/link";

type Mode = "digital" | "team" | "soon";
const steps: { t: string; d: string; m: Mode }[] = [
  { t: "רעיון", d: "משפט, תמונה של החזית, לוגו או סקיצה. כל נקודת פתיחה טובה.", m: "digital" },
  { t: "אפיון", d: "יועץ השילוט (AI) שואל רק את מה שחסר: מידות, חומר, תאורה, כמות ומיקום.", m: "digital" },
  { t: "הדמיה", d: "רואים את השלט, גם על תמונת החזית שלכם, ביום ובלילה. המחשה, לא קובץ ייצור.", m: "digital" },
  { t: "הצעת מחיר", d: "צוות מאגרית בודק את המפרט ומחזיר הצעה מסודרת. בלי מחירון ובלי ניחושים.", m: "team" },
  { t: "אישור עיצוב", d: "סקיצה גרפית והדמיה לאישורכם לפני ייצור, עם אישור וחתימה דיגיטליים.", m: "digital" },
  { t: "תשלום", d: "תשלום מקוון יתווסף בהמשך. בינתיים, לפי תנאי ההצעה.", m: "soon" },
  { t: "ייצור", d: "לפי המפרט המאושר, עם בדיקת מידות, קבצים וחומרים לפני שמתחילים.", m: "team" },
  { t: "התקנה", d: "צוות ההתקנה שלנו, כולל עבודה בגובה. מוצרים מסוימים נשלחים להתקנה עצמית.", m: "team" },
];

const legend: Record<Mode, string> = {
  digital: "דיגיטלי, כבר היום",
  team: "צוות מאגרית",
  soon: "בקרוב",
};

function Dot({ m }: { m: Mode }) {
  if (m === "digital") return <span aria-hidden className="inline-block size-2.5 rounded-full bg-amber-deep" />;
  if (m === "team") return <span aria-hidden className="inline-block size-2.5 rounded-full border-[1.5px] border-ink" />;
  return <span aria-hidden className="inline-block size-2.5 rounded-full border-[1.5px] border-dashed border-steel" />;
}

/** Idea → installation, laid out on a measuring rule. Marks which steps are digital today. */
export function Process() {
  return (
    <section aria-labelledby="process-title" className="bg-chalk text-ink">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-8 md:py-36">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
          <div>
            <p className="text-sm font-medium text-amber-deep">איך זה עובד</p>
            <h2 id="process-title" className="mt-4 max-w-[16ch] text-h1 font-[820] tracking-[-0.035em]">
              מרעיון ועד שלט על הקיר.
            </h2>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-iron lg:justify-end" aria-label="מקרא">
            {(Object.keys(legend) as Mode[]).map((m) => (
              <li key={m} className="flex items-center gap-2">
                <Dot m={m} />
                {legend[m]}
              </li>
            ))}
          </ul>
        </div>

        <ol className="relative mt-14 grid gap-0 md:mt-20 md:grid-cols-4 xl:grid-cols-8">
          {steps.map((st, i) => (
            <li key={st.t} className="relative border-s border-ink/15 ps-6 pb-10 md:border-s-0 md:border-t md:border-ink md:ps-0 md:pe-6 md:pt-6">
              {/* rule ticks */}
              <span aria-hidden className="absolute -start-px top-0 h-3 w-px bg-ink max-md:hidden" />
              <span aria-hidden className="absolute start-1/2 top-0 h-1.5 w-px bg-ink/40 max-md:hidden" />
              <span aria-hidden className="absolute -start-[5px] top-1 md:hidden">
                <Dot m={st.m} />
              </span>
              <p className="flex items-center gap-3 text-sm text-steel">
                <span className="num">{String(i + 1).padStart(2, "0")}</span>
                <span className="max-md:hidden">
                  <Dot m={st.m} />
                </span>
                <span className={st.m === "soon" ? "text-steel" : st.m === "digital" ? "text-amber-deep" : "text-iron"}>{legend[st.m]}</span>
              </p>
              <h3 className={`mt-3 text-[1.35rem] font-[780] tracking-[-0.02em] ${st.m === "soon" ? "text-steel" : ""}`}>{st.t}</h3>
              <p className="mt-2 text-[0.95rem] leading-relaxed text-iron">{st.d}</p>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/studio" className="inline-flex min-h-12 items-center rounded-pill bg-ink px-6 font-medium text-chalk transition-colors hover:bg-graphite">
            התחילו בשלב הראשון
          </Link>
          <Link href="/visualizer" className="inline-flex min-h-12 items-center rounded-pill border border-ink/20 px-6 font-medium transition-colors hover:border-ink/50">
            נסו את ההדמיה
          </Link>
        </div>
      </div>
    </section>
  );
}
