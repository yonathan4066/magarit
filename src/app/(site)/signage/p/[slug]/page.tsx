import { catName } from "@/components/content/catalog-helpers";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { categories, getCategory, getProduct, productHref, products, productsInCategory, routeLabels, splitProTip, studioHref, categoryHref, displayName } from "@/lib/catalog";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, graph, productJsonLd, serviceJsonLd, webPageJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/content/PageHeader";
import { ProductArt } from "@/components/content/ProductArt";
import { ProductCard } from "@/components/content/ProductCard";
import { ProductTags } from "@/components/content/ProductTags";
import { RichText } from "@/components/content/rich";
import { categoryContent } from "@/components/content/category-content";
import { categoryArt, productArt } from "@/components/content/sign-style";
import { countLabel } from "@/components/content/catalog-helpers";
import { chatQuestionList, envLabel, lightingLabel, linkProductRefs, metaDescription, upsellForDisplay } from "@/components/content/product-text";
import { btnGhostOnDark, btnPrimary, wrap } from "@/components/content/ui";
import { getGuide, guideHref } from "@/data/guides";
import { business } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

type Params = Promise<{ slug: string }>;

const stripParens = (s: string) => s.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s{2,}/g, " ").trim();

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProduct(slug);
  if (!p) return {};
  return pageMetadata({
    title: `${p.seoKeyword} — ${stripParens(p.nameHe)}`,
    description: metaDescription(p),
    path: productHref(p),
    keywords: [p.seoKeyword, p.nameHe, p.nameEn],
    image: null, // opengraph-image.tsx שבאותו segment מייצר תמונה לכל מוצר
  });
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const p = getProduct(slug);
  if (!p) notFound();
  const c = getCategory(p.categoryId);
  if (!c) notFound();

  const path = productHref(p);
  const { body, tip } = splitProTip(p);
  const questions = chatQuestionList(p);
  const upsell = upsellForDisplay(p);
  const art = productArt(p, c.slug);
  const content = categoryContent[c.slug];

  // 3 פריטים נוספים מאותה קטגוריה (הבאים אחריו, במעגל). קטגוריה עם פריט יחיד → קטגוריות סמוכות במקום.
  const siblings = productsInCategory(c.id);
  const at = siblings.findIndex((s) => s.id === p.id);
  const related =
    siblings.length < 2
      ? []
      : [1, 2, 3].map((o) => siblings[(at + o) % siblings.length]).filter((s, i, a) => s.id !== p.id && a.findIndex((x) => x.id === s.id) === i);
  const ci = categories.findIndex((x) => x.id === c.id);
  const nearby = related.length ? [] : [1, 2, 3].map((o) => categories[(ci + o) % categories.length]).filter((x) => x.id !== c.id);

  const guidesHere = content.guides.map((g) => getGuide(g)).filter((g): g is NonNullable<typeof g> => Boolean(g));
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "פתרונות שילוט", href: "/signage" },
    { name: catName(c), href: categoryHref(c) },
    { name: stripParens(p.nameHe), href: path },
  ];
  const props = {
    "סביבת התקנה": envLabel[p.environment],
    תאורה: lightingLabel[p.lighting],
    "מסלול הזמנה": routeLabels[p.orderRoute].short,
    "המחיר נקבע": p.pricingMethod,
  };
  const isService = c.id === 11 || p.id === 200;
  const ldMain = isService
    ? serviceJsonLd({ path, name: p.nameHe, alternateName: p.nameEn, description: metaDescription(p, 300), serviceType: catName(c), category: catName(c), properties: { ...props, "חומרים וטכנולוגיה": p.materials } })
    : productJsonLd({ path, name: p.nameHe, alternateName: p.nameEn, description: metaDescription(p, 300), category: catName(c), material: p.materials, sku: `MM-${String(p.id).padStart(3, "0")}`, properties: props });

  return (
    <>
      <JsonLd data={graph(websiteJsonLd(), breadcrumbJsonLd(crumbs, path), webPageJsonLd({ path, name: p.nameHe, description: metaDescription(p, 300) }), ldMain)} />
      <PageHeader
        crumbs={crumbs}
        eyebrow={
          <>
            <Link href={categoryHref(c)} className="underline-offset-4 hover:underline">
              {catName(c)}
            </Link>{" "}
            · פריט <span className="num">{p.id}</span>
          </>
        }
        title={displayName(p)}
        titleClassName="text-h1 font-[850] tracking-[-0.03em] text-balance [font-size:clamp(2.1rem,1.4rem+3vw,4.25rem)]"
        lead={
          <span lang="en" dir="ltr" className="inline-block text-steel">
            {p.nameEn}
          </span>
        }
        asideWide
        aside={
          <div className="space-y-4">
            <ProductArt art={art} />
            <ProductTags product={p} size="md" />
            {/* מתחת ל-lg ה-CTA עולה לכאן (בדסקטופ הוא בעמודה הצדדית, דביק) */}
            <div className="bg-ink p-6 text-chalk lg:hidden">
              <p className="text-[1.25rem] font-[800] leading-tight tracking-[-0.02em]">קבלו הדמיה והצעת מחיר בצ׳אט</p>
              <p className="mt-2 text-[0.9rem] leading-relaxed text-mist/85">הפריט ייטען בשיחה עם כל פרטיו. כל מפרט נבדק על ידי הצוות לפני ייצור.</p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link href={studioHref(p)} className={`${btnPrimary} h-12 px-6 text-[1rem] sm:flex-1`}>
                  התחילו עם פריט זה
                  <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
                </Link>
                <a href={`tel:${business.phone.e164}`} className={`${btnGhostOnDark} sm:flex-1`}>
                  <Phone aria-hidden className="size-4" strokeWidth={1.75} />
                  <span className="num">{business.phone.display}</span>
                </a>
              </div>
            </div>
          </div>
        }
        dim={
          <>
            {envLabel[p.environment]} · {lightingLabel[p.lighting]}
          </>
        }
      />

      <div className={`${wrap} grid gap-12 py-12 md:grid-cols-12 md:gap-10 md:py-20`}>
        <div className="space-y-14 md:col-span-7">
          <section aria-labelledby="about-h">
            <h2 id="about-h" className="eyebrow mb-5 text-steel">
              על הפריט
            </h2>
            <p className="max-w-[62ch] text-lead leading-[1.8] text-graphite">
              <RichText text={linkProductRefs(body)} />
            </p>
            {tip ? (
              <aside className="mt-8 max-w-[62ch] border-s-2 border-amber-deep bg-chalk px-6 py-5">
                <p className="eyebrow mb-2 text-amber-deep">טיפ מקצועי</p>
                <p className="leading-[1.8] text-graphite">
                  <RichText text={linkProductRefs(tip)} />
                </p>
              </aside>
            ) : null}
          </section>

          <section aria-labelledby="ask-h">
            <h2 id="ask-h" className="text-h3 font-bold tracking-[-0.015em]">
              מה היועץ ישאל אתכם
            </h2>
            <p className="mt-3 max-w-[56ch] text-graphite/80">כדי להכין מפרט והצעה לפריט הזה, כדאי שיהיו בידיכם התשובות לשאלות האלה:</p>
            <ul className="mt-6 grid max-w-[62ch] gap-x-8 sm:grid-cols-2">
              {questions.map((q, i) => (
                <li key={q} className="flex items-baseline gap-3 border-t border-ink/12 py-3.5 leading-snug">
                  <span aria-hidden className="num font-serif text-[0.95rem] text-steel">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {q}
                </li>
              ))}
            </ul>
          </section>

          {upsell ? (
            <section aria-labelledby="upsell-h">
              <h2 id="upsell-h" className="text-h3 font-bold tracking-[-0.015em]">
                שדרוג חכם
              </h2>
              <p className="mt-3 max-w-[62ch] border-s-2 border-ink/20 ps-5 text-[1.0625rem] leading-[1.8] text-graphite">{upsell}</p>
            </section>
          ) : null}

          {guidesHere.length > 0 ? (
            <section aria-labelledby="g-h">
              <h2 id="g-h" className="eyebrow mb-4 text-steel">
                מדריכים שיעזרו להחליט
              </h2>
              <ul className="max-w-[62ch]">
                {guidesHere.map((g) => (
                  <li key={g.slug}>
                    <Link href={guideHref(g)} className="group flex items-baseline justify-between gap-4 border-t border-ink/20 py-3.5 hover:border-ink">
                      <span className="font-semibold">{g.title}</span>
                      <ArrowLeft aria-hidden className="size-4 shrink-0 text-amber-deep transition-transform group-hover:-translate-x-1" strokeWidth={1.75} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="md:col-span-5 lg:col-span-4 lg:col-start-9" aria-label="מפרט והזמנה">
          <div className="space-y-6 md:sticky md:top-[calc(var(--header-h)+1.5rem)]">
            <div className="hidden bg-ink p-7 text-chalk lg:block">
              <h2 className="text-[1.5rem] font-[800] leading-tight tracking-[-0.02em]">קבלו הדמיה והצעת מחיר בצ׳אט</h2>
              <p className="mt-3 text-[0.94rem] leading-relaxed text-mist/85">הפריט ייטען בשיחה עם כל פרטיו. ההדמיה היא המחשה רעיונית; כל מפרט נבדק על ידי צוות מאגרית מימד לפני ייצור.</p>
              <div className="mt-6 flex flex-col gap-3">
                <Link href={studioHref(p)} className={`${btnPrimary} w-full`}>
                  התחילו עם פריט זה
                  <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
                </Link>
                <Link href="/contact" className={`${btnGhostOnDark} w-full`}>
                  שאלה? צרו קשר
                </Link>
              </div>
            </div>

            <section aria-labelledby="spec-h">
              <h2 id="spec-h" className="eyebrow mb-3 text-steel">
                מפרט
              </h2>
              <dl className="border-t-2 border-ink text-[0.94rem]">
                {[
                  ["חומרים וטכנולוגיה", p.materials],
                  ["סביבת התקנה", p.environmentLabel],
                  ["תאורה", p.lightingLabel],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-4 border-b border-ink/12 py-3.5">
                    <dt className="text-steel">{k}</dt>
                    <dd className="leading-relaxed">{v}</dd>
                  </div>
                ))}
                <div className="grid grid-cols-[7.5rem_1fr] gap-4 border-b border-ink/12 py-3.5">
                  <dt className="text-steel">מסלול הזמנה</dt>
                  <dd className="leading-relaxed">
                    <span className="font-semibold">{routeLabels[p.orderRoute].short}</span>
                    <span className="mt-1 block text-graphite/80">{routeLabels[p.orderRoute].long}</span>
                  </dd>
                </div>
                <div className="grid grid-cols-[7.5rem_1fr] gap-4 border-b border-ink/12 py-3.5">
                  <dt className="text-steel">המחיר נקבע</dt>
                  <dd className="leading-relaxed">
                    <span className="font-semibold">{p.pricingMethod}</span>
                    <span className="mt-1 block text-[0.8125rem] text-graphite/70">אין מחירון באתר — הצעה נשלחת לאחר בדיקת הצוות.</span>
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </aside>
      </div>

      {related.length > 0 ? (
        <section aria-labelledby="rel-h" className="border-t border-ink/10 bg-chalk">
          <div className={`${wrap} py-12 md:py-20`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="rel-h" className="text-h2 font-[850] tracking-[-0.03em]">
                פריטים נוספים בקטגוריה
              </h2>
              <Link href={categoryHref(c)} className="inline-flex items-center gap-2 text-amber-deep underline-offset-4 hover:underline">
                לכל {siblings.length} הפריטים בקטגוריה
                <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />
              </Link>
            </div>
            <ul className="mt-6 border-t border-ink/12 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-5 sm:border-t-0 lg:grid-cols-3">
              {related.map((r) => (
                <li key={r.id} className="flex">
                  <ProductCard product={r} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : (
        <nav aria-labelledby="near-h" className="border-t border-ink/10 bg-chalk">
          <div className={`${wrap} py-12 md:py-20`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="near-h" className="text-h2 font-[850] tracking-[-0.03em]">
                המשיכו בקטלוג
              </h2>
              <Link href="/signage" className="inline-flex items-center gap-2 text-amber-deep underline-offset-4 hover:underline">
                לכל פתרונות השילוט
                <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />
              </Link>
            </div>
            <ul className="mt-6 border-t border-ink/12 sm:mt-10 sm:grid sm:grid-cols-3 sm:gap-5 sm:border-t-0">
              {nearby.map((x) => (
                <li key={x.id} className="flex">
                  <article className="group relative flex h-full w-full items-center gap-4 border-b border-ink/12 py-4 sm:flex-col sm:items-stretch sm:gap-0 sm:border sm:bg-paper sm:py-0 sm:hover:border-ink/40">
                    <ProductArt art={categoryArt(x)} caption={false} className="aspect-square w-24 shrink-0 rounded-xs sm:aspect-[8/5] sm:w-full sm:rounded-none" />
                    <div className="min-w-0 flex-1 sm:p-5">
                      <h3 className="text-[1.02rem] font-bold leading-snug text-balance sm:text-[1.15rem]">
                        <Link href={categoryHref(x)} className="after:absolute after:inset-0 after:content-['']">
                          {catName(x)}
                        </Link>
                      </h3>
                      <p className="mt-1 text-[0.9rem] text-graphite/80">{countLabel(x).main}</p>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </>
  );
}
