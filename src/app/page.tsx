import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Hero } from "@/components/home/Hero";
import { Daybreak } from "@/components/home/Daybreak";
import { NationalRollout } from "@/components/home/NationalRollout";
import { IdeaToSpec } from "@/components/home/IdeaToSpec";
import { SolutionsGallery } from "@/components/home/SolutionsGallery";
import { MaterialsLight } from "@/components/home/MaterialsLight";
import { Process } from "@/components/home/Process";
import { People } from "@/components/home/People";
import { FaqTeaser } from "@/components/home/FaqTeaser";
import { FinalCta } from "@/components/home/FinalCta";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * Home — "Night & Daylight" (docs/CREATIVE_DIRECTION.md).
 * Night hero with the composer → dawn → daylight trust, national projects, the new way to order,
 * solutions, materials & light (night again), process, people, FAQ, final call.
 */
export default function HomePage() {
  return (
    <>
      <SiteHeader tone="night" adaptive />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <Daybreak />
        <NationalRollout />
        <section aria-labelledby="newway-title" className="bg-paper text-ink">
          <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-24 md:px-8 md:py-36 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.5fr)] lg:gap-20">
            <div className="lg:sticky lg:top-[calc(var(--header-h)+2.5rem)] lg:self-start">
              <p className="text-sm font-medium text-amber-deep">Magarit Studio</p>
              <h2 id="newway-title" className="mt-4 text-[clamp(2.4rem,1.6rem+2.6vw,4.25rem)] leading-[1.02] font-[820] tracking-[-0.035em]">
                דרך חדשה להזמין שילוט.
              </h2>
              <p className="mt-6 max-w-[30rem] text-lead text-iron">
                כותבים משפט אחד ומקבלים מפרט שאפשר לייצר: מידה, חומר, כיתוב וכמות, עם הדמיה.
              </p>
              <p className="mt-4 max-w-[30rem] leading-relaxed text-iron">
                מעדיפים בלי צ׳אט?{" "}
                <Link href="/contact" className="font-medium text-ink underline underline-offset-4">
                  השאירו פרטים
                </Link>{" "}
                ונחזור אליכם.
              </p>
            </div>
            <IdeaToSpec />
          </div>
        </section>
        <SolutionsGallery />
        <MaterialsLight />
        <Process />
        <People />
        <FaqTeaser />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
