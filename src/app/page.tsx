import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Hero } from "@/components/home/Hero";

export default function HomePage() {
  return (
    <>
      <SiteHeader tone="night" />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
      </main>
      <SiteFooter />
    </>
  );
}
