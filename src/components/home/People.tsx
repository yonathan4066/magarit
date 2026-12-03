import Link from "next/link";
import { business } from "@/lib/site";

/** About teaser — the person behind the company, presented as an engraved nameplate (no invented bio). */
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

        {/* nameplate: brushed aluminium on standoffs */}
        <figure className="order-1 lg:order-2" aria-label={`${business.leader.name}, ${business.leader.role}`}>
          <div className="relative mx-auto aspect-[1.75/1] w-full max-w-[34rem] rounded-[3px] bg-[linear-gradient(135deg,#e4e5e7_0%,#c3c6cb_42%,#eceef0_58%,#b6b9be_100%)] shadow-[0_1px_0_#fff_inset,0_-1px_0_rgb(0_0_0/.15)_inset,-18px_26px_40px_-18px_rgb(10_10_11/.45)]">
            <div aria-hidden className="absolute inset-0 rounded-[3px] bg-[repeating-linear-gradient(90deg,rgb(255_255_255/.12)_0_1px,transparent_1px_3px)]" />
            {[
              "top-[9%] start-[5.5%]",
              "top-[9%] end-[5.5%]",
              "bottom-[9%] start-[5.5%]",
              "bottom-[9%] end-[5.5%]",
            ].map((pos) => (
              <span
                key={pos}
                aria-hidden
                className={`absolute ${pos} size-[5.5%] rounded-full bg-[radial-gradient(circle_at_35%_30%,#fafafa,#9a9ea4_60%,#6b6f75)] shadow-[0_2px_3px_rgb(0_0_0/.35)]`}
              />
            ))}
            <div className="absolute inset-0 grid place-content-center text-center">
              <p className="font-serif text-[clamp(2rem,1.2rem+3vw,3.4rem)] leading-none font-[600] tracking-[-0.01em] text-[#2b2d31] [text-shadow:0_1px_0_rgb(255_255_255/.7),0_-1px_0_rgb(0_0_0/.25)]">
                {business.leader.name}
              </p>
              <p className="mt-3 text-sm tracking-[0.06em] text-[#4a4d53] [text-shadow:0_1px_0_rgb(255_255_255/.6)]">
                {business.leader.role}, {business.shortName}
              </p>
            </div>
          </div>
          <figcaption className="mt-4 text-center text-xs text-[#6b6e75]">המחשה: לוחית אלומיניום מוברש על ספייסרים</figcaption>
        </figure>
      </div>
    </section>
  );
}
