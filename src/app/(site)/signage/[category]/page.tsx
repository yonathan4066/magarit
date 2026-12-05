import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { categories, categoryHref, getCategory, productHref, productsInCategory, studioHref } from "@/lib/catalog";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, collectionPageJsonLd, faqJsonLd, graph, itemListJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/content/PageHeader";
import { ProductArt } from "@/components/content/ProductArt";
import { ProductCard } from "@/components/content/ProductCard";
import { FaqList } from "@/components/content/FaqList";
import { CtaPanel } from "@/components/content/CtaPanel";
import { getCategoryContent } from "@/components/content/category-content";
import { categoryArt } from "@/components/content/sign-style";
import { countLabel, catName } from "@/components/content/catalog-helpers";
import { plainText } from "@/components/content/rich";
import { btnGhost, btnPrimary, wrap } from "@/components/content/ui";
import { getGuide, guideHref } from "@/data/guides";
import { business } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return categories.map((c) => ({ category: c.slug }));
}

type Params = Promise<{ category: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { category } = await params;
  const c = getCategory(category);
  if (!c) return {};
  const content = getCategoryContent(c.slug);
  return pageMetadata({
    title: catName(c),
    description: content.short.length > 100 ? content.short : `${content.short} ${content.intro.split(". ")[0]}.`,
    path: categoryHref(c),
  });
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { category } = await params;
  const c = getCategory(category);
  if (!c) notFound();

  const content = getCategoryContent(c.slug);
  const items = productsInCategory(c.id);
  const count = countLabel(c);
  const path = categoryHref(c);
  const idx = categories.findIndex((x) => x.id === c.id);
  const prev = categories[idx - 1];
  const next = categories[idx + 1];
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "פתרונות שילוט", href: "/signage" },
    { name: catName(c), href: path },
  ];
  const guidesHere = content.guides.map((g) => getGuide(g)).filter((g): g is NonNullable<typeof g> => Boolean(g));
  const faq = content.choose.map((q) => ({ q: q.q, a: plainText(q.a) }));
  const studioLink = studioHref(undefined, content.studioPrompt);

  return (
    <>
      <JsonLd
        data={graph(
          websiteJsonLd(),
          breadcrumbJsonLd(crumbs, path),
          collectionPageJsonLd({
            path,
            name: catName(c),
            description: content.short,
            items: items.map((p) => ({ name: p.nameHe, href: productHref(p) })),
          }),
          items.length ? itemListJsonLd(items.map((p) => ({ name: p.nameHe, href: productHref(p) })), `${path}#items`) : null,
          faqJsonLd(faq, path),
        )}
      />
      <PageHeader
        crumbs={crumbs}
        eyebrow={
          <>
            קטגוריה <span className="num">{String(c.id).padStart(2, "0")}</span>
          </>
        }
        title={catName(c)}
        titleClassName="text-h1 font-[850] tracking-[-0.03em] text-balance max-w-[18ch]"
        lead={content.short}
        aside={<ProductArt art={categoryArt(c)} />}
        dim={
          <>
            {count.custom ? "בהתאמה אישית" : count.main}
          </>
        }
      />

      {/* מתחת ל-lg: הדרך לשיחה נמצאת מיד מתחת לכותרת, לא אלפי פיקסלים למטה */}
      <section aria-label="התחלה מהירה" className="border-b border-ink/10 bg-chalk lg:hidden">
        <div className={`${wrap} flex flex-wrap items-center gap-x-6 gap-y-3 py-4`}>
          <Link href={studioLink} className={`${btnPrimary} h-12 px-6 text-[1rem]`}>
            קבלו הדמיה בצ׳אט
            <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
          </Link>
          <a href={`tel:${business.phone.e164}`} className="inline-flex min-h-11 items-center gap-2 text-[0.97rem] font-semibold underline-offset-4 hover:underline">
            <Phone aria-hidden className="size-4 text-amber-deep" strokeWidth={1.75} />
            או התקשרו <span className="num">{business.phone.display}</span>
          </a>
        </div>
      </section>

      <section aria-labelledby="intro-h" className="border-b border-ink/10">
        <div className={`${wrap} grid gap-8 py-12 md:grid-cols-12 md:py-16`}>
          <h2 id="intro-h" className="eyebrow text-steel md:col-span-3">
            על הקטגוריה
          </h2>
          <p className="max-w-[62ch] text-lead leading-[1.7] text-graphite md:col-span-8">{content.intro}</p>
        </div>
      </section>

      {items.length > 0 ? (
        <section aria-labelledby="items-h" className="border-b border-ink/10">
          <div className={`${wrap} py-12 md:py-20`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="items-h" className="text-h2 font-[850] tracking-[-0.03em]">
                הפריטים בקטגוריה
              </h2>
              <p className="text-graphite/75">
                <span className="num font-semibold">{items.length}</span> {items.length === 1 ? "פריט" : "פריטים"} · לחצו על פריט למפרט המלא
              </p>
            </div>
            <ul className="mt-6 border-t border-ink/12 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-5 sm:border-t-0 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((p) => (
                <li key={p.id} className="flex">
                  <ProductCard product={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {count.custom || count.partial ? (
        <section aria-labelledby="custom-h" className="border-b border-ink/10 bg-chalk">
          <div className={`${wrap} grid gap-10 py-12 md:grid-cols-12 md:py-20`}>
            <div className="md:col-span-6">
              <p className="eyebrow mb-3 text-amber-deep">בהתאמה אישית</p>
              <h2 id="custom-h" className="text-h2 font-[850] leading-[1.05] tracking-[-0.03em] text-balance">
                {count.custom ? "פתרונות בקטגוריה הזו נבנים לפי הצורך" : "פתרונות נוספים בקטגוריה — בהתאמה אישית"}
              </h2>
              <p className="mt-5 max-w-[52ch] text-graphite/85 leading-[1.75]">
                {count.custom
                  ? "הקטלוג המקוון עדיין אינו כולל כאן פריטי מדף, ולכן אין רשימה. פתרונות זמינים בהתאמה אישית: תארו מה אתם צריכים, והצוות יחזור עם מפרט והצעה."
                  : "הקטלוג המקוון כולל כאן רק חלק מהפתרונות. תארו מה אתם צריכים, והצוות יחזור עם מפרט והצעה."}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={studioLink} className={btnPrimary}>
                  ספרו לנו בשיחה
                  <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
                </Link>
                <Link href="/contact" className={btnGhost}>
                  או צרו קשר
                </Link>
              </div>
            </div>
            {content.customBrief ? (
              <div className="md:col-span-5 md:col-start-8">
                <h3 className="eyebrow mb-4 text-steel">מה כדאי להכין לשיחה</h3>
                <ul className="space-y-3 border-t border-ink pt-5">
                  {content.customBrief.map((b) => (
                    <li key={b} className="relative ps-6 leading-relaxed before:absolute before:start-0 before:top-[0.8em] before:h-px before:w-3.5 before:bg-amber-deep">
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="choose-h" className="border-b border-ink/10">
        <div className={`${wrap} grid gap-10 py-12 md:grid-cols-12 md:py-20`}>
          <div className="md:col-span-4">
            <h2 id="choose-h" className="text-h2 font-[850] leading-[1.05] tracking-[-0.03em] text-balance">
              איך בוחרים
            </h2>
            <p className="mt-4 text-graphite/80">שלוש שאלות שחוזרות בקטגוריה הזו.</p>
          </div>
          <FaqList items={content.choose} className="md:col-span-8" />
        </div>
      </section>

      {guidesHere.length > 0 ? (
        <section aria-labelledby="guides-h" className="border-b border-ink/10 bg-chalk">
          <div className={`${wrap} py-12 md:py-16`}>
            <h2 id="guides-h" className="eyebrow mb-6 text-steel">
              מדריכים קשורים
            </h2>
            <ul className="grid gap-x-10 gap-y-4 md:grid-cols-2">
              {guidesHere.map((g) => (
                <li key={g.slug}>
                  <Link href={guideHref(g)} className="group flex items-baseline justify-between gap-4 border-t border-ink/25 py-4 hover:border-ink">
                    <span className="text-[1.15rem] font-semibold">{g.title}</span>
                    <ArrowLeft aria-hidden className="size-4 shrink-0 text-amber-deep transition-transform group-hover:-translate-x-1" strokeWidth={1.75} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <nav aria-label="קטגוריות סמוכות" className="border-b border-ink/10">
        <div className={`${wrap} grid grid-cols-2 gap-6 py-8 text-[0.95rem]`}>
          <div>
            {prev ? (
              <Link href={categoryHref(prev)} className="group block">
                <span className="text-steel">הקודמת</span>
                <span className="mt-1 block font-semibold group-hover:text-amber-deep group-hover:underline">{catName(prev)}</span>
              </Link>
            ) : null}
          </div>
          <div className="text-end">
            {next ? (
              <Link href={categoryHref(next)} className="group block">
                <span className="text-steel">הבאה</span>
                <span className="mt-1 block font-semibold group-hover:text-amber-deep group-hover:underline">{catName(next)}</span>
              </Link>
            ) : null}
          </div>
        </div>
      </nav>

      <CtaPanel
        title="קבלו הדמיה והצעת מחיר בצ׳אט"
        text="העוזר ישאל את שאלות המפרט, והצוות של מאגרית מימד יבדוק לפני כל ייצור."
        primary={{ href: studioLink, label: "התחילו ב־Magarit Studio" }}
        secondary={{ href: "/contact", label: "שאלה? צרו קשר" }}
      />
    </>
  );
}
