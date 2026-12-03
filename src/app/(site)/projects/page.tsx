import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, graph, webPageJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { categoryHref, getCategory, getProduct, productHref, studioHref } from "@/lib/catalog";
import { business, clients, nationalProjects } from "@/lib/site";
import { PageHeader } from "@/components/content/PageHeader";
import { ProductCard } from "@/components/content/ProductCard";
import { CtaPanel } from "@/components/content/CtaPanel";
import { DimLine } from "@/components/content/DimLine";
import { wrap } from "@/components/content/ui";
import { RolloutGrid } from "@/components/content/pages/RolloutGrid";

const PATH = "/projects";
const DESC =
  "מאגרית מימד החליפה שילוט ומיתוג בפריסה ארצית עבור דואר ישראל, בזק, פלאפון ושקם אלקטריק. כך נראה פרויקט הסבת מיתוג לרשת סניפים: סקר שטח, פיילוט, ייצור סדרתי והתקנה מסונכרנת.";

export const metadata: Metadata = pageMetadata({ title: "פרויקטים ארציים — הסבת מיתוג והחלפת שילוט לרשתות", description: DESC, path: PATH });

/** המשפט המשותף לכל הרשתות מוצג פעם אחת ככותרת הסקשן; בשורה נשאר רק מה שייחודי לה (דואר ישראל). */
const GENERIC_SCOPE = "החלפת שילוט ומיתוג בפריסה ארצית";

/** מי מהם מגזר — ידע כללי בלבד, ללא טענות על הפרויקט עצמו. */
const sector: Record<string, string> = {
  "דואר ישראל": "רשת סניפים ומרכזי שירות",
  בזק: "תקשורת",
  פלאפון: "סלולר",
  "שקם אלקטריק": "קמעונאות מוצרי חשמל",
};

const steps: Array<{ title: string; text: string; slug: string; linkLabel: string }> = [
  {
    title: "סקר שטח ומדידות בכל סניף",
    text: "כל סניף שונה: חזית, גובה, חומר קיר, נקודות חשמל. הסקר הוא הבסיס להצעה, והשלב שבו מתגלות הבעיות לפני שהן נהיות יקרות.",
    slug: "multi-site-signage-survey",
    linkLabel: "סקר שטח והדמיות תכנון",
  },
  {
    title: "התאמה הנדסית לספר המותג",
    text: "הלוגו החדש צריך להפוך לשלט שאפשר לייצר ולהתקין בכל סוגי החזיתות — עם אותם צבעים, גימור ופרטי חיבור.",
    slug: "national-multi-branch-rebranding-signage",
    linkLabel: "הסבת מיתוג ארצי לרשת סניפים",
  },
  {
    title: "פיילוט ב״סניף דגל״",
    text: "לפני ירידה לייצור של עשרות סניפים, מבצעים סניף אחד במלואו, לאישור צבעי התאורה ופרטי החיבור.",
    slug: "national-multi-branch-rebranding-signage",
    linkLabel: "הטיפ המקצועי בעמוד ההסבה",
  },
  {
    title: "ייצור סדרתי אחיד",
    text: "ייצור אצל ספק אחד נועד להבטיח זהות צבע וגימור בכל הסניפים, ולחסוך את התיאום מול עשרות ספקים.",
    slug: "turnkey-new-branch-signage-package",
    linkLabel: "חבילת שילוט להקמת סניף חדש",
  },
  {
    title: "פירוק ופינוי השילוט הישן",
    text: "החלפה כוללת גם הורדה של מה שהיה: פירוק, פינוי ושיקום החזית במקום שבו היה השלט הישן.",
    slug: "old-signage-removal-disposal",
    linkLabel: "פירוק, פינוי והחלפת שילוט ישן",
  },
  {
    title: "התקנות מסונכרנות בפריסה ארצית",
    text: "פריסת התקנות מדן ועד אילת, כך שהמעבר למיתוג החדש מתרחש בסניפים רבים בתזמון מתואם.",
    slug: "institutional-service-center-signage",
    linkLabel: "שילוט לסניפי דואר ומרכזי שירות",
  },
  {
    title: "אחזקה אחרי ההתקנה",
    text: "בנק חלפים (שנאים, מדבקות ופנלים) ותוכנית אחזקה שוטפת, ושדרוג תאורת LED בשלטים קיימים — כדי שתקלה לא תמתין להזמנה חדשה.",
    slug: "signage-maintenance-led-retrofit",
    linkLabel: "תחזוקה ושדרוג LED לרשתות",
  },
];

export default function ProjectsPage() {
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "פרויקטים", href: PATH },
  ];
  const cat = getCategory(11)!;
  const featured = [151, 152, 168].map((id) => getProduct(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  return (
    <>
      <JsonLd data={graph(websiteJsonLd(), breadcrumbJsonLd(crumbs, PATH), webPageJsonLd({ path: PATH, name: "פרויקטים ארציים — מאגרית מימד", description: DESC }))} />
      <PageHeader
        crumbs={crumbs}
        eyebrow="פרויקטים ארציים"
        title="כשצריך להחליף את כל השלטים"
        lead="שלט אחד הוא עבודה. שלטים בכל הסניפים של רשת ארצית, באותו צבע ובאותו גימור, הם פרויקט — עם סקר, פיילוט, ייצור סדרתי והתקנה מסונכרנת."
        aside={<RolloutGrid />}
        asideWide
        dim={<>מדן ועד אילת</>}
      />

      <section aria-labelledby="clients-h" className="border-b border-ink/10">
        <div className={`${wrap} py-12 md:py-20`}>
          <div className="grid gap-x-10 gap-y-4 md:grid-cols-12 md:items-baseline">
            <p className="eyebrow text-steel md:col-span-4 lg:col-span-3">ארבע רשתות</p>
            <h2 id="clients-h" className="text-h3 font-bold leading-[1.2] tracking-[-0.02em] md:col-span-8 lg:col-span-9">
              החלפת שילוט ומיתוג בפריסה ארצית.
            </h2>
          </div>
          <ul className="mt-10 border-t-2 border-ink">
            {nationalProjects.map((p, i) => {
              const scope = p.summary === GENERIC_SCOPE ? null : p.summary;
              return (
                <li key={p.client} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-b border-ink/15 py-7 md:grid-cols-12 md:items-baseline md:gap-x-10 md:py-9">
                  <span aria-hidden className="num font-serif text-[1.1rem] leading-none text-steel md:col-span-1 md:text-[1.35rem]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-h2 font-[850] leading-none tracking-[-0.03em] md:col-span-6 lg:col-span-5">{p.client}</h3>
                  <dl className="col-start-2 md:col-span-5 md:col-start-auto lg:col-span-6">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <dt className="text-[0.8125rem] text-steel">מגזר</dt>
                      <dd className="text-lead leading-snug text-ink">{sector[p.client]}</dd>
                    </div>
                    {scope ? (
                      <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
                        <dt className="text-[0.8125rem] text-steel">היקף</dt>
                        <dd className="leading-relaxed text-graphite">{scope}</dd>
                      </div>
                    ) : null}
                  </dl>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section aria-labelledby="how-h" className="border-b border-ink/10 bg-chalk">
        <div className={`${wrap} py-12 md:py-20`}>
          <div className="max-w-[60ch]">
            <h2 id="how-h" className="text-h2 font-[850] leading-[1.05] tracking-[-0.03em]">
              מה כרוך בפרויקט הסבת מיתוג
            </h2>
            <p className="mt-5 text-lead text-graphite/85">
              שבעה שלבים של פרויקט רב־סניפי, כפי שהם מתוארים בקטלוג השירותים שלנו. זה תיאור כללי של סוג העבודה, ולא תיעוד של פרויקט מסוים.
            </p>
          </div>
          <ol className="mt-12 border-t-2 border-ink">
            {steps.map((s, i) => {
              const p = getProduct(s.slug);
              return (
                <li key={s.title} className="grid gap-x-10 gap-y-3 border-b border-ink/15 py-7 md:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.4fr)] md:py-8">
                  <span aria-hidden className="num font-serif text-[2.2rem] font-medium leading-none text-amber-deep">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-[1.25rem] font-bold leading-snug tracking-[-0.01em]">{s.title}</h3>
                  <div>
                    <p className="max-w-[56ch] leading-[1.75] text-graphite/90">{s.text}</p>
                    {p ? (
                      <Link href={productHref(p)} className="mt-3 inline-block text-[0.9rem] text-amber-deep underline underline-offset-[5px] hover:text-ink">
                        {s.linkLabel}
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section aria-labelledby="roster-h" className="border-b border-ink/10">
        <div className={`${wrap} py-12 md:py-20`}>
          <h2 id="roster-h" className="eyebrow mb-8 text-steel">
            לקוחות שעבדנו איתם
          </h2>
          <DimLine className="mb-8">{clients.length} לקוחות</DimLine>
          <ul className="flex flex-wrap gap-x-10 gap-y-4 text-[clamp(1.6rem,1.1rem+2vw,2.8rem)] font-[800] leading-none tracking-[-0.02em]">
            {clients.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="cat-h" className="border-b border-ink/10 bg-chalk">
        <div className={`${wrap} py-12 md:py-20`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="cat-h" className="text-h2 font-[850] tracking-[-0.03em]">
              מתוך הקטלוג לרשתות
            </h2>
            <Link href={categoryHref(cat)} className="text-amber-deep underline-offset-4 hover:underline">
              כל {cat.availableCount} הפתרונות לרשתות ארציות
            </Link>
          </div>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaPanel
        title="פרויקט רב־סניפי? דברו עם גדי"
        text={`${business.leader.name} מוביל את החברה. ספרו כמה סניפים, איפה, ומה לוח הזמנים — ונחזור עם הצעה לשלב הראשון: סקר שטח.`}
        primary={{ href: "/contact", label: "פנו אל גדי" }}
        secondary={{ href: studioHref(undefined, "יש לנו רשת סניפים ואנחנו עוברים מיתוג"), label: "או התחילו בצ׳אט" }}
      >
        <p className="mt-6 text-mist/80">
          טלפון:{" "}
          <a href={`tel:${business.phone.e164}`} className="num text-chalk underline underline-offset-4">
            {business.phone.display}
          </a>{" "}
          · דוא״ל:{" "}
          <a href={`mailto:${business.leadsEmail}`} className="text-chalk underline underline-offset-4">
            {business.leadsEmail}
          </a>
        </p>
      </CtaPanel>
    </>
  );
}
