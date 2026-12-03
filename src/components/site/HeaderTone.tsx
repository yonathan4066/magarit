"use client";
import { useEffect } from "react";

/**
 * Lets the header follow the section beneath it: night over `[data-theme="night"]` zones, day elsewhere.
 * One IntersectionObserver whose root is a 1px line at the header's bottom edge (the viewport inset by the
 * header height); the only DOM write is the header's own `data-theme`, every colour change is CSS.
 * Renders nothing, so the header itself stays server-rendered.
 */
export function HeaderTone() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const zones = document.querySelectorAll('main [data-theme="night"], [data-site-footer][data-theme="night"]');
    if (!header || !zones.length || !("IntersectionObserver" in window)) return;

    const under = new Set<Element>();
    let io: IntersectionObserver | undefined;
    let raf = 0;
    const observe = () => {
      io?.disconnect();
      under.clear();
      const h = header.offsetHeight;
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) under.add(e.target);
            else under.delete(e.target);
          }
          header.dataset.theme = under.size ? "night" : "day";
        },
        { rootMargin: `${-h}px 0px ${h + 1 - window.innerHeight}px 0px` },
      );
      zones.forEach((z) => io?.observe(z));
    };
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(observe);
    };

    observe();
    window.addEventListener("resize", onResize);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return null;
}
