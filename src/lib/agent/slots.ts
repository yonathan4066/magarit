/**
 * Slot policy — which spec fields each journey/product needs, in what order, and the Generative-UI block that asks for each.
 * Required slots are derived from the curated journeys (C8–C10) and from each catalog product's "שאלות חובה" column (C12).
 */
import type { Product } from "@/lib/catalog";
import { colorTemperatures, materialByKey, printFileRequirements } from "./knowledge";
import { fmtDims } from "./nlu";
import type { ProjectSpec, SignStyle, UIBlock } from "./types";

export type SlotKey =
  | "photo"
  | "style"
  | "text"
  | "arrow"
  | "dims"
  | "quantity"
  | "material"
  | "finishing"
  | "usage"
  | "lighting"
  | "install"
  | "installDetails"
  | "installCity"
  | "designFile"
  | "designUpload"
  | "designAssets"
  | "colors"
  | "environment"
  | "branches"
  | "brandBook";

export interface SlotDef {
  key: SlotKey;
  label: string; // Hebrew label for `project.missing`
  required: boolean;
  filled: (p: ProjectSpec) => boolean;
}

export interface Ask {
  text: string;
  /** the same question as ONE short sentence — used on the first assistant turn (≤ 2 sentences) */
  short: string;
  blocks: UIBlock[];
  /** quick replies — never a duplicate of a button that the block itself already shows */
  suggestions?: string[];
}

export interface AskOpts {
  /** offer the optional "עיר / יישוב ההתקנה" input inside the install-details ask (asked once per conversation) */
  askCity?: boolean;
  /** the customer skipped the logo upload ("אין לי כרגע") — ask for the text alone, never the upload again */
  noLogoUpload?: boolean;
}

const hasAtt = (p: ProjectSpec, ...kinds: string[]) => p.attachments.some((a) => kinds.includes(a.kind));
const isLit = (p: ProjectSpec) => !!p.lighting && p.lighting !== "none";
/** a print-ready file is attached (or declared and attached) → text and colours are "לפי הקובץ" */
export const hasPrintFile = (p: ProjectSpec) => hasAtt(p, "design-file");

export const SLOT_DEFS: Record<SlotKey, Omit<SlotDef, "required">> = {
  photo: { key: "photo", label: "תמונת חזית / מיקום", filled: (p) => hasAtt(p, "storefront-photo", "site-photo") },
  style: { key: "style", label: "סוג השלט", filled: (p) => !!p.style },
  // a print-ready design file defines the text ("לפי הקובץ"). A logo alone does NOT: the sign's wording is still asked,
  // with a one-tap "רק הלוגו" (design.logoOnly) — which needs the logo itself (review round 2, M3)
  text: { key: "text", label: "כיתוב / לוגו", filled: (p) => !!p.text || hasPrintFile(p) || (p.design?.logoOnly === true && hasAtt(p, "logo")) },
  arrow: { key: "arrow", label: "כיוון החץ", filled: (p) => p.arrow !== undefined },
  dims: { key: "dims", label: "מידות", filled: (p) => !!(p.widthCm && p.heightCm) },
  quantity: { key: "quantity", label: "כמות", filled: (p) => !!p.quantity },
  material: { key: "material", label: "חומר", filled: (p) => !!p.material },
  finishing: {
    key: "finishing",
    label: "גימור ואביזרי תלייה",
    filled: (p) => !!p.finishing && Object.values(p.finishing).some((v) => v !== undefined),
  },
  usage: { key: "usage", label: "מיקום התלייה", filled: (p) => !!p.environment },
  lighting: {
    key: "lighting",
    label: "תאורה",
    filled: (p) => !!p.lighting && (p.lighting === "none" || !!p.colorTemperatureK || p.style === "neon-flex"),
  },
  install: { key: "install", label: "התקנה או משלוח", filled: (p) => p.installation?.needed !== undefined },
  installDetails: {
    key: "installDetails",
    label: "פרטי התקנה (גובה, חשמל)",
    filled: (p) =>
      p.installation?.needed === false ||
      (p.installation?.heightM !== undefined && (!isLit(p) || p.installation?.electricityPoint !== undefined)),
  },
  designFile: { key: "designFile", label: "קובץ עיצוב", filled: (p) => p.design?.hasPrintReadyFile !== undefined || hasAtt(p, "design-file") },
  designUpload: { key: "designUpload", label: "העלאת קובץ העיצוב", filled: (p) => p.design?.hasPrintReadyFile !== true || hasAtt(p, "design-file") },
  designAssets: {
    key: "designAssets",
    label: "לוגו / ספר מותג / אתר",
    filled: (p) => !p.design?.needsDesign || hasAtt(p, "logo", "brand-book", "design-file") || !!p.design?.websiteUrl,
  },
  colors: { key: "colors", label: "צבעים", filled: (p) => !!p.colors || hasPrintFile(p) },
  environment: { key: "environment", label: "פנים או חוץ", filled: (p) => !!p.environment },
  branches: { key: "branches", label: "מספר סניפים", filled: (p) => p.branches !== undefined },
  brandBook: { key: "brandBook", label: "ספר מותג / לוגו", filled: (p) => hasAtt(p, "brand-book", "logo") || p.design?.hasBrandBook !== undefined },
  // optional, never blocks the summary — offered once inside the install-details ask or next to the summary
  installCity: { key: "installCity", label: "עיר ההתקנה", filled: (p) => !!p.installation?.city || p.installation?.needed !== true },
};

function slot(key: SlotKey, required = true): SlotDef {
  return { ...SLOT_DEFS[key], required };
}

/** Ordered slot list for the current project. */
export function slotsFor(p: ProjectSpec, product: Product | undefined, segment?: string): SlotDef[] {
  const designer = segment === "designer";
  if (p.journey === "parking") {
    const list = [slot("text"), slot("dims"), slot("quantity"), slot("material"), slot("finishing", false), slot("install")];
    if (product?.id !== 194) list.splice(1, 0, slot("arrow"));
    return list;
  }
  if (p.journey === "banner") {
    const list = [slot("dims"), slot("quantity"), slot("finishing"), slot("usage"), slot("designFile")];
    if (p.design?.hasPrintReadyFile) list.push(slot("designUpload", false));
    if (p.design?.needsDesign && !designer) list.push(slot("designAssets", false), slot("text"), slot("colors", false));
    return list;
  }
  if (p.journey === "store-sign") {
    const list = [slot("photo", false), slot("style"), slot("text"), slot("dims"), slot("lighting"), slot("install")];
    if (p.installation?.needed) list.push(slot("installDetails"));
    return list;
  }
  // general — derived from the product's "שאלות חובה"
  if (!product) return [];
  const q = product.chatQuestions;
  const list: SlotDef[] = [];
  if (/סניפים/.test(q)) list.push(slot("branches"));
  if (/תמונת/.test(q)) list.push(slot("photo", false));
  if (/כיתוב|נוסח|טקסט|לוגו/.test(q)) list.push(slot("text"));
  if (/מידות|מידה|רוחב|גובה|אורך/.test(q) || product.orderRoute !== "measure") list.push(slot("dims"));
  if (/כמות/.test(q) || product.orderRoute === "online") list.push(slot("quantity"));
  if (/פנים או חוץ/.test(q) && product.environment === "both") list.push(slot("environment"));
  if (/גוון אור|צבעי התאורה|תאורה/.test(q) && product.categoryId !== 11) list.push(slot("lighting", false));
  if (/קובץ|עיצוב/.test(q) && !/סניפים/.test(q)) list.push(slot("designFile"));
  if (p.design?.hasPrintReadyFile) list.push(slot("designUpload", false));
  if (/ספר מותג/.test(q)) list.push(slot("brandBook", false));
  else if (p.design?.needsDesign) list.push(slot("designAssets", false));
  if (product.orderRoute !== "online" || /התקנה|תלייה/.test(q)) list.push(slot("install"));
  return list;
}

/** Default style per product, for the visualizer */
export function styleForProduct(id?: number): SignStyle | undefined {
  if (!id) return undefined;
  if ([2, 1, 3, 4, 5, 7].includes(id)) return "lightbox";
  if ([16, 18, 19, 29, 30, 31].includes(id)) return "channel-letters";
  if (id === 17) return "halo-letters";
  if ([21, 22, 23, 24, 25, 27, 28].includes(id)) return "flat-letters";
  if ([47, 48, 44, 170, 171].includes(id)) return "glass-spacers";
  if (id === 26) return "neon-flex";
  if (id >= 64 && id <= 71) return "banner";
  if (id === 108 || id === 194) return "parking-sign";
  if ([32, 33, 34, 35, 38, 40, 42, 43].includes(id)) return "panel";
  return undefined;
}

/* ───────────────────────────── ask builders ───────────────────────────── */

const PARKING_ARROWS = [
  { id: "left", label: "חץ שמאלה", patch: { arrow: "left" as const } },
  { id: "right", label: "חץ ימינה", patch: { arrow: "right" as const } },
  { id: "up", label: "חץ ישר", patch: { arrow: "up" as const } },
  { id: "none", label: "בלי חץ", patch: { arrow: "none" as const } },
];

export function askFor(key: SlotKey, p: ProjectSpec, product: Product | undefined, segment?: string, opts: AskOpts = {}): Ask {
  switch (key) {
    case "photo":
      // the upload block has its own "אין לי כרגע" skip button — no duplicate quick reply
      return p.journey === "store-sign"
        ? {
            text: "כדי להראות לכם איך השלט ייראה על העסק — העלו תמונה של החזית (צילום ישר, באור יום). אין תמונה כרגע? אפשר לדלג ולהמשיך.",
            short: "נתחיל מתמונה של החזית, כדי שתראו את השלט על העסק שלכם (אפשר גם לדלג).",
            blocks: [photoBlock(p)],
          }
        : {
            text: "יש לכם תמונה של המקום שבו יותקן השלט? היא תעזור להדמיה ולצוות. אפשר גם לדלג.",
            short: "אם יש תמונה של המקום שבו יותקן השלט, העלו אותה — היא תעזור להדמיה (אפשר גם לדלג).",
            blocks: [photoBlock(p)],
          };
    case "style":
      return {
        text: "איזה סוג שלט מדבר אליכם? בחרו כיוון — ואפשר להחליף בכל שלב.",
        short: "איזה סוג שלט מדבר אליכם?",
        blocks: [
          {
            type: "choices",
            id: "style",
            title: "סוג השלט",
            layout: "cards",
            options: [
              { id: "lightbox", label: "ארגז אור", description: "הפתרון הקלאסי והמשתלם לחזית מוארת", visual: "lightbox", patch: { style: "lightbox", lighting: "internal", productId: 2 } },
              { id: "channel-letters", label: "אותיות בנויות מוארות", description: "כל אות יחידה תלת-ממדית — חדה וקריאה מרחוק", visual: "channel-letters", patch: { style: "channel-letters", lighting: "front", productId: 16 } },
              { id: "halo-letters", label: "אותיות בתאורת הילה", description: "אור עדין שמוקרן לקיר מאחורי האותיות — מראה יוקרתי", visual: "halo-letters", patch: { style: "halo-letters", lighting: "halo", productId: 17 } },
              { id: "panel", label: "לוח אלוקובונד מודפס", description: "לא מחליד, שטוח ונקי; אפשר להוסיף פנסי זרוע", visual: "panel", patch: { style: "panel", productId: 33, material: "אלוקובונד" } },
              { id: "glass-spacers", label: "זכוכית עם ספייסרים", description: "ספייסרים — מרווחנים שמרחיקים את השלט מהקיר. מתאים במיוחד לכניסות ומשרדים", visual: "glass-spacers", patch: { style: "glass-spacers", productId: 47, material: "זכוכית מחוסמת", lighting: "none" } },
              { id: "unknown", label: "לא בטוחים — תמליצו", visual: "unknown" },
            ],
          },
        ],
        // "תמליצו לי" would duplicate the "לא בטוחים — תמליצו" card; the comparison chip is a question, answered — never recorded
        suggestions: [COMPARE_CHIP],
      };
    case "text": {
      if (p.journey === "parking")
        return {
          text: "מה ייכתב על השלט?",
          short: "מה ייכתב על השלט?",
          blocks: [{ type: "text-content", id: "text", title: "הכיתוב על השלט", allowArrow: product?.id !== 194, arrow: p.arrow, placeholder: product?.id === 194 ? "למשל: חניה לדיירים בלבד – רכב זר ייגרר" : "למשל: יציאה / כניסה / חניה לאורחים" }],
          suggestions: product?.id === 194 ? ["חניה לדיירים בלבד – רכב זר ייגרר"] : ["יציאה עם חץ שמאלה", "כניסה עם חץ ימינה"],
        };
      if (p.journey === "banner")
        return {
          text: "מה המסר המרכזי על השמשונית? כותרת קצרה עובדת הכי טוב מרחוק.",
          short: "מה המסר המרכזי על השמשונית?",
          blocks: [{ type: "text-content", id: "text", title: "הכותרת על השמשונית", placeholder: "למשל: נפתחנו! / מבצע סוף עונה" }],
        };
      // never ask for a logo that is already attached
      const hasLogo = hasAtt(p, "logo", "design-file");
      if (p.design?.logoOnly && !hasLogo && !opts.noLogoUpload)
        return {
          text: "רק הלוגו, בלי טקסט — העלו אותו כאן (עדיף קובץ וקטורי).",
          short: "רק הלוגו — העלו אותו כאן (עדיף קובץ וקטורי).",
          blocks: [{ type: "upload-request", id: "logo", title: "הלוגו לשלט", kinds: ["logo"], hint: "AI / PDF / SVG — או PNG באיכות גבוהה", optional: true }],
        };
      if (!hasLogo && opts.noLogoUpload)
        return {
          text: "בלי לוגו כרגע — אפשר לשלוח אותו גם בהמשך. מה ייכתב על השלט? בדרך כלל שם העסק.",
          short: "מה ייכתב על השלט (בדרך כלל שם העסק)?",
          blocks: [{ type: "text-content", id: "text", title: "שם העסק / הכיתוב", text: p.text, placeholder: "שם העסק" }],
        };
      return {
        text: hasLogo ? "מה ייכתב על השלט? בדרך כלל שם העסק — או רק הלוגו, בלי טקסט." : "מה ייכתב על השלט? בדרך כלל שם העסק — ואם יש לוגו, העלו אותו (עדיף קובץ וקטורי).",
        short: hasLogo ? "מה ייכתב על השלט — שם העסק, או רק הלוגו?" : "מה ייכתב על השלט (בדרך כלל שם העסק)?",
        blocks: [
          { type: "text-content", id: "text", title: "שם העסק / הכיתוב", text: p.text, placeholder: "שם העסק" },
          hasLogo ? logoOnlyBlock() : { type: "upload-request", id: "logo", title: "לוגו (לא חובה)", kinds: ["logo"], hint: "AI / PDF / SVG — או PNG באיכות גבוהה", optional: true },
        ],
      };
    }
    case "arrow":
      // the chips already read "חץ שמאלה / חץ ימינה / בלי חץ" — no duplicate quick replies
      return {
        text: "לאיזה כיוון החץ?",
        short: "לאיזה כיוון החץ?",
        blocks: [{ type: "choices", id: "arrow", title: "כיוון החץ", layout: "chips", options: PARKING_ARROWS.map((a) => ({ ...a, visual: "parking-sign" as const })) }],
      };
    case "dims": {
      const presets =
        p.journey === "parking"
          ? product?.id === 194
            ? [preset(40, 30), preset(60, 40), preset(100, 100)]
            : [preset(100, 100), preset(60, 40), preset(40, 30)]
          : p.journey === "banner"
            ? [preset(200, 100), preset(300, 100), preset(400, 150)]
            : p.journey === "store-sign"
              ? [{ label: "3 מ׳ × 80 ס״מ", widthCm: 300, heightCm: 80 }, { label: "4 מ׳ × 1 מ׳", widthCm: 400, heightCm: 100 }, { label: "5 מ׳ × 1.2 מ׳", widthCm: 500, heightCm: 120 }]
              : undefined;
      const r = dimRange(p);
      // presets are buttons inside the block — not repeated as quick replies
      return {
        text:
          p.journey === "store-sign"
            ? "מה המידות המשוערות? מדידה גסה של רוחב החזית מספיקה — המידה הסופית נקבעת במדידה בשטח."
            : p.journey === "parking"
              ? "מה המידות של כל שלט?"
              : "מה המידות? (רוחב × גובה)",
        short: p.journey === "store-sign" ? "מה המידות המשוערות של השלט?" : p.journey === "parking" ? "מה המידות של כל שלט?" : "מה המידות (רוחב × גובה)?",
        blocks: [{ type: "dimensions", id: "dims", title: "מידות (רוחב × גובה)", widthCm: p.widthCm, heightCm: p.heightCm, minCm: r.min, maxCm: r.max, presets, hint: p.journey === "banner" ? "לגדר ארוכה אפשר לכתוב את האורך במטרים — נחלק ליריעות." : "אפשר גם לכתוב, למשל: 1 על 1 מטר או 120×60" }],
      };
    }
    case "quantity":
      return {
        text: "כמה יחידות?",
        short: "כמה יחידות?",
        blocks: [{ type: "quantity", id: "quantity", title: "כמות", value: p.quantity, presets: p.journey === "parking" ? [1, 2, 4, 6, 10] : [1, 2, 3, 5, 10] }],
      };
    case "material": {
      const alu = materialByKey("alucobond")!;
      const metal = materialByKey("sheet-metal")!;
      return {
        text: "מאיזה חומר? הנה ההבדל בקצרה:",
        short: "מאיזה חומר יהיה השלט?",
        blocks: [
          {
            type: "material-picker",
            id: "material",
            title: "חומר השלט",
            options: [
              { id: "alucobond", label: alu.label, description: alu.summary, visual: "material", swatch: "#c9ccd1", recommended: true, pros: alu.pros, cons: alu.cons, patch: { material: alu.label } },
              { id: "metal", label: metal.label, description: metal.summary, visual: "material", swatch: "#9aa0a6", pros: metal.pros, cons: metal.cons, patch: { material: "פח" } },
            ],
          },
        ],
      };
    }
    case "finishing":
      if (p.journey === "banner")
        return {
          text: "איך תולים? טבעות — עיניות מתכת בשולי השמשונית לקשירה.",
          short: "איך תולים את השמשונית?",
          blocks: [
            {
              type: "choices",
              id: "finishing",
              title: "גימור ותלייה",
              layout: "chips",
              options: [
                { id: "grommets-all", label: "טבעות מסביב", recommended: true, visual: "banner", patch: { finishing: { grommets: true, hem: true }, notes: "טבעות: היקפיות" } },
                { id: "grommets-top", label: "טבעות רק למעלה", visual: "banner", patch: { finishing: { grommets: true, hem: true }, notes: "טבעות: בצד העליון בלבד" } },
                { id: "pocket", label: "כיס למוט", visual: "banner", patch: { finishing: { grommets: false, hem: true }, notes: "כיס להשחלת מוט" } },
                { id: "none", label: "בלי טבעות", visual: "banner", patch: { finishing: { grommets: false } } },
              ],
            },
          ],
        };
      return {
        text: "תוספות לשלט? מחזיר אור — יריעה שמחזירה את אור הפנסים בלילה; חורי עיגון — קדחים מוכנים להתקנה.",
        short: "תרצו תוספות לשלט, כמו מחזיר אור או חורי עיגון?",
        blocks: [
          {
            type: "choices",
            id: "finishing",
            title: "תוספות",
            multi: true,
            layout: "chips",
            options: [
              { id: "reflective", label: "מחזיר אור", patch: { finishing: { reflective: true } } },
              { id: "holes", label: "חורי עיגון", patch: { finishing: { mountingHoles: true } } },
              { id: "none", label: "בלי תוספות", patch: { finishing: { reflective: false, mountingHoles: false } } },
            ],
          },
        ],
      };
    case "usage":
      return {
        text: "איפה השמשונית תיתלה?",
        short: "איפה השמשונית תיתלה?",
        blocks: [
          {
            type: "choices",
            id: "usage",
            title: "מיקום התלייה",
            layout: "chips",
            options: [
              { id: "fence", label: "על גדר / בשטח פתוח", visual: "banner", patch: { environment: "outdoor", notes: "תלייה על גדר / שטח פתוח" } },
              { id: "facade", label: "על חזית מבנה", visual: "banner", patch: { environment: "outdoor", notes: "תלייה על חזית" } },
              { id: "indoor", label: "בפנים / באירוע", visual: "banner", patch: { environment: "indoor" } },
            ],
          },
        ],
      };
    case "lighting":
      if (isLit(p) || p.style === "lightbox" || p.style === "channel-letters" || p.style === "halo-letters")
        return {
          text: "באיזה גוון אור?",
          short: "באיזה גוון אור?",
          blocks: [
            {
              type: "choices",
              id: "lighting",
              title: "גוון התאורה",
              layout: "chips",
              options: colorTemperatures.map((c) => ({
                id: String(c.k),
                label: c.label,
                description: c.note,
                visual: p.style ?? "lightbox",
                patch: { colorTemperatureK: c.k, lighting: p.lighting ?? (p.style === "halo-letters" ? "halo" : p.style === "lightbox" ? "internal" : "front") },
              })),
            },
          ],
        };
      return {
        text: "השלט צריך להיות מואר? (חשוב אם העסק פתוח גם בערב)",
        short: "השלט צריך להיות מואר?",
        blocks: [
          {
            type: "choices",
            id: "lighting",
            title: "תאורה",
            layout: "chips",
            options: [
              { id: "none", label: "ללא תאורה", patch: { lighting: "none" } },
              { id: "gooseneck", label: "פנסי זרוע חיצוניים", description: "פנסים מעל השלט שמאירים אותו", patch: { lighting: "front", colorTemperatureK: 4000, notes: "תאורה: פנסי זרוע חיצוניים" } },
              { id: "switch-lit", label: "דווקא שלט מואר", description: "נחליף לארגז אור או לאותיות מוארות", patch: { style: "channel-letters", productId: 16, lighting: "front" } },
            ],
          },
        ],
      };
    case "install":
      if (p.journey === "banner")
        return {
          text: "מי יתלה את השמשונית — צוות מאגרית, או שתתלו בעצמכם (משלוח / איסוף)?",
          short: "מי יתלה את השמשונית — צוות מאגרית, או שתתלו בעצמכם?",
          blocks: [
            {
              type: "choices",
              id: "install",
              title: "התקנה או משלוח",
              layout: "cards",
              options: [
                { id: "install", label: "התקנה ע״י מאגרית", description: "צוות מקצועי תולה את השמשונית, כולל עבודה בגובה כשצריך", visual: "install", patch: { installation: { needed: true } } },
                { id: "self", label: "משלוח / איסוף — נתלה בעצמנו", description: "השמשונית מגיעה מוכנה לתלייה, עם הטבעות", visual: "install", patch: { installation: { needed: false } } },
              ],
            },
          ],
        };
      return {
        text:
          product?.orderRoute === "online"
            ? "צריך גם התקנה, או שמשלוח מספיק?"
            : "תרצו שצוות ההתקנה של מאגרית יתקין, או שתתקינו בעצמכם?",
        short: product?.orderRoute === "online" ? "צריך גם התקנה, או שמשלוח מספיק?" : "תרצו שצוות מאגרית יתקין, או שתתקינו בעצמכם?",
        blocks: [
          {
            type: "choices",
            id: "install",
            title: "התקנה",
            layout: "cards",
            options: [
              { id: "install", label: "התקנה ע״י מאגרית", description: "צוות מקצועי, כולל עבודה בגובה כשצריך", visual: "install", patch: { installation: { needed: true } } },
              { id: "self", label: product?.orderRoute === "measure" ? "רק ייצור — נתקין בעצמנו" : "משלוח / איסוף — נתקין בעצמנו", visual: "install", patch: { installation: { needed: false } } },
            ],
          },
        ],
      };
    case "installDetails": {
      // built only from the sub-questions that are still open — never re-asks what was just answered
      const needHeight = p.installation?.heightM === undefined;
      const needPower = isLit(p) && p.installation?.electricityPoint === undefined;
      const blocks: UIBlock[] = [];
      if (needHeight)
        blocks.push({
          type: "choices",
          id: "install-height",
          title: "גובה ההתקנה מהקרקע",
          layout: "chips",
          options: [
            { id: "low", label: "עד 2.5 מ׳", visual: "install", patch: { installation: { heightM: 2.5 } } },
            { id: "mid", label: "2.5–4 מ׳", visual: "install", patch: { installation: { heightM: 4 } } },
            { id: "high", label: "מעל 4 מ׳ / גג", visual: "install", patch: { installation: { heightM: 6 } } },
          ],
        });
      // one sub-question per turn (review round 2, m3): never co-issue a block that is re-asked alone next turn
      if (needPower && !needHeight)
        blocks.push({
          type: "choices",
          id: "electricity",
          title: "נקודת חשמל ליד השלט",
          layout: "chips",
          options: [
            { id: "yes", label: "יש נקודת חשמל", patch: { installation: { electricityPoint: true } } },
            { id: "no", label: "אין / לא בטוחים", patch: { installation: { electricityPoint: false } } },
          ],
        });
      // one primary + at most one related block: the optional city joins the LAST open sub-question
      const withCity = !!opts.askCity && !(needHeight && needPower) && !p.installation?.city;
      if (withCity) blocks.push(cityBlock());
      const q = needHeight ? "באיזה גובה מהקרקע יותקן השלט?" : needPower ? "יש נקודת חשמל קרובה למקום השלט?" : "";
      return {
        text: [q, withCity ? CITY_LINE : ""].filter(Boolean).join(" "),
        short: q || "באיזו עיר או יישוב תהיה ההתקנה?",
        blocks,
      };
    }
    case "installCity":
      return { text: CITY_LINE, short: "באיזו עיר או יישוב תהיה ההתקנה?", blocks: [cityBlock()] };
    case "designFile":
      return {
        text: segment === "designer" ? "יש קובץ סגור להדפסה? אם כן — העלו אותו ונעבור עליו." : "יש לכם קובץ עיצוב מוכן להדפסה, או שנעצב עבורכם?",
        short: "יש לכם קובץ עיצוב מוכן להדפסה, או שנעצב עבורכם?",
        blocks: [
          {
            type: "choices",
            id: "designFile",
            title: "עיצוב",
            layout: "cards",
            options: [
              { id: "has-file", label: "יש קובץ מוכן", description: "PDF / AI / SVG", visual: "upload", patch: { design: { hasPrintReadyFile: true } } },
              { id: "needs-design", label: "צריך עיצוב", description: "נתחיל מהלוגו, ספר המותג או האתר שלכם", visual: "unknown", patch: { design: { hasPrintReadyFile: false, needsDesign: true } } },
            ],
          },
        ],
      };
    case "designUpload":
      return {
        text: "מעולה — העלו את הקובץ. כל קובץ עובר בדיקה מקצועית (Preflight) לפני ייצור.",
        short: "העלו כאן את הקובץ הסגור — וקטורי (AI / PDF / SVG) עם פונטים מומרים לקווים.",
        blocks: [{ type: "upload-request", id: "designUpload", title: "קובץ להדפסה", kinds: ["design-file"], hint: printFileRequirements.items.slice(0, 3).join(" "), optional: true }],
      };
    case "designAssets":
      return {
        text: "נעצב עבורכם טיוטה. כדי שתהיה נאמנה למותג — יש לוגו, ספר מותג או אתר אינטרנט? העלו כאן, או כתבו את כתובת האתר.",
        short: "יש לוגו, ספר מותג או אתר שנוכל לעצב לפיו?",
        blocks: [{ type: "upload-request", id: "designAssets", title: "לוגו / ספר מותג", kinds: ["logo", "brand-book"], hint: "עדיף לוגו וקטורי (AI / PDF / SVG). אפשר גם להדביק קישור לאתר.", optional: true }],
        // the block's own skip button covers "אין לי לוגו"
        suggestions: ["האתר שלנו: "],
      };
    case "colors":
      return {
        text: "אילו צבעים? אם יש צבעי מותג — בחרו את הקרובים.",
        short: "אילו צבעים?",
        blocks: [
          {
            type: "color-picker",
            id: "colors",
            title: "צבעי השמשונית",
            palette: [
              { name: "לבן", value: "#FFFFFF" },
              { name: "שחור", value: "#111111" },
              { name: "אדום", value: "#D62828" },
              { name: "כחול", value: "#1D4ED8" },
              { name: "צהוב", value: "#FACC15" },
              { name: "ירוק", value: "#15803D" },
              { name: "כתום", value: "#EA580C" },
              { name: "אפור", value: "#6B7280" },
            ],
            foreground: p.colors?.foreground,
            background: p.colors?.background,
          },
        ],
        suggestions: ["לפי הלוגו", "תבחרו אתם"],
      };
    case "environment":
      return {
        text: "השלט יהיה בפנים או בחוץ?",
        short: "השלט יהיה בפנים או בחוץ?",
        blocks: [
          {
            type: "choices",
            id: "environment",
            title: "סביבה",
            layout: "chips",
            options: [
              { id: "indoor", label: "בפנים", patch: { environment: "indoor" } },
              { id: "outdoor", label: "בחוץ", patch: { environment: "outdoor" } },
            ],
          },
        ],
      };
    case "brandBook":
      return {
        text: "יש ספר מותג או קובצי לוגו של הרשת? העלו כאן — הם הבסיס להתאמה אחידה בכל הסניפים.",
        short: "יש ספר מותג או קובצי לוגו של הרשת?",
        blocks: [{ type: "upload-request", id: "brandBook", title: "ספר מותג / לוגו", kinds: ["brand-book", "logo"], optional: true }],
      };
    case "branches":
      return {
        text: "בכמה סניפים מדובר, ובאילו אזורים בארץ?",
        short: "בכמה סניפים מדובר, ובאילו אזורים בארץ?",
        blocks: [
          {
            type: "choices",
            id: "branches",
            title: "מספר סניפים",
            layout: "chips",
            options: [
              { id: "1", label: "סניף אחד", patch: { branches: 1 } },
              { id: "2-5", label: "2–5", patch: { branches: 5, notes: "סניפים: 2–5" } },
              { id: "6-20", label: "6–20", patch: { branches: 20, notes: "סניפים: 6–20" } },
              { id: "20+", label: "מעל 20", patch: { branches: 21, notes: "סניפים: מעל 20" } },
            ],
          },
        ],
      };
  }
}

function photoBlock(p: ProjectSpec): UIBlock {
  return {
    type: "upload-request",
    id: "photo",
    title: p.journey === "store-sign" ? "תמונת חזית העסק" : "תמונת המיקום",
    kinds: [p.journey === "store-sign" ? "storefront-photo" : "site-photo"],
    hint: "צילום חזיתי, באור יום, כשהקיר כולו בפריים.",
    optional: true,
  };
}

export const CITY_LINE = "אם תרצו — כתבו גם באיזו עיר או יישוב תהיה ההתקנה (לא חובה, אבל עוזר לתמחר).";

/** Optional installation-city input. Reuses the `text-content` block; the engine maps its `{ text }` patch to `installation.city`. */
export function cityBlock(): UIBlock {
  return { type: "text-content", id: "install-city", title: "עיר / יישוב ההתקנה", placeholder: "למשל: חיפה (לא חובה)" };
}

/** The style step's quick reply — a question: answered with a comparison, never recorded as a choice (review round 2, M2). */
export const COMPARE_CHIP = "מה ההבדל בין ארגז אור לאותיות?";

/** One-tap "רק הלוגו" next to the sign-text input when a logo is attached (review round 2, M3). */
export function logoOnlyBlock(): UIBlock {
  return {
    type: "choices",
    id: "logo-only",
    title: "או בלי טקסט",
    layout: "chips",
    options: [{ id: "logo-only", label: "רק הלוגו", description: "הלוגו לבדו על השלט, בלי כיתוב", visual: "upload", patch: { design: { logoOnly: true } } }],
  };
}

/** dimension preset — label width-first in an LTR isolate */
function preset(widthCm: number, heightCm: number) {
  return { label: fmtDims(widthCm, heightCm), widthCm, heightCm };
}

export function dimRange(p: ProjectSpec): { min: number; max: number } {
  if (p.journey === "parking") return { min: 10, max: 300 };
  if (p.journey === "banner") return { min: 30, max: 5000 };
  if (p.journey === "store-sign") return { min: 20, max: 3000 };
  return { min: 5, max: 5000 };
}

export const BLOCK_TO_SLOT: Record<string, SlotKey> = {
  photo: "photo",
  style: "style",
  text: "text",
  logo: "text",
  "logo-only": "text",
  arrow: "arrow",
  dims: "dims",
  quantity: "quantity",
  material: "material",
  finishing: "finishing",
  usage: "usage",
  lighting: "lighting",
  install: "install",
  "install-height": "installDetails",
  electricity: "installDetails",
  "install-city": "installCity",
  designFile: "designFile",
  designUpload: "designUpload",
  designAssets: "designAssets",
  colors: "colors",
  environment: "environment",
  branches: "branches",
  brandBook: "brandBook",
};
