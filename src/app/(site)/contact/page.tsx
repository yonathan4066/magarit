import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ContactForm } from "@/components/forms/ContactForm";
import { JsonLd } from "@/components/seo/JsonLd";
import { ORG_ID, abs, breadcrumbJsonLd, graph } from "@/lib/seo/jsonld";
import { business, nationalProjects } from "@/lib/site";
import { pageMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/content/PageHeader";
import { btnPrimary, wrap } from "@/components/content/ui";

const PATH = "/contact";
const DESCRIPTION = `צרו קשר עם ${business.legalName}: טלפון ${business.phone.display}, דוא״ל ${business.leadsEmail} או טופס קצר. ${business.experienceLabel} בתכנון, ייצור והתקנת שילוט לעסקים ולרשתות.`;

// pageMetadata: OG/Twitter image + description clamped to 160 (a bare openGraph here dropped the og:image)
export const metadata: Metadata = pageMetadata({ title: "צור קשר", description: DESCRIPTION, path: PATH });

/** WhatsApp click-to-chat: the same wa.me pattern as the Studio hand-off links, with a neutral (non-Studio) opening line. */
const whatsappHref = `https://wa.me/${business.phone.e164.replace(/\D/g, "")}?text=${encodeURIComponent("שלום, אשמח לקבל פרטים על שילוט.")}`;

/** "דואר ישראל, בזק, פלאפון ושקם אלקטריק" */
function hebrewList(items: readonly string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ו${items[items.length - 1]}`;
}

const label = "text-[0.8125rem] text-steel";

export default function ContactPage() {
  const crumbs = [
    { name: "בית", href: "/" },
    { name: "צור קשר", href: PATH },
  ];
  const chainClients = hebrewList(nationalProjects.map((p) => p.client));
  return (
    <>
      <JsonLd
        data={graph(
          {
            "@type": "ContactPage",
            "@id": `${abs(PATH)}#webpage`,
            url: abs(PATH),
            name: `צור קשר — ${business.shortName}`,
            description: DESCRIPTION,
            inLanguage: "he-IL",
            about: { "@id": ORG_ID },
            mainEntity: {
              "@id": ORG_ID,
              contactPoint: [{ "@type": "ContactPoint", contactType: "sales", telephone: business.phone.e164, email: business.leadsEmail, areaServed: "IL", availableLanguage: ["he"] }],
            },
          },
          breadcrumbJsonLd(crumbs, PATH),
        )}
      />

      <PageHeader
        crumbs={crumbs}
        eyebrow="צור קשר"
        title="ספרו לנו מה צריך לשלט."
        lead="טלפון, מייל או טופס קצר — ונחזור אליכם. כל פנייה נקראת על ידי איש מקצוע מהצוות, לא על ידי מערכת אוטומטית."
        asideWide
        aside={
          <section aria-labelledby="direct-h" className="w-full max-w-[34rem] lg:ms-auto">
            <h2 id="direct-h" className="eyebrow mb-3 text-steel">
              קו ישיר
            </h2>
            {/* <768px: tap-to-call + WhatsApp side by side, above the form. ≥768px: label/value rows like a spec table. */}
            <ul className="grid grid-cols-2 border-t-2 border-ink md:grid-cols-1">
              <li className="border-b border-e border-ink/15 md:border-e-0">
                <a href={`tel:${business.phone.e164}`} className="group grid min-h-[4.5rem] content-center gap-1 py-3 pe-3 md:grid-cols-[7.5rem_1fr] md:items-baseline md:gap-4 md:py-4 md:pe-0">
                  <span className={label}>טלפון</span>
                  <span className="num justify-self-start text-[1.2rem] font-bold tracking-[-0.01em] group-hover:underline group-hover:underline-offset-4 md:text-[1.35rem]">{business.phone.display}</span>
                </a>
              </li>
              <li className="border-b border-ink/15">
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="group grid min-h-[4.5rem] content-center gap-1 py-3 ps-3 md:grid-cols-[7.5rem_1fr] md:items-baseline md:gap-4 md:py-4 md:ps-0">
                  <span className={label}>וואטסאפ</span>
                  <span className="inline-flex items-center gap-1.5 text-[1.05rem] font-bold group-hover:underline group-hover:underline-offset-4 md:text-[1.15rem]">
                    שלחו הודעה
                    <ArrowLeft aria-hidden className="size-4 text-amber-deep transition-transform group-hover:-translate-x-0.5" strokeWidth={1.75} />
                    <span className="sr-only">(נפתח בחלון חדש)</span>
                  </span>
                </a>
              </li>
              <li className="col-span-2 border-b border-ink/15 md:col-span-1">
                <a href={`mailto:${business.leadsEmail}`} className="group grid min-h-14 content-center gap-1 py-3 md:grid-cols-[7.5rem_1fr] md:items-baseline md:gap-4 md:py-4">
                  <span className={label}>דוא״ל</span>
                  <span className="break-all text-[1.05rem] font-semibold group-hover:underline group-hover:underline-offset-4">{business.leadsEmail}</span>
                </a>
              </li>
            </ul>
          </section>
        }
      />

      <div className={`${wrap} grid gap-14 py-12 md:py-20 lg:grid-cols-12 lg:gap-10`}>
        <section aria-labelledby="form-h" className="min-w-0 lg:col-span-7">
          <h2 id="form-h" className="text-h3 font-bold tracking-[-0.015em]">
            השאירו פרטים
          </h2>
          <p className="mt-2 max-w-[60ch] leading-relaxed text-iron">ממלאים פחות מדקה. אם יש לכם תמונה של החזית או לוגו — אפשר לצרף אותם בהמשך, או לבנות מפרט מלא בסטודיו.</p>
          <ContactForm className="mt-2" />
        </section>

        <aside aria-label="פרטים נוספים" className="space-y-12 lg:col-span-4 lg:col-start-9">
          <section aria-labelledby="company-h">
            <h2 id="company-h" className="eyebrow mb-3 text-steel">
              פרטי החברה
            </h2>
            <dl className="border-t-2 border-ink text-[0.94rem]">
              <div className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-ink/12 py-3.5">
                <dt className="text-steel">כתובת</dt>
                <dd className="leading-relaxed">
                  <span className="font-semibold">{business.address.street}</span>
                  <span className="mt-0.5 block text-[0.8125rem] text-steel">ביקור בתיאום מראש</span>
                </dd>
              </div>
              <div className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-ink/12 py-3.5">
                <dt className="text-steel">חברה</dt>
                <dd className="leading-relaxed">{business.legalName}</dd>
              </div>
              <div className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-ink/12 py-3.5">
                <dt className="text-steel">{business.companyId.label}</dt>
                <dd>
                  <span className="num">{business.companyId.value}</span>
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="chain-h" className="border-t-2 border-ink pt-5">
            <h2 id="chain-h" className="text-[1.25rem] font-bold tracking-[-0.01em]">
              פרויקט רב־סניפי?
            </h2>
            <p className="mt-3 leading-relaxed text-iron">
              החלפנו שילוט בפריסה ארצית עבור {chainClients}. לרשתות, לגופים ציבוריים ולמנהלי רכש — ציינו בטופס כמה סניפים יש, ונחזור עם איש צוות שמלווה את הפרויקט מהסקר ועד ההתקנה.
            </p>
            <Link href="/projects" className="mt-4 inline-flex items-center gap-1.5 text-[0.94rem] text-amber-deep underline underline-offset-[5px] hover:text-ink">
              הפרויקטים הארציים
              <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />
            </Link>
          </section>

          <section aria-labelledby="studio-h" data-theme="night" className="bg-ink p-7 text-chalk">
            <p className="flex items-center gap-2.5 text-[0.875rem] text-aluminium">
              <span aria-hidden className="size-2 rounded-full bg-amber shadow-[0_0_10px_var(--color-amber)]" />
              מעדיפים לתכנן לבד?
            </p>
            <h2 id="studio-h" className="mt-3 text-[1.5rem] font-[800] leading-tight tracking-[-0.02em]">
              {business.studioName}
            </h2>
            <p className="mt-3 text-[0.94rem] leading-relaxed text-mist/85">
              ספרו ליועץ השילוט (AI) מה אתם צריכים — וקבלו מפרט, הדמיה ובקשת הצעת מחיר בשיחה אחת. נציג אנושי בודק כל בקשה.
            </p>
            <Link href="/studio" className={`${btnPrimary} mt-6 w-full`}>
              פתיחת הסטודיו
              <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
