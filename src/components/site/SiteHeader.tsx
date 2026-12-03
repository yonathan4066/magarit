import Link from "next/link";
import { Wordmark } from "./Wordmark";
import { MobileNav } from "./MobileNav";
import { DesktopNav } from "./DesktopNav";

/** Minimal sticky header. `tone="night"` for pages that open on a dark hero. */
export function SiteHeader({ tone = "day" }: { tone?: "day" | "night" }) {
  const night = tone === "night";
  return (
    <header
      data-site-header
      data-theme={night ? "night" : undefined}
      className={
        "sticky top-0 z-40 h-[var(--header-h)] border-b backdrop-blur-md backdrop-saturate-150 " +
        (night ? "border-white/[.08] bg-ink/[.92] text-chalk" : "border-ink/10 bg-paper/85 text-ink")
      }
    >
      <a href="#main" className="sr-only-focusable absolute start-4 top-3 z-50 rounded-sm bg-amber px-3 py-2 font-medium text-ink">
        דלג לתוכן הראשי
      </a>
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-6 px-5 md:px-8">
        <Link href="/" className="-my-2 py-2 text-lg">
          <Wordmark tone={night ? "light" : "dark"} />
          <span className="sr-only">, דף הבית</span>
        </Link>
        <DesktopNav />
        <div className="flex items-center gap-3">
          <Link
            href="/studio"
            className={
              "hidden h-10 items-center gap-2 rounded-pill px-5 text-[0.94rem] font-medium transition-colors sm:inline-flex " +
              (night ? "bg-chalk text-ink hover:bg-amber-soft" : "bg-ink text-chalk hover:bg-graphite")
            }
          >
            <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_6px_var(--color-amber)]" />
            התחילו פרויקט
          </Link>
          <MobileNav night={night} />
        </div>
      </div>
    </header>
  );
}
