import Link from "next/link";
import { business } from "@/lib/site";
import { GlassNameplate } from "./GlassNameplate";

/** About teaser — the person behind the company, presented as an etched glass nameplate (no invented bio). */
export function People() {
  return (
    <section aria-labelledby="people-title" className="bg-paper text-ink">
      <div className="mx-auto grid max-w-[1440px] items-center gap-14 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-24">
        <div className="order-2 lg:order-1">
          <p className="text-sm font-medium text-amber-deep">האנשים שמאחורי השלטים</p>
          <h2 id="people-title" className="mt-4 text-h2 font-[820] tracking-[-0.03em]">
            יש מי שעומד מאחורי כל מפרט.
          </h2>
          <p className="mt-6 max-w-[34rem] text-lead text-iron">
            {business.shortName} בהובלת {business.leader.name}, {business.experienceLabel} בתכנון, ייצור והתקנת שילוט.
            Magarit Studio הוא דרך חדשה להתחיל לעבוד איתנו. ההחלטות המקצועיות נשארות בידי אנשים.
          </p>
          <Link href="/about" className="mt-8 inline-flex min-h-12 items-center rounded-pill border border-ink/20 px-6 font-medium transition-colors hover:border-ink/50">
            על החברה
          </Link>
        </div>

        {/* nameplate: sandblasted glass on stainless stand-offs, rendered live (lazy WebGL over a CSS still) */}
        <figure className="order-1 mx-auto w-full max-w-[38rem] lg:order-2" aria-label={`${business.leader.name}, ${business.leader.role}`}>
          <GlassNameplate name={business.leader.name} role={`${business.leader.role}, ${business.shortName}`} />
          <figcaption className="mt-4 text-center text-xs text-[#6b6e75]">המחשה: שלט זכוכית בחריטת חול על ספייסרים מנירוסטה</figcaption>
        </figure>
      </div>
    </section>
  );
}
