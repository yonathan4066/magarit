import Link from "next/link";
import { nav } from "@/lib/site";
import { Wordmark } from "./Wordmark";
import { MobileNav } from "./MobileNav";

/** Minimal sticky header. `tone="night"` for pages that open on a dark hero. */
export function SiteHeader({ tone = "day" }: { tone?: "day" | "night" }) {
  const night = tone === "night";
  return (
    <header
      data-site-header
      className={
        "sticky top-0 z-40 h-[var(--header-h)] border-b backdrop-blur-md " +
        (night ? "bg-ink/[.92] border-white/[.08] text-chalk" : "bg-paper/80 border-ink/10 text-ink")
      }
    >
      <a href="#main" className="sr-only-focusable absolute start-4 top-3 z-50 rounded-sm bg-amber px-3 py-2 text-ink">
        דלג לתוכן הראשי
      </a>
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-6 px-5 md:px-8">
        <Link href="/" className="text-lg" aria-label="מאגרית מימד — דף הבית">
          <Wordmark tone={night ? "light" : "dark"} />
        </Link>
        <nav aria-label="ניווט ראשי" className="hidden lg:block">
          <ul className="flex items-center gap-7 text-[0.94rem]">
            {nav.slice(1).map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="opacity-80 transition-opacity hover:opacity-100">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-3">
          <Link
            href="/studio"
            className={
              "hidden sm:inline-flex h-10 items-center gap-2 rounded-pill px-5 text-[0.94rem] font-medium transition-colors " +
              (night ? "bg-chalk text-ink hover:bg-amber" : "bg-ink text-chalk hover:bg-graphite")
            }
          >
            <span aria-hidden className="size-1.5 rounded-full bg-amber" />
            התחילו פרויקט
          </Link>
          <MobileNav night={night} />
        </div>
      </div>
    </header>
  );
}
