import Link from "next/link";
import { business, nav } from "@/lib/site";
import { Wordmark } from "./Wordmark";
import { ConsentSettingsLink } from "@/components/consent/ConsentSettingsLink";

const legal = [
  { href: "/faq", label: "שאלות נפוצות" },
  { href: "/accessibility", label: "הצהרת נגישות" },
  { href: "/privacy", label: "מדיניות פרטיות" },
  { href: "/terms", label: "תנאי שימוש" },
  { href: "/ai-transparency", label: "שקיפות AI" },
];

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer data-site-footer data-theme="night" className="border-t border-white/[.08] bg-ink text-mist">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 pt-16 pb-12 md:grid-cols-2 md:px-8 md:pt-20 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
        <div className="space-y-5">
          <Link href="/" className="inline-block">
            <Wordmark tone="light" className="text-[1.9rem]" />
          <span className="sr-only">, דף הבית</span>
          </Link>
          <p className="max-w-[22rem] leading-relaxed">
            {business.tagline}. {business.experienceLabel}, מהשלט הבודד ועד פרויקטים בפריסה ארצית.
          </p>
        </div>

        <nav aria-label="ניווט תחתון">
          <h2 className="mb-4 text-sm font-medium text-steel">האתר</h2>
          <ul className="space-y-1">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="inline-flex min-h-9 items-center transition-colors hover:text-chalk">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="מידע">
          <h2 className="mb-4 text-sm font-medium text-steel">מידע</h2>
          <ul className="space-y-1">
            {legal.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="inline-flex min-h-9 items-center transition-colors hover:text-chalk">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <ConsentSettingsLink className="inline-flex min-h-9 cursor-pointer items-center text-start transition-colors hover:text-chalk" />
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="mb-4 text-sm font-medium text-steel">יצירת קשר</h2>
          <address className="space-y-1 not-italic">
            <a href={`tel:${business.phone.e164}`} className="flex min-h-9 items-center text-lg font-semibold text-chalk transition-colors hover:text-amber-soft">
              <span className="num">{business.phone.display}</span>
            </a>
            <a href={`mailto:${business.leadsEmail}`} className="flex min-h-9 items-center transition-colors hover:text-chalk">
              {business.leadsEmail}
            </a>
            <p className="flex min-h-9 items-center">{business.address.street}</p>
          </address>
          <Link
            href="/contact"
            className="mt-5 inline-flex min-h-11 items-center rounded-pill border border-white/15 px-5 text-chalk transition-colors hover:border-white/40"
          >
            לטופס יצירת קשר
          </Link>
        </div>
      </div>

      <div className="border-t border-white/[.08]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-5 py-6 text-[0.8125rem] text-steel md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            © <span className="num">{year}</span> {business.legalName}. {business.companyId.label}{" "}
            <span className="num">{business.companyId.value}</span>
          </p>
          <p>הדמיות באתר הן המחשה רעיונית בלבד ואינן התחייבות לתוצאה סופית.</p>
        </div>
      </div>
    </footer>
  );
}
