import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, collectionPageJsonLd, graph, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/content/PageHeader";
import { CtaPanel } from "@/components/content/CtaPanel";
import { plainText } from "@/components/content/rich";
import { wrap } from "@/components/content/ui";
import { DimensionedLetter } from "@/components/content/pages/DimensionedLetter";
import { guideHref, guides } from "@/data/guides";

const PATH = "/guides";
const DESC = "שבעה מדריכים מקצועיים של מאגרית מימד: איזה שלט מתאים לחנות, סוגי אותיות תלת־ממד, חומרים לשלט חוץ, שמשונית מול שלט קשיח, גורמי מחיר, קבצים להדפסה ובחירת שילוט לעסק.";

export const metadata: Metadata = pageMetadata({
  title: "מדריכי שילוט — בחירה, חומרים, קבצים ומחיר",
  description: DESC,
  path: PATH,
});

export default function GuidesIndex() {
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "מדריכים", href: PATH },
  ];
  return (
    <>
      <JsonLd
        data={graph(
          websiteJsonLd(),
          breadcrumbJsonLd(crumbs, PATH),
          collectionPageJsonLd({ path: PATH, name: "מדריכי שילוט — מאגרית מימד", description: DESC, items: guides.map((g) => ({ name: g.title, href: guideHref(g) })) }),
        )}
      />
      <PageHeader
        crumbs={crumbs}
        eyebrow="מדריכים"
        title="לבחור שלט בלי לנחש"
        lead="תשובות ישירות לשאלות שלקוחות שואלים אותנו — מה מתאים לחנות, איזה חומר מחזיק בחוץ, מה משפיע על המחיר ואיזה קובץ לשלוח. בלי מסננות שיווק, ובלי מספרים שלא נבדקו."
        aside={<DimensionedLetter />}
        asideWide
        dim={<>{guides.length} מדריכים</>}
      />
      <section aria-labelledby="list-h">
        <div className={`${wrap} py-12 md:py-20`}>
          <h2 id="list-h" className="sr-only">
            רשימת המדריכים
          </h2>
          <ol className="border-t-2 border-ink">
            {guides.map((g, i) => (
              <li key={g.slug} className="group relative border-b border-ink/15">
                <div className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-5 gap-y-3 py-8 transition-colors group-hover:bg-chalk md:grid-cols-[5rem_minmax(0,1.1fr)_minmax(0,1.4fr)] md:gap-x-10 md:ps-3">
                  <span aria-hidden className="num font-serif text-[2rem] font-medium leading-none text-steel md:text-[2.6rem]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-h3 font-bold leading-[1.15] tracking-[-0.02em] text-balance">
                    <Link href={guideHref(g)} className="after:absolute after:inset-0 after:content-['']">
                      {g.title}
                    </Link>
                  </h3>
                  <div className="col-start-2 md:col-start-auto">
                    <p className="line-clamp-3 max-w-[56ch] text-[0.97rem] leading-relaxed text-graphite/85">{plainText(g.answer)}</p>
                    <p className="mt-3 flex items-center gap-3 text-[0.85rem] text-steel">
                      <span>
                        <span className="num">{g.readingMinutes}</span> דקות קריאה
                      </span>
                      <span aria-hidden>·</span>
                      <span className="inline-flex items-center gap-1.5 text-amber-deep group-hover:underline">
                        לקריאה
                        <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1" strokeWidth={1.75} />
                      </span>
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <CtaPanel
        title="עדיין לא בטוחים?"
        text="תארו את העסק והמקום, והעוזר ישאל את מה שנחוץ. כל מפרט נבדק על ידי צוות מאגרית מימד לפני ייצור."
        primary={{ href: "/studio", label: "התחילו ב־Magarit Studio" }}
        secondary={{ href: "/faq", label: "שאלות נפוצות" }}
      />
    </>
  );
}
