import { catName } from "@/components/content/catalog-helpers";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { articleJsonLd, breadcrumbJsonLd, faqJsonLd, graph, webPageJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { categoryHref, getCategory, getProduct, productHref, studioHref } from "@/lib/catalog";
import { PageHeader } from "@/components/content/PageHeader";
import { ArticleBlocks } from "@/components/content/ArticleBlocks";
import { FaqList } from "@/components/content/FaqList";
import { CtaPanel } from "@/components/content/CtaPanel";
import { RichText, plainText } from "@/components/content/rich";
import { wrap } from "@/components/content/ui";
import { business } from "@/lib/site";
import { getGuide, guideHref, guides, type Guide } from "@/data/guides";

export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) return {};
  return pageMetadata({
    title: g.metaTitle,
    description: g.description,
    path: guideHref(g),
    type: "article",
    publishedTime: g.datePublished,
    modifiedTime: g.dateModified,
    keywords: g.keywords,
  });
}

const fmtDate = (iso: string) => new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

function wordCount(g: Guide): number {
  const parts: string[] = [g.answer];
  for (const s of g.sections) {
    parts.push(s.h2);
    for (const b of s.blocks) {
      if (b.t === "p" || b.t === "h3") parts.push(b.text);
      else if (b.t === "ul" || b.t === "ol") parts.push(...b.items);
      else if (b.t === "table") parts.push(...b.head, ...b.rows.flat());
      else parts.push(b.title, b.text);
    }
  }
  for (const q of g.faq) parts.push(q.q, q.a);
  return plainText(parts.join(" ")).split(/\s+/).filter(Boolean).length;
}

export default async function GuidePage({ params }: { params: Params }) {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) notFound();
  const path = guideHref(g);
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "מדריכים", href: "/guides" },
    { name: g.title, href: path },
  ];
  const cats = g.relatedCategories.map((s) => getCategory(s)).filter((c): c is NonNullable<typeof c> => Boolean(c));
  const prods = g.relatedProducts.map((s) => getProduct(s)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const others = guides.filter((x) => x.slug !== g.slug).slice(0, 3);

  return (
    <>
      <JsonLd
        data={graph(
          websiteJsonLd(),
          breadcrumbJsonLd(crumbs, path),
          webPageJsonLd({ path, name: g.title, description: g.description }),
          articleJsonLd({
            path,
            headline: g.title,
            description: g.description,
            datePublished: g.datePublished,
            dateModified: g.dateModified,
            keywords: g.keywords,
            wordCount: wordCount(g),
            about: g.keywords.slice(0, 3),
          }),
          faqJsonLd(g.faq.map((q) => ({ q: q.q, a: plainText(q.a) })), path),
        )}
      />
      <PageHeader
        crumbs={crumbs}
        eyebrow={
          <>
            מדריך · <span className="num">{g.readingMinutes}</span> דקות קריאה
          </>
        }
        title={g.title}
        titleClassName="text-h1 font-[850] tracking-[-0.03em] text-balance [font-size:clamp(2.1rem,1.4rem+3.2vw,4.5rem)]"
        lead={
          <span className="block text-[0.95rem] text-steel">
            נכתב על ידי צוות {business.shortName} · עודכן <time dateTime={g.dateModified}>{fmtDate(g.dateModified)}</time>
          </span>
        }
        dim={<>{g.sections.length} פרקים</>}
      />

      <div className={`${wrap} grid gap-12 py-12 md:grid-cols-12 md:gap-10 md:py-20`}>
        <article className="min-w-0 md:col-span-8 lg:col-span-7" aria-labelledby="answer-h">
          <section className="border-s-2 border-amber-deep bg-chalk px-6 py-6 md:px-8 md:py-7">
            <h2 id="answer-h" className="eyebrow mb-3 text-amber-deep">
              בקצרה
            </h2>
            <p className="text-lead font-medium leading-[1.65] text-ink">
              <RichText text={g.answer} />
            </p>
          </section>

          <div className="mt-14 space-y-16">
            {g.sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24 space-y-6">
                <h2 id={`${s.id}-h`} className="text-h2 font-[850] leading-[1.08] tracking-[-0.03em] text-balance [font-size:clamp(1.6rem,1.2rem+1.6vw,2.6rem)]">
                  {s.h2}
                </h2>
                <ArticleBlocks blocks={s.blocks} />
              </section>
            ))}
          </div>

          <section id="faq" aria-labelledby="faq-h" className="mt-20 scroll-mt-24">
            <h2 id="faq-h" className="mb-6 text-h2 font-[850] tracking-[-0.03em] [font-size:clamp(1.6rem,1.2rem+1.6vw,2.6rem)]">
              שאלות נפוצות
            </h2>
            <FaqList items={g.faq} />
          </section>

          <footer className="mt-16 border-t border-ink/15 pt-6 text-[0.9rem] leading-relaxed text-graphite/75">
            <p>
              נכתב על ידי צוות {business.legalName} — {business.experienceLabel} בתכנון, ייצור והתקנת שילוט. המידע כללי ואינו ייעוץ הנדסי או משפטי; מפרט, תנאים ועלויות נקבעים בכל הצעה.
            </p>
          </footer>
        </article>

        <aside className="md:col-span-4 lg:col-span-4 lg:col-start-9" aria-label="ניווט במדריך וקישורים קשורים">
          <div className="space-y-10 md:sticky md:top-[calc(var(--header-h)+1.5rem)]">
            <nav aria-labelledby="toc-h">
              <h2 id="toc-h" className="eyebrow mb-3 text-steel">
                בעמוד זה
              </h2>
              <ol className="border-t-2 border-ink text-[0.94rem]">
                {g.sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="block border-b border-ink/12 py-3 hover:text-amber-deep">
                      {s.h2}
                    </a>
                  </li>
                ))}
                <li>
                  <a href="#faq" className="block border-b border-ink/12 py-3 hover:text-amber-deep">
                    שאלות נפוצות
                  </a>
                </li>
              </ol>
            </nav>

            {prods.length > 0 ? (
              <div>
                <h2 className="eyebrow mb-3 text-steel">פריטים רלוונטיים</h2>
                <ul className="border-t border-ink/25 text-[0.94rem]">
                  {prods.map((p) => (
                    <li key={p.id}>
                      <Link href={productHref(p)} className="group flex items-baseline justify-between gap-3 border-b border-ink/12 py-3 hover:text-amber-deep">
                        <span>{p.nameHe}</span>
                        <ArrowLeft aria-hidden className="size-4 shrink-0 transition-transform group-hover:-translate-x-1" strokeWidth={1.75} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {cats.length > 0 ? (
              <div>
                <h2 className="eyebrow mb-3 text-steel">קטגוריות</h2>
                <ul className="border-t border-ink/25 text-[0.94rem]">
                  {cats.map((c) => (
                    <li key={c.id}>
                      <Link href={categoryHref(c)} className="block border-b border-ink/12 py-3 hover:text-amber-deep">
                        {catName(c)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      <section aria-labelledby="more-h" className="border-t border-ink/10 bg-chalk">
        <div className={`${wrap} py-12 md:py-16`}>
          <h2 id="more-h" className="eyebrow mb-6 text-steel">
            עוד מדריכים
          </h2>
          <ul className="grid gap-x-10 gap-y-2 md:grid-cols-3">
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={guideHref(o)} className="group flex items-baseline justify-between gap-4 border-t border-ink/25 py-4 hover:border-ink">
                  <span className="text-[1.1rem] font-semibold">{o.title}</span>
                  <ArrowLeft aria-hidden className="size-4 shrink-0 text-amber-deep transition-transform group-hover:-translate-x-1" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaPanel
        title="קבלו הדמיה והצעת מחיר בצ׳אט"
        text="תארו מה צריך — העוזר ישאל את שאלות המפרט, והצוות יבדוק לפני כל ייצור."
        primary={{ href: studioHref(undefined, g.studioPrompt), label: "התחילו ב־Magarit Studio" }}
        secondary={{ href: "/contact", label: "שאלה? צרו קשר" }}
      />
    </>
  );
}
