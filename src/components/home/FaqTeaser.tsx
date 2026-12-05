import Link from "next/link";
import { business, notServices } from "@/lib/site";

const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: "חייבים להשתמש בצ׳אט כדי להזמין?",
    a: (
      <>
        לא. אפשר לגלוש בפתרונות השילוט, להשאיר פרטים בטופס יצירת הקשר או להתקשר ל־
        <a href={`tel:${business.phone.e164}`} className="num underline underline-offset-4">
          {business.phone.display}
        </a>
        . הצ׳אט הוא דרך מהירה לאפיין, לא תנאי.
      </>
    ),
  },
  {
    q: "ההדמיה היא העיצוב הסופי?",
    a: "לא. ההדמיה היא המחשה רעיונית. לפני ייצור נשלחים אליכם סקיצה גרפית והדמיה לאישור, אחרי בדיקה מקצועית של מידות, טקסט, צבעים וקבצים.",
  },
  {
    q: "למה אין מחירון באתר?",
    a: "כי מחיר של שלט תלוי במידות, בחומרים, בתאורה, בכמות ובאופן ההתקנה. צוות מאגרית בודק כל מפרט ומחזיר הצעת מחיר מסודרת.",
  },
  {
    q: "יש סוגי שילוט שאתם לא עושים?",
    a: `כן: ${notServices.join(" ו")}. בכל אלה נשמח להפנות אתכם הלאה.`,
  },
];

export function FaqTeaser() {
  return (
    <section aria-labelledby="faq-title" className="bg-paper text-ink">
      <div className="mx-auto grid max-w-[1440px] gap-12 border-t border-ink/15 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-24">
        <div>
          <h2 id="faq-title" className="text-h2 font-[820] tracking-[-0.03em]">
            שאלות שכדאי לשאול לפני שמזמינים שלט.
          </h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/faq" className="inline-flex min-h-12 items-center rounded-pill bg-ink px-6 font-medium text-chalk transition-colors hover:bg-graphite">
              לכל השאלות הנפוצות
            </Link>
            <Link href="/guides" className="inline-flex min-h-12 items-center rounded-pill border border-ink/20 px-6 font-medium transition-colors hover:border-ink/50">
              מדריכים מקצועיים
            </Link>
          </div>
        </div>
        <div className="border-t border-ink">
          {faqs.map((f) => (
            <details key={f.q} className="group border-b border-ink/15">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-5 text-[1.2rem] font-[650] tracking-[-0.01em] md:text-[1.35rem] [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden className="relative size-4 shrink-0">
                  <span className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-current" />
                  <span className="absolute inset-y-0 start-1/2 w-[1.5px] -translate-x-1/2 bg-current transition-transform duration-300 group-open:scale-y-0 rtl:translate-x-1/2" />
                </span>
              </summary>
              <p className="max-w-[40rem] pb-6 leading-relaxed text-iron">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
