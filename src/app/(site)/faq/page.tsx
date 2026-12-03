import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, faqJsonLd, graph, webPageJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/content/PageHeader";
import { FaqList } from "@/components/content/FaqList";
import { CtaPanel } from "@/components/content/CtaPanel";
import { plainText } from "@/components/content/rich";
import { wrap } from "@/components/content/ui";
import { faqAll, faqGroups } from "@/data/faq";

const PATH = "/faq";
const DESC =
  "שאלות ותשובות על התהליך ב־Magarit Studio, הדמיות והבינה המלאכותית, קבצים ופרטיות, מסלולי הזמנה, התקנה, אחריות והיתר — ומה מאגרית מימד לא עושה.";

export const metadata: Metadata = pageMetadata({ title: "שאלות נפוצות — הזמנת שילוט, הדמיות, קבצים והתקנה", description: DESC, path: PATH });

export default function FaqPage() {
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "שאלות נפוצות", href: PATH },
  ];
  return (
    <>
      <JsonLd
        data={graph(
          websiteJsonLd(),
          breadcrumbJsonLd(crumbs, PATH),
          webPageJsonLd({ path: PATH, name: "שאלות נפוצות — מאגרית מימד", description: DESC, type: "FAQPage" }),
          faqJsonLd(faqAll.map((q) => ({ q: q.q, a: plainText(q.a) })), PATH),
        )}
      />
      <PageHeader
        crumbs={crumbs}
        eyebrow="שאלות נפוצות"
        title="הדברים ששואלים אותנו"
        lead="על התהליך, על ההדמיות, על הקבצים ועל מה שקורה אחרי שמסיימים שיחה. תנאים כמו אחריות וזמן אספקה מוצגים כפי שהם מופיעים בהצעת מחיר לדוגמה שלנו — כל הצעה קובעת את התנאים שלה."
        dim={<>{faqAll.length} שאלות</>}
      />
      <div className={`${wrap} grid gap-12 py-12 md:grid-cols-12 md:gap-10 md:py-20`}>
        <nav aria-label="קבוצות שאלות" className="md:col-span-3">
          <ol className="border-t-2 border-ink text-[0.94rem] md:sticky md:top-[calc(var(--header-h)+1.5rem)]">
            {faqGroups.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`} className="block border-b border-ink/12 py-3 hover:text-amber-deep">
                  {g.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="space-y-16 md:col-span-9 lg:col-span-8">
          {faqGroups.map((g) => (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-h`} className="scroll-mt-24">
              <h2 id={`${g.id}-h`} className="mb-4 text-h2 font-[850] tracking-[-0.03em] [font-size:clamp(1.6rem,1.2rem+1.6vw,2.6rem)]">
                {g.title}
              </h2>
              <FaqList items={g.items} />
            </section>
          ))}
        </div>
      </div>
      <CtaPanel
        title="לא מצאתם תשובה?"
        text="שאלו אותנו ישירות — בצ׳אט, בטופס או בטלפון."
        primary={{ href: "/contact", label: "צרו קשר" }}
        secondary={{ href: "/studio", label: "פתחו שיחה בסטודיו" }}
      />
    </>
  );
}
