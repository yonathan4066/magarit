/**
 * Comparison answers (review round 2, M2): "מה ההבדל בין ארגז אור לאותיות?" is a QUESTION — it is answered with a short
 * sentence and the existing `comparison` block, and nothing is recorded. Every value comes from the slot descriptions,
 * the knowledge base (`./knowledge`) and the catalog — no new facts, no prices.
 */
import { getProduct } from "@/lib/catalog";
import { colorTemperatures, materials, type MaterialInfo } from "./knowledge";
import { heWord, normalize } from "./nlu";
import { STYLE_PRODUCT } from "./retrieval";
import type { DecalType, ProjectSpec, SignStyle, UIBlock } from "./types";

export type CompareSlot = "style" | "material" | "lighting" | "decalType";
export interface Comparison {
  /** the slot whose choices stay live under the answer */
  slot: CompareSlot;
  /** the answer: ONE sentence */
  answer: string;
  block: UIBlock;
}

interface StyleInfo {
  label: string;
  /** words that name the style in a question */
  words: string[];
  look: string;
  night: string;
  edge: string;
}

/** Storefront styles — the same wording as the style cards (slots.ts) and the storefront comparison table. */
const STYLE_INFO: Partial<Record<SignStyle, StyleInfo>> = {
  lightbox: { label: "ארגז אור", words: ["ארגז אור", "ארגזי אור", "ארגז מואר", "לייטבוקס", "lightbox", "קופסת אור"], look: "מלבן מואר אחיד", night: "כל החזית מוארת", edge: "הפתרון הקלאסי והמשתלם לחזית מוארת" },
  "channel-letters": { label: "אותיות בנויות מוארות", words: ["אותיות", "אותיות בנויות", "אותיות מוארות"], look: "אותיות תלת-ממד נפרדות וחדות", night: "כל אות מוארת", edge: "קריא למרחקים ארוכים, מראה מדויק" },
  "halo-letters": { label: "אותיות בתאורת הילה", words: ["הילה", "halo", "תאורה אחורית"], look: "אותיות תלת-ממד עם אור עדין על הקיר מאחוריהן", night: "הילה רכה סביב כל אות", edge: "מראה יוקרתי בלי סנוור" },
  panel: { label: "לוח אלוקובונד", words: ["אלוקובונד", "אלוקבונד", "לוח מודפס", "פאנל"], look: "לוח שטוח ונקי, מודפס", night: "לא מואר (אפשר פנסי זרוע)", edge: "לא מחליד ולא מתעוות בחום" },
  "glass-spacers": { label: "זכוכית עם ספייסרים", words: ["זכוכית", "ספייסרים", "ספייסר", "ספיסרים"], look: "זכוכית מודפסת, מורחקת מהקיר בספייסרים", night: "לא מואר", edge: "מראה יוקרתי לכניסות ומשרדים" },
  "neon-flex": { label: "ניאון LED", words: ["ניאון"], look: "קווי אור רציפים בסגנון ניאון", night: "קווי האור זוהרים", edge: "מראה ניאון בלי זכוכית וגז" },
};
interface DecalInfo {
  label: string;
  words: string[];
  /** from the street, by day */
  look: string;
  /** from inside */
  inside: string;
  /** at night, with the lights on inside */
  night: string;
  fits: string;
}

/** Window films — how each one behaves on glass (optics only: no prices, no durability or lead-time claims). */
export const DECAL_INFO: Record<DecalType, DecalInfo> = {
  "cut-vinyl": {
    label: "חיתוך ויניל",
    words: ["חיתוך", "ויניל חיתוך", "אותיות ויניל", "חתוך", "חתוכות"],
    look: "אותיות וצורות בלי רקע — הזכוכית סביבן שקופה",
    inside: "רואים החוצה בחופשיות, רק האותיות מסתירות",
    night: "האותיות נראות כצללית על רקע החלון המואר",
    fits: "שם העסק, לוגו, שעות פתיחה וטלפון",
  },
  "full-print": {
    label: "הדפסה מלאה",
    words: ["הדפסה מלאה", "מודפסת", "הדפסה", "מודפס"],
    look: "גרפיקה צבעונית שמכסה את הזגוגית",
    inside: "ויניל מודפס רגיל אטום — לא רואים דרכו החוצה",
    night: "האור מבפנים לא עובר דרך החלק המודפס",
    fits: "מבצעים, תמונות, מיתוג מלא או הסתרת שיפוץ",
  },
  frosted: {
    label: "ויניל חלבי (אמרקי)",
    words: ["חלבי", "חלבית", "אמרקי", "אמריקאי", "דמוי חול", "התזת חול"],
    look: "שכבה חלבית כמו זכוכית בהתזת חול",
    inside: "אור טבעי נכנס, ורואים רק צורות מטושטשות",
    night: "החלבי זוהר ברכות, ומבחוץ רואים צלליות בלבד",
    fits: "פרטיות במשרדים, קליניקות וחדרי טיפול",
  },
  perforated: {
    label: "ויניל מחורר (One Way Vision)",
    words: ["מחורר", "מחוררת", "one way", "וואן וויי", "וואן ויי"],
    look: "גרפיקה מלאה, עם רשת חורים עדינה",
    inside: "רואים החוצה דרך החורים — התמונה מעט כהה יותר",
    night: "כשמבפנים מואר והרחוב חשוך, רואים מבחוץ פנימה דרך החורים",
    fits: "חלון ראווה או משרד שרוצים גם פרסום וגם ראות החוצה",
  },
};
export const DECAL_ORDER: DecalType[] = ["cut-vinyl", "full-print", "frosted", "perforated"];

function decalsIn(t: string): DecalType[] {
  return DECAL_ORDER.map((d) => ({ d, at: mentioned(t, DECAL_INFO[d].words) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.d);
}

function decalAnswer(list: DecalType[]): string {
  const parts = list.map((d) => DECAL_INFO[d]).map((i) => `${i.label} — ${i.look}; מבפנים: ${i.inside}`);
  return list.length === 1 ? `בקצרה: ${parts[0]}.` : `ההבדל בקצרה: ${parts.join(" · ")}.`;
}

/** Window films side by side: from the street, from inside, at night, what it suits. */
export function decalComparison(list: DecalType[] = DECAL_ORDER): UIBlock {
  const infos = list.map((d) => DECAL_INFO[d]);
  return {
    type: "comparison",
    id: list.length === DECAL_ORDER.length ? "decal-compare" : "decal-compare-pick",
    title: list.length === DECAL_ORDER.length ? "ארבעה סוגי מדבקות לזכוכית" : infos.map((i) => i.label).join(" מול "),
    columns: infos.map((i) => i.label),
    rows: [
      { label: "מבחוץ", values: infos.map((i) => i.look) },
      { label: "מבפנים", values: infos.map((i) => i.inside) },
      { label: "בלילה", values: infos.map((i) => i.night) },
      { label: "מתאים ל", values: infos.map((i) => i.fits) },
    ],
  };
}

/** the three common storefront options (the "לא בטוחים — תמליצו" table) */
export const STOREFRONT_TRIO: SignStyle[] = ["lightbox", "channel-letters", "panel"];

const TEMP_WORDS: Record<3000 | 4000 | 6500, RegExp> = {
  3000: /(3000|חם)/,
  4000: /(4000|ניטרלי|נייטרלי)/,
  6500: /(6500|6000|קר)/,
};

function mentioned(t: string, words: string[]): number {
  const m = heWord(words, "i").exec(t);
  return m ? m.index : -1;
}

/** styles named in the text, in text order ("אותיות בתאורת הילה" names halo letters only) */
function stylesIn(t: string): SignStyle[] {
  const hits: { s: SignStyle; at: number }[] = [];
  for (const [s, info] of Object.entries(STYLE_INFO) as [SignStyle, StyleInfo][]) {
    const at = mentioned(t, info.words);
    if (at >= 0) hits.push({ s, at });
  }
  const haloLetters = /אותיות\s*(?:עם\s*|ב)?(?:תאורת\s*)?(?:הילה|halo)/.test(t) && (t.match(/אותיות/g) ?? []).length === 1;
  return hits
    .filter((h) => !(haloLetters && h.s === "channel-letters"))
    .sort((a, b) => a.at - b.at)
    .map((h) => h.s);
}

function materialsIn(t: string): MaterialInfo[] {
  return materials
    .map((m) => ({ m, at: mentioned(t, [m.label.replace(/\s*\(.*$/, ""), ...m.aliases]) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.m);
}

/**
 * The comparison a question asks for, or undefined when the question is not about options the engine can compare.
 * `rawText` = the question part of the message (`questionText`); `asked` = the slots asked last turn: "מה עדיף?" right
 * under the style cards compares the storefront options.
 */
export function comparisonFor(rawText: string, p: ProjectSpec, asked: string[], compareIntent: boolean): Comparison | undefined {
  const t = normalize(rawText).toLowerCase();
  if (p.journey === "window-decal") {
    // window films: "מה ההבדל בין חלבי למחורר?", or "מה עדיף?" right under the film cards
    const decals = decalsIn(t);
    if (decals.length >= 2) return { slot: "decalType", answer: decalAnswer(decals.slice(0, 4)), block: decalComparison(decals.slice(0, 4)) };
    if (decals.length === 1 && (compareIntent || asked.includes("decalType"))) return { slot: "decalType", answer: decalAnswer(decals), block: decalComparison() };
    if (compareIntent && (asked.includes("decalType") || /מדבק|ויניל|סוג/.test(t))) return { slot: "decalType", answer: DECAL_OVERVIEW, block: decalComparison() };
    if (!decals.length && !compareIntent) return undefined;
  }
  const storefront = p.journey === "store-sign" || p.journey === "general";
  const styles = storefront ? stylesIn(t) : [];
  // "ארגז אור או אלוקובונד?" is a style question; "אלוקובונד או פח?" a material one
  const mats = materialsIn(t).filter((m) => !(styles.includes("panel") && m.key === "alucobond") && !(styles.includes("glass-spacers") && m.key === "glass"));
  if (styles.length >= 2 || (styles.length === 1 && (compareIntent || asked.includes("style")) && !mats.length)) {
    const list = styles.length >= 2 ? styles.slice(0, 3) : uniq([styles[0], ...STOREFRONT_TRIO]).slice(0, 3);
    return { slot: "style", answer: styleAnswer(styles.slice(0, 3)), block: styleComparison(list) };
  }
  if (mats.length >= 2 || (mats.length === 1 && compareIntent)) {
    const list = mats.length >= 2 ? mats.slice(0, 3) : uniq([mats[0], ...defaultMaterials(p)]).slice(0, 3);
    return { slot: "material", answer: materialAnswer(mats.slice(0, 3)), block: materialComparison(list) };
  }
  const temps = colorTemperatures.filter((c) => TEMP_WORDS[c.k].test(t));
  const aboutLight = /(גוון|אור|תאורה|לבן|\d000)/.test(t) || asked.includes("lighting");
  if (temps.length >= 2 && aboutLight) return { slot: "lighting", answer: tempAnswer(temps), block: tempComparison() };
  // "מה ההבדל בגוון?" — the light colours, whichever step is on screen
  if (compareIntent && /(גוון|גווני|טמפרטורת\s*צבע|\d000\s*k?)/i.test(t)) return { slot: "lighting", answer: tempAnswer([...colorTemperatures]), block: tempComparison() };
  if (!compareIntent) return undefined;
  // "מה עדיף?" / "מה ההבדל?" with no option named: compare what is on screen
  if (asked.includes("style") && storefront) return { slot: "style", answer: styleAnswer(STOREFRONT_TRIO), block: styleComparison(STOREFRONT_TRIO) };
  if (asked.includes("material")) {
    const list = defaultMaterials(p);
    return { slot: "material", answer: materialAnswer(list), block: materialComparison(list) };
  }
  if (asked.includes("lighting") && aboutLight) return { slot: "lighting", answer: tempAnswer([...colorTemperatures]), block: tempComparison() };
  return undefined;
}

function defaultMaterials(p: ProjectSpec): MaterialInfo[] {
  const keys = p.journey === "banner" ? ["banner-flex", "banner-mesh"] : ["alucobond", "sheet-metal"];
  return keys.map((k) => materials.find((m) => m.key === k)).filter((m): m is MaterialInfo => !!m);
}

/* ───────── answers (one sentence) ───────── */

function styleAnswer(list: SignStyle[]): string {
  const parts = list.map((s) => STYLE_INFO[s]!).map((i) => `${i.label} — ${i.look}, ${i.night}`);
  return list.length === 1 ? `בקצרה: ${parts[0]}; ${STYLE_INFO[list[0]]!.edge}.` : `ההבדל בקצרה: ${parts.join("; ")}.`;
}

function materialAnswer(list: MaterialInfo[]): string {
  const short = (m: MaterialInfo) => m.label.replace(/\s*\(.*$/, "");
  if (list.length === 1) {
    const m = list[0];
    return `בקצרה: ${short(m)} — ${m.pros.slice(0, 2).join(", ")}${m.cons[0] ? `; מנגד, ${m.cons[0]}` : ""}.`;
  }
  return `ההבדל בקצרה: ${list.map((m) => `${short(m)} — ${m.pros.slice(0, 2).join(", ")}`).join("; ")}.`;
}

function tempAnswer(list: { label: string; note: string }[]): string {
  return `ההבדל בקצרה: ${list.map((c) => `${c.label} — ${c.note.split(" — ")[0]}`).join("; ")}.`;
}

/** the line under the answer: the choices block below stays live */
export const COMPARE_CLOSE: Record<CompareSlot, string> = {
  style: "השוואה מלאה בטבלה — בחרו כיוון למטה, ואפשר להחליף בכל שלב.",
  material: "השוואה מלאה בטבלה — בחרו חומר למטה.",
  lighting: "בחרו גוון למטה — ואפשר לשנות גם אחרי ההדמיה.",
  decalType: "השוואה מלאה בטבלה — בחרו סוג מדבקה למטה, ואפשר להחליף גם אחרי ההדמיה.",
};

/** one sentence over all four films (the "לא בטוחים — תמליצו" answer) */
export const DECAL_OVERVIEW =
  "בקצרה: חיתוך ויניל לשם ולוגו על זכוכית שקופה, הדפסה מלאה לגרפיקה אטומה, חלבי לפרטיות עם אור, ומחורר לגרפיקה מלאה שעדיין רואים דרכה החוצה.";

/* ───────── comparison blocks ───────── */

/** Storefront styles side by side. The default trio keeps the original "storefront-compare" table. */
export function styleComparison(list: SignStyle[] = STOREFRONT_TRIO): UIBlock {
  const infos = list.map((s) => STYLE_INFO[s]!);
  const ps = list.map((s) => (STYLE_PRODUCT[s] ? getProduct(STYLE_PRODUCT[s]!) : undefined));
  const trio = list.length === 3 && list.every((s, i) => s === STOREFRONT_TRIO[i]);
  return {
    type: "comparison",
    id: trio ? "storefront-compare" : "style-compare",
    title: trio ? "שלוש אפשרויות נפוצות לחזית" : infos.map((i) => i.label).join(" מול "),
    columns: infos.map((i) => i.label),
    rows: [
      { label: "מראה", values: infos.map((i) => i.look) },
      { label: "בלילה", values: infos.map((i) => i.night) },
      { label: "יתרון", values: infos.map((i) => i.edge) },
      { label: "שיטת תמחור", values: ps.map((x) => x?.pricingMethod ?? "—") },
      { label: "מסלול", values: ps.map((x) => x?.orderRouteLabel ?? "—") },
    ],
  };
}

const SUIT: Record<MaterialInfo["suitability"], string> = { indoor: "פנים", outdoor: "חוץ", both: "פנים וחוץ" };

function materialComparison(list: MaterialInfo[]): UIBlock {
  return {
    type: "comparison",
    id: "material-compare",
    title: "השוואת חומרים",
    columns: list.map((m) => m.label),
    rows: [
      { label: "מה זה", values: list.map((m) => m.summary.replace(/\.$/, "")) },
      { label: "יתרונות", values: list.map((m) => m.pros.join(" · ") || "—") },
      { label: "חסרונות", values: list.map((m) => m.cons.join(" · ") || "—") },
      { label: "מתאים ל", values: list.map((m) => SUIT[m.suitability]) },
    ],
  };
}

function tempComparison(): UIBlock {
  return {
    type: "comparison",
    id: "temp-compare",
    title: "גווני תאורה",
    columns: colorTemperatures.map((c) => c.label),
    rows: [{ label: "אופי", values: colorTemperatures.map((c) => c.note) }],
  };
}

function uniq<T>(a: T[]): T[] {
  return [...new Set(a)];
}
