import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { categories, categoryHref, studioHref } from "@/lib/catalog";
import { catName } from "@/components/content/catalog-helpers";
import { DimLine } from "@/components/content/DimLine";
import { btnGhost, btnPrimary, wrap } from "@/components/content/ui";
import { guideHref, guides } from "@/data/guides";

export const metadata: Metadata = {
  title: "העמוד לא נמצא",
  description: "העמוד שחיפשתם לא קיים או שהכתובת השתנתה. מכאן אפשר להמשיך לקטלוג, למדריכים או לשיחה ב־Magarit Studio.",
  robots: { index: false, follow: true },
};

/**
 * 404 מועיל: מסביר, מציע שלושה מסלולי המשך (שיחה, קטלוג, מדריכים) ומחזיר את הגולש לתוכן.
 * ה-status האמיתי 404 מוחזר ע"י Next.js. הדף מרנדר header/footer בעצמו כי הוא מחוץ ל-(site)/layout.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader tone="day" />
      <main id="main" tabIndex={-1} className="outline-none">
        <section className="border-b border-ink/10">
          <div className={`${wrap} py-14 md:py-24`}>
            <p className="eyebrow mb-4 text-amber-deep">
              שגיאה <span className="num">404</span>
            </p>
            <h1 className="text-h1 font-[850] tracking-[-0.03em] text-balance">העמוד הזה לא נמצא</h1>
            <p className="mt-6 max-w-[56ch] text-lead text-graphite/90">
              ייתכן שהכתובת הוקלדה בטעות, או שהעמוד הועבר. אפשר לחזור לאחד המקומות שלמטה — או לספר לנו מה חיפשתם, ונכוון אתכם.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={studioHref()} className={btnPrimary}>
                ספרו לנו מה אתם צריכים
                <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
              </Link>
              <Link href="/" className={btnGhost}>
                לדף הבית
              </Link>
            </div>
            <DimLine className="mt-14">מאגרית מימד</DimLine>
          </div>
        </section>

        <section aria-labelledby="nf-cats" className="border-b border-ink/10 bg-chalk">
          <div className={`${wrap} grid gap-10 py-12 md:grid-cols-12 md:py-16`}>
            <div className="md:col-span-7">
              <h2 id="nf-cats" className="eyebrow mb-4 text-steel">
                קטגוריות שילוט
              </h2>
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link href={categoryHref(c)} className="block border-t border-ink/15 py-3 text-[0.97rem] hover:text-amber-deep">
                      {catName(c)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-4 md:col-start-9">
              <h2 className="eyebrow mb-4 text-steel">מדריכים</h2>
              <ul>
                {guides.map((g) => (
                  <li key={g.slug}>
                    <Link href={guideHref(g)} className="block border-t border-ink/15 py-3 text-[0.97rem] hover:text-amber-deep">
                      {g.title}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-[0.95rem]">
                עוד: <Link href="/faq" className="underline underline-offset-4 hover:text-amber-deep">שאלות נפוצות</Link> ·{" "}
                <Link href="/contact" className="underline underline-offset-4 hover:text-amber-deep">צור קשר</Link>
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
