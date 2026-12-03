import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, graph, organizationJsonLd, webPageJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { business, clients, notServices, services } from "@/lib/site";
import { PageHeader } from "@/components/content/PageHeader";
import { CtaPanel } from "@/components/content/CtaPanel";
import { DimLine } from "@/components/content/DimLine";
import { wrap } from "@/components/content/ui";

const PATH = "/about";
const DESC = `${business.legalName} — ${business.tagline}. ${business.leader.name} מוביל את החברה, עם ${business.experienceLabel} בענף. כך אנחנו עובדים, מה אנחנו עושים, מה לא — ואיך עוזר ה־AI עובד לצד מומחים.`;

export const metadata: Metadata = pageMetadata({ title: `על ${business.shortName} — ${business.leader.name} ו־${business.experienceLabel} בשילוט`, description: DESC, path: PATH });

const capabilities = [
  {
    n: "01",
    title: "תכנון",
    text: "סקיצה גרפית והדמיה נשלחות לאישור הלקוח לפני תחילת הייצור. בתכנון נקבעים חומר, תאורה, מידות ואופן ההתקנה — לפי המקום ולא לפי תבנית.",
  },
  {
    n: "02",
    title: "ייצור",
    text: "אלומיניום צבוע בתנור, פרספקס, נירוסטה, פליז, אלוקובונד ופלקס; תאורת LED מוגנת מים וחיווט מסודר. ייצור בודד וייצור סדרתי לרשתות.",
  },
  {
    n: "03",
    title: "התקנה",
    text: "התקנה בגובה במנוף סל על ידי מתקינים מוסמכים לעבודה בגובה, ועיגון לפי סוג הקיר. כשהפרויקט מחייב — מדידה בשטח לפני הייצור.",
  },
];

export default function AboutPage() {
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "החברה", href: PATH },
  ];
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { "@context": _ctx, ...org } = organizationJsonLd();
  return (
    <>
      <JsonLd
        data={graph(
          websiteJsonLd(),
          breadcrumbJsonLd(crumbs, PATH),
          { ...webPageJsonLd({ path: PATH, name: `על ${business.shortName}`, description: DESC, type: "AboutPage" }), mainEntity: { "@id": org["@id"] } },
          {
            ...org,
            contactPoint: [{ "@type": "ContactPoint", contactType: "customer service", telephone: business.phone.e164, email: business.leadsEmail, availableLanguage: ["he"] }],
          },
        )}
      />
      <PageHeader
        crumbs={crumbs}
        eyebrow="החברה"
        title="מי עומד מאחורי השלטים"
        lead={`${business.legalName}. ${business.tagline}. ${business.leader.name} מוביל את החברה, עם ${business.experienceLabel} בענף.`}
        aside={
          <div className="border-t-2 border-ink pt-4 text-start">
            <p className="num font-serif text-[clamp(4.5rem,3rem+6vw,8rem)] font-medium leading-[0.9] tracking-[-0.03em]">30+</p>
            <p className="mt-2 text-graphite/80">שנות ניסיון בתכנון, ייצור והתקנת שילוט</p>
          </div>
        }
        dim={<>תכנון · ייצור · התקנה</>}
      />

      <section aria-labelledby="gadi-h" className="border-b border-ink/10">
        <div className={`${wrap} grid gap-8 py-12 md:grid-cols-12 md:py-20`}>
          <h2 id="gadi-h" className="eyebrow text-steel md:col-span-3">
            מי מוביל
          </h2>
          <div className="space-y-5 md:col-span-8">
            <p className="text-h3 font-bold leading-[1.2] tracking-[-0.02em]">{business.leader.name} — {business.leader.role}</p>
            <p className="max-w-[62ch] text-lead leading-[1.75] text-graphite">
              {business.leader.name} עומד בראש {business.legalName}, שעוסקת בשילוט לעסקים בודדים ובפרויקטים של החלפת שילוט ארצית לרשתות.</p>
            <p className="max-w-[62ch] leading-[1.8] text-graphite/85">
              לפרויקט רב־סניפי — פנו ישירות לגדי. ראו את <Link href="/projects" className="underline underline-offset-4 hover:text-amber-deep">הפרויקטים הארציים</Link>.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="cap-h" className="border-b border-ink/10 bg-chalk">
        <div className={`${wrap} py-12 md:py-20`}>
          <h2 id="cap-h" className="text-h2 font-[850] tracking-[-0.03em]">
            שלושה שלבים, צוות אחד
          </h2>
          <ol className="mt-10 grid gap-8 border-t-2 border-ink pt-8 md:grid-cols-3">
            {capabilities.map((c) => (
              <li key={c.n}>
                <span aria-hidden className="num font-serif text-[2.2rem] leading-none text-amber-deep">
                  {c.n}
                </span>
                <h3 className="mt-3 text-[1.4rem] font-bold">{c.title}</h3>
                <p className="mt-2 leading-[1.75] text-graphite/90">{c.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 max-w-[62ch] text-[0.9rem] text-graphite/70">התיאור מבוסס על המפרט שבהצעת מחיר לדוגמה של החברה; כל פרויקט נקבע בהצעה משלו.</p>
        </div>
      </section>

      <section aria-labelledby="what-h" className="border-b border-ink/10">
        <div className={`${wrap} grid gap-12 py-12 md:grid-cols-2 md:py-20`}>
          <div>
            <h2 id="what-h" className="text-h3 font-bold tracking-[-0.015em]">
              מה אנחנו עושים
            </h2>
            <ul className="mt-6 border-t-2 border-ink">
              {services.map((s) => (
                <li key={s} className="border-b border-ink/12 py-3 text-[1.02rem]">
                  {s}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[0.9rem]">
              <Link href="/signage" className="text-amber-deep underline underline-offset-4 hover:text-ink">
                לכל הקטלוג
              </Link>
            </p>
          </div>
          <div>
            <h2 className="text-h3 font-bold tracking-[-0.015em]">מה אנחנו לא עושים</h2>
            <ul className="mt-6 border-t-2 border-ink">
              {notServices.map((s) => (
                <li key={s} className="border-b border-ink/12 py-3 text-[1.02rem]">
                  {s}
                </li>
              ))}
            </ul>
            <p className="mt-5 max-w-[48ch] leading-relaxed text-graphite/80">אם זו הבקשה, נאמר זאת מיד ונפנה אתכם הלאה — עדיף שתדעו מההתחלה.</p>
            <h2 className="mt-12 text-h3 font-bold tracking-[-0.015em]">עבדנו עם</h2>
            <p className="mt-4 text-[1.05rem] leading-[1.9] text-graphite">{clients.join(" · ")}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="ai-h" className="border-b border-ink/10 bg-chalk">
        <div className={`${wrap} py-12 md:py-20`}>
          <div className="max-w-[62ch]">
            <h2 id="ai-h" className="text-h2 font-[850] leading-[1.05] tracking-[-0.03em]">
              עוזר AI, ומומחים שבודקים אותו
            </h2>
            <p className="mt-5 text-lead leading-[1.7] text-graphite/90">
              ב־Magarit Studio מנהל את השיחה עוזר AI, והוא מציג את עצמו ככזה. הוא מאיץ את מה שלוקח זמן — שאלות מפרט, חלופות, סיכום והדמיה — אבל הוא לא מחליף את מי שמייצר ומתקין.
            </p>
          </div>
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            <div className="border-t-2 border-ink pt-5">
              <h3 className="text-[1.2rem] font-bold">מה עושה ה־AI</h3>
              <ul className="mt-3 space-y-2 leading-relaxed text-graphite/90">
                <li>שואל את שאלות המפרט של המוצר שבחרתם</li>
                <li>מציע חלופות לפי הקטלוג שלנו</li>
                <li>מכין סיכום פרויקט והדמיה רעיונית</li>
                <li>לא ממציא מחירים ולא נותן הבטחות</li>
              </ul>
            </div>
            <div className="border-t-2 border-ink pt-5">
              <h3 className="text-[1.2rem] font-bold">מה עושה הצוות</h3>
              <ul className="mt-3 space-y-2 leading-relaxed text-graphite/90">
                <li>בודק כל מפרט לפני ייצור</li>
                <li>מכין הצעת מחיר ומתאם מדידה בשטח</li>
                <li>שולח סקיצה והדמיה לאישור הלקוח לפני ייצור</li>
                <li>מייצר ומתקין</li>
              </ul>
            </div>
          </div>
          <p className="mt-8 text-[0.95rem]">
            לפרטים: <Link href="/ai-transparency" className="underline underline-offset-4 hover:text-amber-deep">שקיפות AI</Link> · <Link href="/faq" className="underline underline-offset-4 hover:text-amber-deep">שאלות נפוצות</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="spec-h" className="border-b border-ink/10">
        <div className={`${wrap} grid gap-8 py-12 md:grid-cols-12 md:py-20`}>
          <div className="md:col-span-4">
            <h2 id="spec-h" className="text-h3 font-bold tracking-[-0.015em]">
              איך נראה מפרט של שלט מואר אצלנו
            </h2>
            <p className="mt-3 text-[0.9rem] text-graphite/70">מתוך הצעת מחיר לדוגמה. פרטים משתנים בכל פרויקט.</p>
          </div>
          <dl className="border-t-2 border-ink md:col-span-8">
            {[
              ["אותיות תלת־ממד לחוץ", "דפנות אלומיניום 0.8–1 מ״מ צבועות בתנור, חזית פרספקס חלבי 3–5 מ״מ, לדי חוץ IP65"],
              ["ספק כוח", "12V בהגנת IP67, בקופסה אטומה, עם שעון שבת או פוטוצל"],
              ["חיבור לקיר", "רייל אלומיניום או פלדה מגולוונת, דיבלים כימיים"],
              ["תאורת הילה לפנים", "אקריליק או אלומיניום מוברש 3–5 ס״מ, גב פרספקס חלבי, ספייסרים 2–4 ס״מ, חיווט נסתר"],
              ["התקנה", "במנוף סל על ידי מתקינים מוסמכים לעבודה בגובה"],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-x-8 gap-y-1 border-b border-ink/12 py-4 md:grid-cols-[11rem_1fr]">
                <dt className="font-semibold">{k}</dt>
                <dd className="leading-relaxed text-graphite/90">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="contact-h">
        <div className={`${wrap} grid gap-8 py-12 md:grid-cols-12 md:py-20`}>
          <h2 id="contact-h" className="eyebrow text-steel md:col-span-3">
            פרטי החברה
          </h2>
          <address className="space-y-2 not-italic leading-relaxed md:col-span-8">
            <p className="text-h3 font-bold">{business.legalName}</p>
            <p>
              טלפון: <a href={`tel:${business.phone.e164}`} className="num underline underline-offset-4 hover:text-amber-deep">{business.phone.display}</a>
            </p>
            <p>
              דוא״ל: <a href={`mailto:${business.leadsEmail}`} className="underline underline-offset-4 hover:text-amber-deep">{business.leadsEmail}</a>
            </p>
            <p>כתובת: {business.address.street}</p>
            <p>
              {business.companyId.label}: <span className="num">{business.companyId.value}</span>
            </p>
          </address>
        </div>
        <div className={wrap}>
          <DimLine className="mb-12">{business.legalName}</DimLine>
        </div>
      </section>

      <CtaPanel
        title="נתחיל משיחה"
        text="תארו מה אתם צריכים, או פנו אלינו ישירות. כל מפרט נבדק על ידי הצוות לפני ייצור."
        primary={{ href: "/studio", label: "התחילו ב־Magarit Studio" }}
        secondary={{ href: "/contact", label: "צרו קשר" }}
      />
    </>
  );
}
