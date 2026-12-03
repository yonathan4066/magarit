// TEMPORARY — catalog art review page (deleted before handoff)
import { categories, products } from "@/lib/catalog";
import { ProductArt } from "@/components/content/ProductArt";
import { categoryArt, productArt } from "@/components/content/sign-style";
import { SignArt } from "@/components/visualizer/SignArt";

export const metadata = { robots: { index: false } };

export default function ArtPreview() {
  return (
    <div className="mx-auto max-w-[1600px] p-6">
      <h1 className="text-2xl font-bold">art preview</h1>
      <div className="mt-4 grid grid-cols-6 gap-3">
        {categories.map((c) => (
          <div key={c.id} data-cat={c.id}>
            <ProductArt art={categoryArt(c)} />
            <p className="text-xs">{c.id} {c.slug}</p>
          </div>
        ))}
        {(["channel-letters", "halo-letters", "flat-letters", "lightbox", "panel", "banner", "glass-spacers", "neon-flex", "parking-sign"] as const).map((s) => (
          <div key={s}>
            <SignArt style={s} lit className="block aspect-[16/10] w-full" />
            <p className="text-xs">default {s} lit</p>
          </div>
        ))}
        <div>
          <SignArt style={"unknown" as "panel"} lit className="block aspect-[16/10] w-full" />
          <p className="text-xs">unknown lit</p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-6 gap-3">
        {products.map((p) => {
          const a = productArt(p, categories.find((c) => c.id === p.categoryId)?.slug);
          return (
            <div key={p.id} data-p={p.id}>
              <ProductArt art={a} />
              <p className="text-[10px] leading-tight">{p.id} · {a.variant} · {a.style} · {a.lit ? "night" : "day"} · {a.wall}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
