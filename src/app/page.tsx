import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

// PLACEHOLDER — owned by the Home/Brand agent. Replaced with the flagship experience.
export default function HomePage() {
  return (
    <>
      <SiteHeader tone="night" />
      <main id="main" tabIndex={-1} className="min-h-[80dvh] bg-ink text-chalk outline-none">
        <h1 className="p-10 text-h1 font-bold">הרעיון שלכם. השלט שלנו.</h1>
      </main>
      <SiteFooter />
    </>
  );
}
