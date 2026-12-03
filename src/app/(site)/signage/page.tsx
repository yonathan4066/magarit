import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { categories, categoryHref, products, routeLabels, chatFlow } from "@/lib/catalog";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, collectionPageJsonLd, graph, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/content/PageHeader";
import { ProductArt } from "@/components/content/ProductArt";
import { ProductCard } from "@/components/content/ProductCard";
import { FilterBar } from "@/components/content/FilterBar";
import { CtaPanel } from "@/components/content/CtaPanel";
import { categoryContent } from "@/components/content/category-content";
import { categorySignStyle } from "@/components/content/sign-style";
import { countLabel, filterProducts, hasFilters, parseFilters, catName } from "@/components/content/catalog-helpers";
import { wrap } from "@/components/content/ui";

type SP = Promise<Record<string, string | string[] | undefined>>;

const PATH = "/signage";
const DESC =
  "קטלוג פתרונות השילוט של מאגרית מימד: ארגזי אור, אותיות תלת־ממד, שילוט חוץ ופנים, שמשוניות, שילוט הכוונה והסבת מיתוג לרשתות. סננו לפי פנים/חוץ, מואר ומסלול הזמנה.";

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const f = parseFilters(await searchParams);
  return pageMetadata({
    title: "פתרונות שילוט — קטלוג ארגזי אור, אותיות תלת־ממד ושילוט לעסקים",
    description: DESC,
    path: PATH,
    // עמודי סינון הם תצוגה של אותו תוכן: מצביעים לקנוני ולא מאונדקסים
    noindex: hasFilters(f),
  });
}

export default async function SignageHub({ searchParams }: { searchParams: SP }) {
  const filters = parseFilters(await searchParams);
  const filtered = hasFilters(filters);
  const results = filtered ? filterProducts(filters) : [];
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "פתרונות שילוט", href: PATH },
  ];

  return (
    <>
      <JsonLd
        data={graph(
          websiteJsonLd(),
          breadcrumbJsonLd(crumbs, PATH),
          collectionPageJsonLd({
            path: PATH,
            name: "פתרונות שילוט — מאגרית מימד",
            description: DESC,
            items: categories.map((c) => ({ name: catName(c), href: categoryHref(c) })),
          }),
        )}
      />
      <PageHeader
        crumbs={crumbs}
        eyebrow="קטלוג"
        title="פתרונות שילוט"
        lead={
          <>
            שתים־עשרה קטגוריות — מארגז אור לחזית ועד הסבת מיתוג לרשת ארצית. כל פריט כולל מפרט, חומרים, שיטת תמחור ונתיב הזמנה, ואפשר להעביר אותו ישירות לשיחה ב־Magarit Studio.
          </>
        }
        aside={
          <dl className="grid grid-cols-3 gap-4 border-t border-ink pt-5 text-start">
            <div>
              <dt className="text-[0.8125rem] text-steel">קטגוריות</dt>
              <dd className="num font-serif text-[2.4rem] font-semibold leading-none">{categories.length}</dd>
            </div>
            <div>
              <dt className="text-[0.8125rem] text-steel">פריטים בקטלוג</dt>
              <dd className="num font-serif text-[2.4rem] font-semibold leading-none">{products.length}</dd>
            </div>
            <div>
              <dt className="text-[0.8125rem] text-steel">מסלולי הזמנה</dt>
              <dd className="num font-serif text-[2.4rem] font-semibold leading-none">{chatFlow.length}</dd>
            </div>
          </dl>
        }
        dim={<>מידה, חומר, תאורה, התקנה — הכול מפורט בכל פריט</>}
      />

      <section aria-labelledby="filters-h" className="border-b border-ink/10 bg-chalk">
        <div className={`${wrap} py-8`}>
          <h2 id="filters-h" className="sr-only">
            סינון הקטלוג
          </h2>
          <FilterBar current={filters} />
        </div>
      </section>

      {filtered ? (
        <section id="results" aria-labelledby="results-h" className="scroll-mt-24 border-b border-ink/10">
          <div className={`${wrap} py-12 md:py-16`}>
            <h2 id="results-h" className="text-h3 font-bold">
              <span className="num">{results.length}</span> פריטים תואמים לסינון
            </h2>
            {results.length === 0 ? (
              <p className="mt-4 max-w-[60ch] text-graphite/80">
                אין פריט בקטלוג שתואם את כל התנאים. נסו להסיר מסנן — או{" "}
                <Link href="/studio" className="underline underline-offset-4 hover:text-amber-deep">
                  תארו בשיחה מה אתם צריכים
                </Link>
                .
              </p>
            ) : (
              <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {results.map((p) => (
                  <li key={p.id}>
                    <ProductCard product={p} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : (
        <span id="results" />
      )}

      <section aria-labelledby="cats-h">
        <div className={`${wrap} py-12 md:py-20`}>
          <h2 id="cats-h" className="text-h2 font-[850] tracking-[-0.03em]">
            הקטגוריות
          </h2>
          <ol className="mt-10 border-t-2 border-ink">
            {categories.map((c) => {
              const content = categoryContent[c.slug];
              const count = countLabel(c);
              return (
                <li key={c.id} className="group relative border-b border-ink/15">
                  <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-x-5 gap-y-4 py-7 transition-colors group-hover:bg-chalk md:grid-cols-[5rem_minmax(0,1.5fr)_minmax(0,1fr)_13rem] md:gap-x-8 md:py-8 md:ps-3">
                    <span aria-hidden className="num font-serif text-[2rem] font-medium leading-none text-steel md:text-[2.6rem]">
                      {String(c.id).padStart(2, "0")}
                    </span>
                    <div>
                      <h3 className="text-h3 font-bold leading-[1.15] tracking-[-0.02em] text-balance">
                        <Link href={categoryHref(c)} className="after:absolute after:inset-0 after:content-['']">
                          {catName(c)}
                        </Link>
                      </h3>
                      <p className="mt-2 max-w-[56ch] text-[0.97rem] leading-relaxed text-graphite/85">{content.short}</p>
                    </div>
                    <div className="col-start-2 text-[0.9rem] md:col-start-auto">
                      <p className="flex items-center gap-2 font-semibold">
                        <span aria-hidden className={`size-2 rounded-full ${count.custom ? "border border-steel" : "bg-amber"}`} />
                        {count.main}
                      </p>
                      {count.custom ? (
                        <p className="mt-1 text-graphite/75">פתרונות זמינים בהתאמה אישית — ספרו לנו בשיחה</p>
                      ) : count.partial ? (
                        <p className="mt-1 text-graphite/75">ופתרונות נוספים בהתאמה אישית</p>
                      ) : null}
                      <p className="mt-2 inline-flex items-center gap-1.5 text-amber-deep group-hover:underline">
                        לקטגוריה
                        <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1" strokeWidth={1.75} />
                      </p>
                    </div>
                    <div className="hidden md:block">
                      <ProductArt style={categorySignStyle(c)} lit={c.id === 1 || c.id === 2 || c.id === 11} caption={false} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section aria-labelledby="routes-h" className="border-t border-ink/10 bg-chalk">
        <div className={`${wrap} py-14 md:py-20`}>
          <h2 id="routes-h" className="text-h2 font-[850] tracking-[-0.03em]">
            שלושה מסלולי הזמנה
          </h2>
          <p className="mt-4 max-w-[60ch] text-lead text-graphite/85">לכל פריט מסומן מסלול — כדי שתדעו מראש אם צריך מדידה, ואם אפשר להתקין לבד.</p>
          <dl className="mt-10 grid gap-8 md:grid-cols-3">
            {(["online", "hybrid", "measure"] as const).map((r, i) => (
              <div key={r} className="border-t border-ink pt-5">
                <dt className="flex items-baseline gap-3 text-[1.2rem] font-bold">
                  <span aria-hidden className="num font-serif text-steel">
                    {i + 1}
                  </span>
                  {routeLabels[r].short}
                </dt>
                <dd className="mt-2 leading-relaxed text-graphite/85">{routeLabels[r].long}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <CtaPanel
        title="לא יודעים איזה שלט צריך?"
        text="תארו את העסק והמקום — בכתב, בהקלטה או בתמונה. העוזר ישאל את מה שנחוץ, והצוות יבדוק את המפרט."
        primary={{ href: "/studio", label: "התחילו פרויקט ב־Magarit Studio" }}
        secondary={{ href: "/guides/choosing-business-signage", label: "קראו איך בוחרים שילוט" }}
      />
    </>
  );
}
