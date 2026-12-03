import Link from "next/link";
import { Wordmark } from "./Wordmark";
import { MobileNav } from "./MobileNav";
import { DesktopNav } from "./DesktopNav";
import { HeaderTone } from "./HeaderTone";

/**
 * Minimal sticky header. `tone` is the server-rendered tone (`night` for pages that open on a dark hero).
 * `adaptive` adds a tiny client island that keeps the tone in step with the section under the header.
 * Every tone-dependent style hangs off the header's own `data-theme`, so a tone change is one attribute
 * write and a 350ms colour transition (instant with reduced motion, via the global rule).
 */
export function SiteHeader({ tone = "day", adaptive = false }: { tone?: "day" | "night"; adaptive?: boolean }) {
  return (
    <header
      data-site-header
      data-theme={tone}
      className={
        "group/hdr sticky top-0 z-40 h-[var(--header-h)] border-b backdrop-blur-md backdrop-saturate-150 " +
        "transition-[background-color,border-color,color] duration-[350ms] ease-out " +
        "border-ink/10 bg-paper/85 text-ink " +
        "data-[theme=night]:border-white/[.08] data-[theme=night]:bg-ink/[.92] data-[theme=night]:text-chalk"
      }
    >
      {adaptive ? <HeaderTone /> : null}
      <a href="#main" className="sr-only-focusable absolute start-4 top-3 z-50 rounded-sm bg-amber px-3 py-2 font-medium text-ink">
        דלג לתוכן הראשי
      </a>
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-5 sm:gap-6 md:px-8">
        <Link href="/" className="-my-2 shrink-0 py-2 text-lg">
          <Wordmark tone="current" />
          <span className="sr-only">, דף הבית</span>
        </Link>
        <DesktopNav />
        <div className="flex items-center gap-2 sm:gap-3">
          {/* The one action, at every width (on phones it is the only reachable CTA on catalog pages).
              The header is not mounted on the app surfaces (/studio, /project/*), so it never points at itself. */}
          <Link
            href="/studio"
            className={
              "inline-flex h-11 items-center gap-2 rounded-pill px-4 text-[0.875rem] font-medium whitespace-nowrap " +
              "transition-colors duration-[350ms] sm:h-10 sm:px-5 sm:text-[0.94rem] " +
              "bg-ink text-chalk hover:bg-graphite " +
              "group-data-[theme=night]/hdr:bg-chalk group-data-[theme=night]/hdr:text-ink group-data-[theme=night]/hdr:hover:bg-amber-soft"
            }
          >
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-amber shadow-[0_0_6px_var(--color-amber)] group-data-[theme=night]/hdr:bg-amber-deep group-data-[theme=night]/hdr:shadow-none"
            />
            התחילו פרויקט
          </Link>
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
