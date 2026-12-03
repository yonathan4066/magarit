import type { SignStyle } from "@/lib/agent/types";
import type { Category, Product } from "@/lib/catalog";

/** מיפוי קטגוריה ← סגנון איור (SignArt). קטגוריות ללא פריטים מקבלות איור מייצג בלבד. */
const CATEGORY_STYLE: Record<string, SignStyle> = {
  "illuminated-lightboxes": "lightbox",
  "3d-letters-cnc": "channel-letters",
  "non-illuminated-outdoor": "panel",
  "interior-office-branding": "glass-spacers",
  "large-format-banners": "banner",
  "large-format-stickers": "glass-spacers",
  "vehicle-branding": "panel",
  "wayfinding-parking-safety": "parking-sign",
  "exhibitions-pos": "banner",
  "engraving-plaques": "flat-letters",
  "national-rebranding": "channel-letters",
  "industry-solutions": "lightbox",
};

export function categorySignStyle(c: Pick<Category, "slug">): SignStyle {
  return CATEGORY_STYLE[c.slug] ?? "panel";
}

/** מיפוי מוצר ← סגנון איור, לפי קטגוריה ומאפייני המוצר (שם/תאורה). */
export function productSignStyle(p: Product, categorySlug: string): SignStyle {
  const n = p.nameHe;
  switch (p.categoryId) {
    case 1:
      return "lightbox";
    case 2:
      if (/הילה|Halo/i.test(n)) return "halo-letters";
      if (/ניאון/.test(n)) return "neon-flex";
      if (p.lighting === "lit") return "channel-letters";
      return "flat-letters";
    case 3:
      return /אותיות/.test(n) ? "flat-letters" : "panel";
    case 4:
      return /זכוכית|פרספקס|ספייסר/.test(n) ? "glass-spacers" : "panel";
    case 5:
      return /ארגז|Backlit/i.test(n) ? "lightbox" : "banner";
    case 8:
      return "parking-sign";
    case 11:
    case 12:
      if (/חניון|חניה/.test(n)) return "parking-sign";
      if (p.lighting === "lit") return /אותיות/.test(n) ? "channel-letters" : "lightbox";
      return "panel";
    default:
      return categorySignStyle({ slug: categorySlug });
  }
}
