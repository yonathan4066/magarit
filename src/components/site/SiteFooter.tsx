import Link from "next/link";
import { business, nav } from "@/lib/site";
import { Wordmark } from "./Wordmark";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer data-site-footer className="bg-ink text-mist">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-16 md:grid-cols-[1.4fr_1fr_1fr] md:px-8">
        <div className="space-y-5">
          <Wordmark tone="light" className="text-2xl" />
          <p className="max-w-sm leading-relaxed">
            {business.legalName}. {business.tagline} — {business.experienceLabel}.
          </p>
          <address className="not-italic leading-relaxed">
            <a href={`mailto:${business.leadsEmail}`} className="block hover:text-chalk">
              {business.leadsEmail}
            </a>
            <a href={`tel:${business.phone.e164}`} className="num block hover:text-chalk">
              {business.phone.display}
            </a>
            <span className="block">{business.address.street}</span>
          </address>
        </div>
        <nav aria-label="ניווט תחתון">
          <h2 className="eyebrow mb-4 text-steel">האתר</h2>
          <ul className="space-y-2.5">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="hover:text-chalk">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/faq" className="hover:text-chalk">שאלות נפוצות</Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="מידע משפטי">
          <h2 className="eyebrow mb-4 text-steel">מידע</h2>
          <ul className="space-y-2.5">
            <li><Link href="/accessibility" className="hover:text-chalk">הצהרת נגישות</Link></li>
            <li><Link href="/privacy" className="hover:text-chalk">מדיניות פרטיות</Link></li>
            <li><Link href="/terms" className="hover:text-chalk">תנאי שימוש</Link></li>
            <li><Link href="/ai-transparency" className="hover:text-chalk">שקיפות AI</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-steel md:px-8">
          <p>© {year} {business.legalName}. {business.companyId.label} <span className="num">{business.companyId.value}</span></p>
          <p>הדמיות באתר הן המחשה רעיונית בלבד ואינן התחייבות לתוצאה סופית.</p>
        </div>
      </div>
    </footer>
  );
}
