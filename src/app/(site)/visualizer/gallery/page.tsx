import type { Metadata } from "next";
import { SignArt } from "@/components/visualizer/SignArt";
import type { SignStyle } from "@/lib/agent/types";

export const metadata: Metadata = { title: "גלריית איורי שלטים (QA)", robots: { index: false, follow: false } };

const STYLES: SignStyle[] = ["channel-letters", "halo-letters", "flat-letters", "lightbox", "panel", "banner", "glass-spacers", "neon-flex", "parking-sign"];

export default function Page() {
  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-6 sm:grid-cols-3">
      {STYLES.flatMap((s) =>
        [false, true].map((lit) => (
          <figure key={s + lit} className="overflow-hidden rounded-md border border-line bg-chalk">
            <SignArt style={s} lit={lit} title={s} className="block aspect-[16/10] w-full" />
            <figcaption className="p-2 text-xs">{s} {lit ? "lit" : "day"}</figcaption>
          </figure>
        )),
      )}
    </div>
  );
}
