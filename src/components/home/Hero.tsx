import Link from "next/link";
import { HeroComposer } from "@/components/composer/HeroComposer";
import { business, clients } from "@/lib/site";
import { HeroLight } from "./HeroLight";
import s from "./Hero.module.css";

const SIGN = "השלט שלנו.";
/** The three names shown above the fold: the national-scale public bodies. */
const heroClients = [clients[1], clients[0], clients[2]];

export function Hero() {
  return (
    <section data-hero data-theme="night" aria-labelledby="hero-title" className={s.hero}>
      <div aria-hidden className={s.wall} />
      <HeroLight className={s.spot} />

      <div className="mx-auto flex min-h-[inherit] max-w-[1440px] flex-col items-center px-5 pt-7 pb-8 text-center md:px-8 md:pt-[clamp(2.5rem,7vh,5.5rem)] md:pb-12">
        <p className="flex items-center gap-2.5 text-[0.8125rem] font-medium tracking-[0.04em] text-mist md:text-sm">
          <span aria-hidden className={s.led} />
          <span>{business.shortName}</span>
          <span aria-hidden className="h-3 w-px bg-white/25" />
          <span>{business.experienceLabel}</span>
        </p>

        <h1 id="hero-title" className={`${s.title} mt-5 md:mt-7`}>
          <span className={s.idea}>
            הרעיון שלכם.
            <span aria-hidden className={s.caret} />
          </span>
          <span className={s.signRow}>
            <span className={s.sign} data-text={SIGN}>
              <span aria-hidden className={s.signHalo} />
              {SIGN}
              <span aria-hidden className={s.dim}>
                <span className={s.dimLabel} data-label="המחשה: אותיות תלת־ממד בתאורת LED" />
              </span>
            </span>
          </span>
        </h1>

        <p className="mt-12 max-w-[36rem] text-[1.0625rem] leading-relaxed text-mist md:mt-14 md:text-lead">
          ספרו במילים שלכם מה אתם צריכים, וקבלו אפיון מקצועי, הדמיה ובקשת הצעת מחיר בשיחה אחת. בלי הרשמה.
        </p>

        <HeroComposer tone="night" autoFocus className="mt-6 max-w-[46rem] text-start md:mt-8" />

        <div className="mt-auto flex w-full max-w-[46rem] flex-col items-center gap-4 pt-8 text-sm text-steel md:flex-row md:justify-between md:pt-10">
          <p>
            <span className="text-aluminium">בין לקוחותינו: </span>
            {heroClients.join(", ")}
          </p>
          <Link
            href="/signage"
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-white/15 px-5 text-chalk transition-colors hover:border-white/40 hover:bg-white/5"
          >
            גלו את פתרונות השילוט
            <span aria-hidden className="text-amber">←</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
