import type { SignStyle } from "@/lib/agent/types";
import type { Category, Product } from "@/lib/catalog";
import type { ArtMode, ArtVariant, ArtWall, SignArtProps } from "@/components/visualizer/SignArt";

/**
 * Catalog art direction: which illustration (silhouette, wall, day/night, word on the sign) each
 * product and category gets. Words are generic nouns only — never a brand or business name (D-008).
 */
export type ArtSpec = Pick<SignArtProps, "style" | "lit" | "text" | "subtext" | "variant" | "wall" | "arrow" | "mode" | "seed" | "face">;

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

/** one distinct, representative illustration per category (hub list + category header) — never the same shot as the category's first items */
const CATEGORY_ART: Record<string, Omit<ArtSpec, "seed">> = {
  "illuminated-lightboxes": { style: "lightbox", text: "סלון", lit: true, wall: "stone" },
  "3d-letters-cnc": { style: "channel-letters", variant: "rooftop", text: "מאפייה", lit: true },
  "non-illuminated-outdoor": { style: "panel", variant: "fascia", text: "חנות", wall: "stone" },
  "interior-office-branding": { style: "glass-spacers", text: "קבלה", wall: "slats" },
  "large-format-banners": { style: "banner", text: "מבצע פתיחה", subtext: "בקרוב בסניף החדש", wall: "fence" },
  "large-format-stickers": { style: "panel", variant: "window", text: "מבצע", wall: "plaster" },
  "vehicle-branding": { style: "panel", variant: "vehicle", text: "משלוחים" },
  "wayfinding-parking-safety": { style: "lightbox", variant: "pylon", mode: "indoor", text: "כניסה" },
  "exhibitions-pos": { style: "banner", variant: "rollup", text: "תערוכה" },
  "engraving-plaques": { style: "panel", variant: "plaque", text: "חדר 204", mode: "steel", wall: "stone" },
  "national-rebranding": { style: "lightbox", variant: "row", text: "סניף", lit: true },
  "industry-solutions": { style: "channel-letters", variant: "canopy", text: "מסעדה", wall: "brick", face: "#1b1b1e" },
};

export function categoryArt(c: Pick<Category, "slug" | "id">): ArtSpec {
  const a = CATEGORY_ART[c.slug];
  return a ? { ...a, seed: c.id } : { style: categorySignStyle(c), seed: c.id };
}

type Rule = [test: RegExp, art: Omit<ArtSpec, "seed" | "lit"> & { night?: boolean; day?: boolean }];

/**
 * Keyword rules on the English name (reliable in the catalog), first match wins.
 * `night: true` forces a night shot, `day: true` a day shot; otherwise lit products alternate.
 */
const RULES: Rule[] = [
  // ── 1 · lightboxes
  [/Double-Sided Projecting Lightbox/i, { style: "lightbox", variant: "blade", text: "קפה" }],
  [/Single-Sided Acrylic Face/i, { style: "lightbox", text: "פרחים", wall: "brick" }],
  [/Flex-Face/i, { style: "lightbox", variant: "fascia", text: "מכולת", wall: "plaster", night: true }],
  [/Push-Through/i, { style: "lightbox", variant: "push-through", text: "ספרים", wall: "stone" }],
  [/Snap-Frame Lightbox/i, { style: "lightbox", variant: "slim-frame", text: "חדש", night: true }],
  [/Silicone Edge|SEG/i, { style: "lightbox", variant: "seg", text: "קולקציה" }],
  [/Contour/i, { style: "lightbox", variant: "contour", text: "גלידה", wall: "brick" }],
  [/Menu Board/i, { style: "lightbox", variant: "menu", text: "תפריט", wall: "brick" }],
  [/Fascia & Cladding/i, { style: "lightbox", variant: "fascia", text: "אופטיקה", wall: "stone" }],
  [/Display Case/i, { style: "lightbox", variant: "display-case", text: "הודעות", wall: "stone" }],
  [/Canopy/i, { style: "channel-letters", variant: "canopy", text: "מלון", wall: "stone" }],
  [/Pylon|Monument/i, { style: "lightbox", variant: "pylon", text: "קניון" }],
  [/Ceiling-Suspended Double-Sided Lightbox/i, { style: "lightbox", variant: "ceiling", text: "קופות" }],
  [/Freestanding Indoor Illuminated Totem/i, { style: "lightbox", variant: "pylon", mode: "indoor", text: "מידע" }],
  [/Rooftop Building/i, { style: "lightbox", variant: "rooftop", text: "תעשיות", night: true }],
  // ── 2 · letters
  [/Day & Night/i, { style: "channel-letters", variant: "split", text: "סושי", wall: "stone" }],
  [/Marquee/i, { style: "flat-letters", variant: "marquee", text: "קולנוע", wall: "brick", night: true }],
  [/Rooftop & High-Rise/i, { style: "channel-letters", variant: "rooftop", text: "מלון", night: true }],
  [/Front-Lit Channel/i, { style: "channel-letters", text: "פיצה", wall: "stone", night: true }],
  [/Halo-Lit Reverse/i, { style: "halo-letters", text: "סטודיו", wall: "stone", night: true }],
  [/Dual-Lit/i, { style: "channel-letters", text: "בוטיק", wall: "slats", face: "#1b1b1e" }],
  [/Full Acrylic Block/i, { style: "channel-letters", text: "גלידה", wall: "plaster", day: true }],
  [/Stainless Steel 3D/i, { style: "halo-letters", text: "גלריה", wall: "stone" }],
  [/CNC \/ Laser Cut Acrylic/i, { style: "flat-letters", text: "פרחים", wall: "plaster", face: "#7a3e22" }],
  [/Expanded PVC/i, { style: "flat-letters", text: "קפה", wall: "brick" }],
  [/Aluminum \/ Alucobond Letters/i, { style: "flat-letters", text: "סדנה", wall: "concrete", face: "#5f6269" }],
  [/Brass/i, { style: "halo-letters", variant: "plaque", mode: "brass", text: "יין", wall: "stone" }],
  [/Neon/i, { style: "neon-flex", text: "פתוח", wall: "brick", night: true }],
  [/Wood \/ MDF Letters/i, { style: "flat-letters", text: "יוגה", wall: "plaster", face: "#8f6a45" }],
  [/Laminated PVC/i, { style: "flat-letters", text: "קבלה", wall: "slats" }],
  [/Non-Illuminated Fabricated/i, { style: "flat-letters", text: "ספורט", wall: "stone" }],
  // ── 3 · non-illuminated outdoor
  [/Galvanized Sheet/i, { style: "panel", variant: "post-panel", text: "משתלה" }],
  [/Printed \/ Vinyl-Applied Alucobond/i, { style: "panel", text: "מספרה", wall: "brick" }],
  [/Two-Layer Aluminum/i, { style: "panel", variant: "plaque", mode: "steel", text: "ייעוץ", wall: "brick" }],
  [/Tray Sign/i, { style: "panel", variant: "fascia", text: "מכבסה", wall: "plaster" }],
  [/Solid Wood Sign/i, { style: "panel", variant: "plaque", mode: "brass", text: "צימר", wall: "stone" }],
  [/Corten/i, { style: "panel", variant: "post-panel", text: "יקב" }],
  [/Non-Illuminated Projecting Blade/i, { style: "panel", variant: "blade", text: "ספרים", wall: "brick" }],
  [/Post & Panel/i, { style: "panel", variant: "post-panel", text: "משרדים" }],
  [/Fence & Gate/i, { style: "panel", variant: "hoarding", text: "שער 2" }],
  [/HPL|Trespa/i, { style: "panel", text: "פארק", wall: "concrete" }],
  [/Coroplast/i, { style: "panel", variant: "post-panel", mode: "wire", text: "מבצע" }],
  [/Construction Site & Building Permit/i, { style: "panel", variant: "post-panel", mode: "permit", text: "אתר בנייה" }],
  [/Building Identification & Address/i, { style: "panel", variant: "plaque", mode: "black", text: "12", wall: "stone" }],
  [/Campus & Park Wayfinding Map/i, { style: "panel", variant: "pylon", text: "מפה" }],
  [/Gooseneck/i, { style: "panel", text: "מסעדה", wall: "brick", night: true }],
  // ── 4 · interior & office
  [/Standoff Glass/i, { style: "glass-spacers", text: "מזכירות", wall: "plaster" }],
  [/Standoff Clear \/ Frosted Acrylic/i, { style: "glass-spacers", text: "הנהלה", wall: "slats" }],
  [/Reception Wall Floating Logo/i, { style: "halo-letters", text: "ברוכים הבאים", wall: "plaster" }],
  [/Interchangeable Aluminum Office Door/i, { style: "panel", variant: "door", text: "חדר ישיבות" }],
  [/Vacant \/ Occupied/i, { style: "panel", variant: "door", mode: "vacant", text: "חדר 3" }],
  [/Multi-Tenant Lobby Directory/i, { style: "panel", variant: "menu", mode: "directory", text: "קומות" }],
  [/Room & Floor Numbering/i, { style: "panel", variant: "plaque", mode: "black", text: "קומה 3", wall: "plaster" }],
  [/Desktop & Reception Counter/i, { style: "panel", variant: "plaque", mode: "steel", text: "עמדה 4", wall: "slats" }],
  [/Interior Corridor Projecting Blade/i, { style: "panel", variant: "blade", text: "ארכיון", wall: "plaster" }],
  [/Framed Canvas/i, { style: "panel", variant: "frames", text: "" }],
  [/Face-Mount/i, { style: "panel", variant: "frames", mode: "facemount", text: "" }],
  [/Acoustic Felt/i, { style: "flat-letters", text: "שקט", wall: "slats" }],
  [/Magnetic Glass Whiteboard/i, { style: "panel", variant: "board", text: "שם העסק" }],
  [/Magnetic Dry-Erase Planning/i, { style: "panel", variant: "board", mode: "planner", text: "תכנון שבועי" }],
  [/Snap-Frame Poster/i, { style: "panel", variant: "slim-frame", text: "הודעות" }],
  [/Pictogram/i, { style: "panel", variant: "pictos" }],
  [/Ceiling-Suspended Hanging Interior/i, { style: "panel", variant: "ceiling", text: "מעליות" }],
  // ── 5 · banners & flags
  [/Large-Format Printed PVC Vinyl Banner/i, { style: "banner", text: "הנחות", subtext: "על כל הקולקציה", wall: "brick" }],
  [/Blockout/i, { style: "banner", variant: "post-panel", text: "אירוע", subtext: "הכניסה מכאן" }],
  [/Mesh Banner/i, { style: "banner", variant: "hoarding", mode: "mesh", text: "בקרוב" }],
  [/Wall-Mounted Tensioned Banner/i, { style: "banner", text: "קולקציה", subtext: "חדש בחנות", wall: "brick" }],
  [/Construction Fence Roll Banner/i, { style: "banner", variant: "hoarding", text: "בונים כאן" }],
  [/Fire-Retardant/i, { style: "banner", variant: "ceiling", text: "תערוכה" }],
  [/Fabric Event Banner/i, { style: "banner", variant: "rollup", text: "כנס" }],
  [/Speaker Mesh/i, { style: "banner", variant: "seg", text: "במה" }],
  [/Photo Paper/i, { style: "panel", variant: "slim-frame", text: "פוסטר" }],
  [/Backlit Film/i, { style: "lightbox", text: "קפה", wall: "stone", night: true }],
  [/Feather/i, { style: "banner", variant: "flag", text: "מבצע" }],
  [/Teardrop/i, { style: "banner", variant: "flag", mode: "teardrop", text: "פתוח" }],
  // ── 8 · wayfinding
  [/Standard Parking Sign/i, { style: "parking-sign", variant: "pole", text: "יציאה", arrow: "left" }],
  // ── 11 · chains & rebranding
  [/National Multi-Branch Rebranding/i, { style: "lightbox", variant: "row", text: "רשת", day: true }],
  [/Survey & Photomontage/i, { style: "panel", variant: "survey", text: "שם העסק" }],
  [/Column Cladding/i, { style: "panel", text: "P2", wall: "garage" }],
  [/Department & Category Signage/i, { style: "panel", variant: "ceiling", text: "ירקות" }],
  [/Checkout Lane/i, { style: "panel", variant: "pole", text: "קופה 3" }],
  [/Coming Soon/i, { style: "banner", variant: "hoarding", text: "בקרוב כאן" }],
  [/Shop-in-Shop/i, { style: "lightbox", variant: "canopy", text: "בוטיק", night: true }],
  [/Seasonal Retail Campaign/i, { style: "panel", variant: "window", text: "סוף עונה" }],
  [/LED Retrofit/i, { style: "lightbox", variant: "retrofit", text: "שם העסק", night: true }],
  [/Opening Hours/i, { style: "panel", variant: "menu", mode: "hours", text: "שעות פתיחה" }],
  [/Parcel Locker/i, { style: "panel", variant: "lockers", text: "איסוף חבילות" }],
  [/EV Fast-Charging/i, { style: "lightbox", variant: "pylon", text: "טעינה", night: true }],
  [/Gondola/i, { style: "panel", variant: "slim-frame", text: "מבצע" }],
  [/Mall Kiosk/i, { style: "lightbox", variant: "ceiling", text: "קפה", night: true }],
  [/Loading Dock/i, { style: "panel", variant: "plaque", mode: "black", text: "רציף 3", wall: "garage" }],
  [/Bank, Post Office/i, { style: "lightbox", variant: "blade", text: "שירות", wall: "stone" }],
  [/Removal, Disposal/i, { style: "panel", variant: "survey", mode: "removal", text: "" }],
  [/Turnkey New Branch/i, { style: "lightbox", variant: "fascia", text: "סניף חדש", wall: "brick", night: true }],
  // ── 12 · by industry
  [/Retail Storefront Main/i, { style: "lightbox", variant: "fascia", text: "חנות", wall: "plaster", night: true }],
  [/Medical Clinic/i, { style: "glass-spacers", text: "מרפאה", wall: "plaster" }],
  [/Law Firm/i, { style: "panel", variant: "plaque", mode: "steel", text: "עורכי דין", wall: "slats" }],
  [/Restaurant, Cafe/i, { style: "channel-letters", text: "מסעדה", wall: "brick", night: true }],
  [/Hair Salon/i, { style: "panel", variant: "blade", text: "מספרה", wall: "stone" }],
  [/Gym, Pilates/i, { style: "channel-letters", text: "כושר", wall: "concrete", face: "#3a3a40" }],
  [/Hi-Tech/i, { style: "halo-letters", text: "צוות", wall: "slats", night: true }],
  [/For Sale \/ For Rent/i, { style: "panel", variant: "post-panel", mode: "wire", text: "למכירה" }],
  [/Real Estate Agency Window/i, { style: "panel", variant: "window", text: "נדל״ן" }],
  [/School, Kindergarten/i, { style: "panel", variant: "post-panel", text: "בית ספר" }],
  [/Hotel, Boutique/i, { style: "lightbox", variant: "pylon", text: "מלון" }],
  [/Residential Building/i, { style: "panel", variant: "plaque", mode: "steel", text: "בניין 18", wall: "stone" }],
  [/Auto Garage/i, { style: "lightbox", variant: "fascia", text: "מוסך", wall: "concrete" }],
  [/Pharmacy, Optician/i, { style: "lightbox", variant: "blade", text: "פארם", night: true }],
  [/Bakery, Patisserie/i, { style: "channel-letters", text: "מאפייה", wall: "plaster", face: "#1b1b1e" }],
  [/Fashion, Footwear/i, { style: "halo-letters", text: "אופנה", wall: "stone", night: true }],
  [/Kibbutz, Moshav/i, { style: "panel", variant: "post-panel", text: "ברוכים הבאים" }],
  [/Winery, Farm/i, { style: "panel", variant: "blade", text: "יקב", wall: "stone" }],
  [/Synagogue/i, { style: "panel", variant: "plaque", mode: "brass", text: "בית כנסת", wall: "stone" }],
  [/Factory, Industrial/i, { style: "channel-letters", variant: "rooftop", text: "מפעל" }],
  [/Sales Office/i, { style: "banner", variant: "hoarding", text: "דירות למכירה" }],
  [/Corporate Conference/i, { style: "banner", variant: "rollup", text: "כנס" }],
  [/Licensing Compliance/i, { style: "panel", variant: "pictos", mode: "compliance" }],
  [/Open During Renovations/i, { style: "banner", text: "פתוחים כרגיל", subtext: "סליחה על הרעש", wall: "fence" }],
  [/Event Directional & Welcome/i, { style: "panel", variant: "easel", text: "ברוכים הבאים" }],
  [/Tow-Away/i, { style: "parking-sign", variant: "pole", text: "חניה לדיירים", subtext: "רכב זר ייגרר" }],
  [/Quiet Zone/i, { style: "panel", variant: "plaque", mode: "black", text: "אזור שקט", wall: "plaster" }],
  [/QR Code/i, { style: "panel", variant: "qr", text: "סרקו" }],
  [/Upper-Floor & Street-Level Window/i, { style: "panel", variant: "window", text: "סטודיו" }],
  [/Home Entrance/i, { style: "panel", variant: "plaque", mode: "black", text: "ברוכים הבאים", wall: "stone" }],
  [/Health Fund & Medical Center Wayfinding/i, { style: "panel", variant: "menu", mode: "directory", text: "מרפאות" }],
  [/Architectural Signage Consulting/i, { style: "panel", variant: "survey", text: "שם העסק" }],
];

/** variants that only make sense by day (unlit objects) */
const DAY_ONLY = new Set<ArtVariant>(["vehicle", "flag", "hoarding", "pictos", "frames", "board", "easel", "post-panel", "window", "door", "survey", "qr", "split"]);
const OUTDOOR_WALLS: ArtWall[] = ["stone", "brick", "plaster"];
const INDOOR_WALLS: ArtWall[] = ["plaster", "slats"];

/** illustration for a product: silhouette by keywords, deterministic variety by id */
export function productArt(p: Pick<Product, "id" | "nameEn" | "nameHe" | "categoryId" | "lighting" | "environment">, categorySlug = ""): ArtSpec {
  const rule = RULES.find(([re]) => re.test(p.nameEn))?.[1];
  const base: Omit<ArtSpec, "seed" | "lit"> & { night?: boolean; day?: boolean } = rule ?? {
    style: productSignStyle(p, categorySlug),
  };
  const { night, day, ...art } = base;
  const variant = art.variant ?? "wall";
  // lit products: night shot, except every third one by day — neighbouring cards differ
  const lit = DAY_ONLY.has(variant) || day ? false : night ? true : p.lighting === "lit" && p.id % 3 !== 0;
  const walls = p.environment === "indoor" ? INDOOR_WALLS : OUTDOOR_WALLS;
  return {
    ...art,
    variant,
    wall: art.wall ?? walls[p.id % walls.length],
    lit,
    seed: p.id,
  };
}

/** מיפוי מוצר ← סגנון איור, לפי קטגוריה ומאפייני המוצר (שם/תאורה). */
export function productSignStyle(p: Pick<Product, "nameHe" | "categoryId" | "lighting">, categorySlug: string): SignStyle {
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

export type { ArtMode, ArtVariant, ArtWall };
