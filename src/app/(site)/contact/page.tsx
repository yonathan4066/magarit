import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpLeft, Building2, Mail, MapPin, Phone } from "lucide-react";
import { ContactForm } from "@/components/forms/ContactForm";
import { JsonLd } from "@/components/seo/JsonLd";
import { ORG_ID, abs, breadcrumbJsonLd, graph } from "@/lib/seo/jsonld";
import { business, nationalProjects } from "@/lib/site";

const DESCRIPTION = `צרו קשר עם ${business.legalName}: טלפון ${business.phone.display}, דוא״ל ${business.leadsEmail} או טופס קצר. ${business.experienceLabel} בתכנון, ייצור והתקנת שילוט לעסקים ולרשתות.`;

export const metadata: Metadata = {
  title: "צור קשר",
  description: DESCRIPTION,
  alternates: { canonical: "/contact" },
  openGraph: { title: `צור קשר | ${business.shortName}`, description: DESCRIPTION, url: "/contact" },
};

export default function ContactPage() {
  const chainClients = nationalProjects.map((p) => p.client).join(", ");
  return (
    <>
      <JsonLd
        data={graph(
          {
            "@type": "ContactPage",
            "@id": `${abs("/contact")}#webpage`,
            url: abs("/contact"),
            name: `צור קשר — ${business.shortName}`,
            description: DESCRIPTION,
            inLanguage: "he-IL",
            about: { "@id": ORG_ID },
            mainEntity: {
              "@id": ORG_ID,
              contactPoint: [{ "@type": "ContactPoint", contactType: "sales", telephone: business.phone.e164, email: business.leadsEmail, areaServed: "IL", availableLanguage: ["he"] }],
            },
          },
          breadcrumbJsonLd(
            [
              { name: "דף הבית", href: "/" },
              { name: "צור קשר", href: "/contact" },
            ],
            "/contact",
          ),
        )}
      />

      <section className="border-b border-line">
        <div className="mx-auto max-w-[1440px] px-5 pb-12 pt-14 md:px-8 md:pb-16 md:pt-20">
          <nav aria-label="פירורי לחם" className="text-sm text-iron">
            <ol className="flex gap-2">
              <li>
                <Link href="/" className="hover:text-ink">
                  דף הבית
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-ink">
                צור קשר
              </li>
            </ol>
          </nav>
          <p className="eyebrow mt-10 flex items-center gap-3 text-amber-deep">
            <span aria-hidden className="dim-tick inline-block h-2.5 w-10 border-t-0" style={{ backgroundImage: "linear-gradient(currentColor,currentColor)", backgroundSize: "100% 1px", backgroundPosition: "center", backgroundRepeat: "no-repeat" }} />
            צור קשר
          </p>
          <h1 className="mt-4 max-w-[14ch] text-h1 font-extrabold tracking-[-0.035em]">ספרו לנו מה צריך לשלט.</h1>
          <p className="mt-6 max-w-[56ch] text-lead text-iron">
            טלפון, מייל או טופס קצר — ונחזור אליכם. כל פנייה נקראת על ידי איש מקצוע מהצוות, לא על ידי מערכת אוטומטית.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-14 md:px-8 md:py-20 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-20">
        <section aria-labelledby="form-h" className="min-w-0">
          <h2 id="form-h" className="text-h3 font-extrabold tracking-tight">
            השאירו פרטים
          </h2>
          <p className="mt-2 text-iron">ממלאים פחות מדקה. אם יש לכם תמונה של החזית או לוגו — אפשר לצרף אותם בהמשך, או לבנות מפרט מלא בסטודיו.</p>
          <ContactForm className="mt-2" />
        </section>

        <aside aria-label="דרכי התקשרות נוספות" className="space-y-6">
          <div className="rounded-[var(--radius-lg)] border border-line bg-chalk p-6 md:p-7">
            <h2 className="text-lg font-extrabold">פרטים ישירים</h2>
            <ul className="mt-5 space-y-5">
              <li>
                <a href={`tel:${business.phone.e164}`} className="group flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink transition group-hover:border-ink">
                    <Phone aria-hidden className="size-[18px]" strokeWidth={1.5} />
                  </span>
                  <span>
                    <span className="block text-sm text-iron">טלפון</span>
                    <span className="num text-xl font-bold tracking-tight group-hover:underline group-hover:underline-offset-4">{business.phone.display}</span>
                  </span>
                </a>
              </li>
              <li>
                <a href={`mailto:${business.leadsEmail}`} className="group flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink transition group-hover:border-ink">
                    <Mail aria-hidden className="size-[18px]" strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm text-iron">דוא״ל</span>
                    <span className="block break-all text-lg font-bold group-hover:underline group-hover:underline-offset-4">{business.leadsEmail}</span>
                  </span>
                </a>
              </li>
              <li className="flex items-start gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink">
                  <MapPin aria-hidden className="size-[18px]" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block text-sm text-iron">כתובת</span>
                  <span className="block text-lg font-bold">{business.address.street}</span>
                  <span className="block text-sm text-iron">ביקור בתיאום מראש</span>
                </span>
              </li>
            </ul>
            <p className="mt-6 border-t border-line pt-4 text-sm text-iron">
              {business.legalName} · {business.companyId.label} <span className="num">{business.companyId.value}</span>
            </p>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-line bg-paper p-6 md:p-7">
            <h2 className="flex items-center gap-2 text-lg font-extrabold">
              <Building2 aria-hidden className="size-5" strokeWidth={1.5} />
              פרויקט רב-סניפי?
            </h2>
            <p className="mt-3 leading-relaxed text-iron">
              החלפנו שילוט בפריסה ארצית עבור {chainClients}. לרשתות, לגופים ציבוריים ולמנהלי רכש — ציינו בטופס כמה סניפים יש, ונחזור עם איש צוות שמלווה את הפרויקט מהסקר ועד ההתקנה.
            </p>
          </div>

          <Link href="/studio" className="group relative block overflow-hidden rounded-[var(--radius-lg)] bg-ink p-6 text-chalk md:p-7" data-theme="night">
            <span aria-hidden className="absolute end-6 top-6 size-2 rounded-full bg-amber shadow-[0_0_10px_var(--color-amber)]" />
            <span className="eyebrow text-aluminium">מעדיפים לתכנן לבד?</span>
            <span className="mt-3 block text-2xl font-extrabold tracking-tight">Magarit Studio</span>
            <span className="mt-2 block leading-relaxed text-mist">ספרו ליועץ השילוט (AI) מה אתם צריכים — וקבלו מפרט, הדמיה ובקשת הצעת מחיר בשיחה אחת. נציג אנושי בודק כל בקשה.</span>
            <span className="mt-5 inline-flex items-center gap-2 font-bold text-amber">
              פתיחת הסטודיו
              <ArrowUpLeft aria-hidden className="size-4 transition group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </Link>
        </aside>
      </div>
    </>
  );
}
