/**
 * Hebrew NLU — deterministic extraction of intents and spec values from free text (typed or transcribed voice).
 * Pure functions, no I/O. The LLM adapter (when enabled) can add to this, but never replaces business rules.
 */
import { isoLtr } from "./bidi";
import type { Arrow, DecalSide, DecalType, Journey, LightingMode, SignStyle } from "./types";

/* ───────── helpers ───────── */

const HE = "\\u0590-\\u05FF";
/** Hebrew-aware whole-word regex; allows up to 3 attached prefixes (ו/ה/ב/ל/מ/ש/כ). */
export function heWord(words: string | string[], flags = "i"): RegExp {
  const list = (Array.isArray(words) ? words : [words]).map(escapeRe).join("|");
  return new RegExp(`(?<![${HE}A-Za-z])(?:[והבלמשכ]{0,3})(?:${list})(?![${HE}A-Za-z])`, flags);
}
function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*[-־]?\\s*");
}
const has = (t: string, words: string | string[]) => heWord(words).test(t);

/** normalise quotes, dashes, gershayim variants and spacing */
export function normalize(input: string): string {
  return input
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[׳`’]/g, "'")
    .replace(/[״“”„]/g, '"')
    .replace(/[–—־]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const NUMBER_WORDS: Record<string, number> = {
  אחד: 1, אחת: 1, שניים: 2, שתיים: 2, שני: 2, שתי: 2, זוג: 2, שלושה: 3, שלוש: 3, ארבעה: 4, ארבע: 4,
  חמישה: 5, חמש: 5, שישה: 6, שש: 6, שבעה: 7, שבע: 7, שמונה: 8, תשעה: 9, תשע: 9, עשרה: 10, עשר: 10,
  "אחד עשר": 11, "שנים עשר": 12, "שתים עשרה": 12, "חמישה עשר": 15, עשרים: 20, שלושים: 30, ארבעים: 40, חמישים: 50, מאה: 100, מאתיים: 200,
};
const NUM_WORD_RE = new RegExp(
  `(?<![${HE}])(?:ו)?(${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join("|")})(?![${HE}])`,
  "g",
);

/** "מטר על מטר" → "1 מטר על 1 מטר", "מטר וחצי" → "1.5 מטר", number words before units → digits */
function normalizeNumbers(t: string): string {
  let s = t
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:מטר|מ')\s*וחצי/g, (_m, n: string) => `${parseFloat(n.replace(",", ".")) + 0.5} מטר`)
    .replace(/(?<![\u0590-\u05FF])מטר\s*וחצי/g, "1.5 מטר")
    .replace(/(?<![\u0590-\u05FF])חצי\s*מטר/g, "0.5 מטר");
  // number words directly before a unit / "על" → digits ("שלושה מטר", "שניים על שלושה")
  s = s.replace(new RegExp(`${NUM_WORD_RE.source}(?=\\s*(?:מטר|מ'|ס"מ|סמ|סנטימטר|על\\s))`, "g"), (_m, w: string) => String(NUMBER_WORDS[w]));
  s = s.replace(new RegExp(`(על|x|X|×)\\s*${NUM_WORD_RE.source}`, "g"), (_m, sep: string, w: string) => `${sep} ${NUMBER_WORDS[w]}`);
  // a bare "מטר" without a number means one metre ("מטר על מטר", "רוחב מטר")
  s = s.replace(/(?<!\d[.,]?\d*\s*)(?<![\u0590-\u05FF])מטר(?![\u0590-\u05FF])/g, "1 מטר");
  return s;
}

/* ───────── types ───────── */

export interface Dim {
  widthCm: number;
  heightCm: number;
  raw: string;
  /** true when units were guessed (no explicit unit) */
  guessedUnit: boolean;
}

export interface Extraction {
  journey?: Journey;
  journeyScores: Record<Exclude<Journey, "general">, number>;
  privateParking?: boolean;
  intents: {
    unknownNeed?: boolean;
    visualization?: boolean;
    quote?: boolean;
    handoff?: boolean;
    outOfScope?: "billboard" | "digital";
    greeting?: boolean;
    yes?: boolean;
    no?: boolean;
    finish?: boolean;
    restart?: boolean;
    correction?: boolean;
    /** a question — a clause ending with "?" that is not a request ("אפשר…?"), or a comparison (review round 2, M2) */
    question?: boolean;
    /** a comparison / advice question: "מה ההבדל…", "מה עדיף…", "איזה עדיף…", "מה כדאי…" */
    compare?: boolean;
  };
  dims: Dim[];
  /** a single dimension given ("רוחב 2.5 מטר") */
  widthCm?: number;
  heightCm?: number;
  /** dimension values that look wrong (too small / too big) for clarification */
  suspiciousDims?: Dim;
  quantity?: number;
  text?: string;
  arrow?: Arrow;
  material?: string;
  materialKey?: string;
  lighting?: LightingMode;
  lit?: boolean;
  colorTemperatureK?: 3000 | 4000 | 6500;
  style?: SignStyle;
  environment?: "indoor" | "outdoor";
  installNeeded?: boolean;
  installHeightM?: number;
  electricityPoint?: boolean;
  surface?: string;
  hasPrintReadyFile?: boolean;
  needsDesign?: boolean;
  hasLogo?: boolean;
  hasBrandBook?: boolean;
  websiteUrl?: string;
  businessType?: string;
  branches?: number;
  chainHint?: boolean;
  urgency?: "urgent";
  city?: string;
  grommets?: boolean;
  grommetsWhere?: "perimeter" | "top" | "pole-pocket";
  reflective?: boolean;
  mountingHoles?: boolean;
  doubleSided?: boolean;
  windExposed?: boolean;
  usageNote?: string;
  darkWall?: boolean;
  /** "רק הלוגו" / "בלי טקסט" — the sign face is the logo only */
  logoOnly?: boolean;
  /** window / glass decal intent (מדבקות לחלון ראווה) — a decal word on glass, or a word that only names a window film */
  decal?: boolean;
  decalType?: DecalType;
  decalSide?: DecalSide;
  /** frosted film with no clear-cut lettering ("חלבי חלק", "בלי כיתוב") */
  decalPlain?: boolean;
  /** vinyl colour named in a decal context ("אותיות לבנות", "בזהב") → hex */
  vinylColor?: string;
  segmentHints: { procurement?: boolean; designer?: boolean };
}

/* ───────── vocab ───────── */

const STORE_WORDS = ["חנות", "חזית", "עסק", "שלט ראשי", "מסעדה", "בית קפה", "קפה", "מספרה", "ברברשופ", "קליניקה", "מרפאה", "בוטיק", "מאפייה", "פיצרייה", "סלון", "שם העסק", "פתיחת עסק", "חלון ראווה"];
const BANNER_STRONG = ["שמשונית", "שמשוניות", "באנר", "באנרים", "בנר", "פלקס"];
const BANNER_WEAK = ["טבעות", "מאש", "בלוקאאוט", "גדר", "פיגום"];
const PARKING_STRONG = ["חניון", "חניונים", "חניה", "חנייה", "חניות", "מקומות חניה"];
const PARKING_WEAK = ["יציאה", "כניסה", "חץ", "חצים", "הכוונה", "רכב", "רכבים", "ייגרר", "נגררים", "תמרור", "מחזיר אור"];
/* window / glass decals (מדבקות לחלון ראווה) */
const HE_B = "(?<![\\u0590-\\u05FFA-Za-z])(?:[והבלמשכ]{0,3})";
const HE_E = "(?![\\u0590-\\u05FFA-Za-z])";
/** a decal / film word: מדבקה, מדבקות, מדבקת, סטיקר, ויניל */
const DECAL_WORD_RE = new RegExp(`${HE_B}(?:מדבק(?:ה|ות|ת|ים)|סטיקר(?:ים)?|ויניל)${HE_E}`);
/** glass that is a window / door / partition — "זכוכית" alone is checked separately ("שלט זכוכית" is a glass sign) */
const WINDOW_RE = new RegExp(`${HE_B}(?:חלון|חלונות|ויטרינה|ויטרינות|ויטרינת|זגוגית|זגוגיות|שמשה|שמשות|דלת|דלתות|מחיצה|מחיצות|מחיצת|חזית\\s*זכוכית)${HE_E}`);
const GLASS_RE = new RegExp(`${HE_B}זכוכית${HE_E}`);
/** words that make a decal something else: a car, a wall, a floor, a product label, wallpaper */
const DECAL_ELSEWHERE_RE = new RegExp(`${HE_B}(?:רכב|רכבים|מכונית|אוטו|קיר|קירות|רצפה|טפט|טפטים|תווית|תוויות|מוצר|מוצרים|בקבוק|אריזה|אריזות|מגנט|מגנטים)${HE_E}`);
const SIGN_WORD_RE = new RegExp(`${HE_B}(?:שלט|שלטים|שילוט|שמשונית|שמשוניות|באנר|באנרים|בנר)${HE_E}`);
const DECAL_BUSINESS_RE = new RegExp(`${HE_B}(?:חנות|חזית|עסק|משרד|משרדים|קליניקה|מרפאה|מסעדה|סלון|בוטיק|מספרה)${HE_E}`);
/** film types — each also names a decal on its own */
const PERFORATED_RE = /(one[\s-]*way(?:\s*vision)?|וו?אן[\s-]*וו?יי|וואנוויי|פרפורייטד|perforated|מחורר(?:ת|ים|ות)?(?![\u0590-\u05FF]))/i;
const ONE_WAY_RE = /(one[\s-]*way|וו?אן[\s-]*וו?יי|וואנוויי|פרפורייטד|perforated)/i;
/** "מחורר" that is not a film: a mesh banner, perforated metal, a fence */
const PERF_OTHER_RE = new RegExp(`${HE_B}(?:שמשונית|שמשוניות|באנר|באנרים|בנר|פלקס|גדר|פיגום|מאש|פח|מתכת|רשת\\s*(?:צל|מאש))${HE_E}`);
const FROSTED_STRONG_RE = /(אמר(?:י)?קא?י(?:ת)?(?![\u0590-\u05FF])|דמוי\s*חול|התזת\s*חול|סנדבלס?ט|sand\s*blast|frost(?:ed)?)/i;
const FROSTED_RE = /(חלבי(?:ת|ים|ות)?(?![\u0590-\u05FF])|מט\s*לזכוכית|אמר(?:י)?קא?י(?:ת)?(?![\u0590-\u05FF])|דמוי\s*חול|התזת\s*חול|סנדבלס?ט|sand\s*blast|frost(?:ed)?)/i;
const FULL_PRINT_RE =
  /(הדפסה\s*מלאה|הדפסה\s*צבעונית|מודפס(?:ת|ות|ים)?(?![\u0590-\u05FF])|הדפסה\s*על\s*כל|כיסוי\s*מלא|על\s*כל\s*ה?(?:שטח|חלון|זכוכית|ויטרינה|הזגוגית)|תמונה\s*(?:על|ל)\s*ה?(?:חלון|ויטרינה|זכוכית)|full\s*print|גרפיקה\s*(?:מלאה|צבעונית))/i;
const CUT_VINYL_RE =
  /(חיתוך|חתוכ(?:ות|ים|ה)?(?![\u0590-\u05FF])|ויניל\s*חתוך|אותיות\s*(?:מ?ויניל|מדבקה)|מדבקת\s*אותיות|(?:בלי|ללא)\s*רקע|רק\s*(?:ה)?אותיות|אותיות\s*בלבד|cut\s*vinyl)/i;
const BRANDING_RE = /(מיתוג\s*(?:של\s*)?ה?(?:חלון|חלונות|ויטרינ|זכוכית|זגוגי)|(?:גרפיקה|פרסום|הדפסה|כיתוב|לוגו)\s*(?:על|ל|בשביל)\s*ה?(?:חלון|חלונות|ויטרינ|זגוגי))/;
const DECAL_STICK = "(?:להדביק|הדבקה|הדבקת|מודבק(?:ת|ות|ים)?|נדביק|ידביקו|תדביקו|תדביק|מדביקים|יודבק(?:ו)?)";
const SIDE_IN_RE = /(?:מבפנים|מהפנים|מצד\s*ה?פנים|מהצד\s*הפנימי|בצד\s*הפנימי|(?:הדבקה|מדבקה)\s*פנימית|מתוך\s*ה?(?:חנות|משרד|עסק|חלון))/;
const SIDE_OUT_RE = /(?:מבחוץ|מהחוץ|מצד\s*ה?חוץ|מהצד\s*החיצוני|בצד\s*החיצוני|(?:הדבקה|מדבקה)\s*חיצונית)/;
/** "שיראו מבחוץ", "מבפנים רואים החוצה" — visibility, not the side the film goes on */
const SEE_RE = /(?:^|\s)(?:ש?יראו|ש?ייראו|ש?יראה|ש?ייראה|רואים|לראות|נראה|נראית|יראו|רואה)\s*$/;
const SEE_AFTER_RE = /^\s*(?:רואים|יראו|ייראו|רואה|לראות|נראה|לא\s*רואים|פנימה|החוצה)(?![\u0590-\u05FF])/;
const PLAIN_RE = /(?:^|\s)(?:חלק(?!\s*מ)|חלקה|פס\s*(?:חלבי|הסתרה)\s*(?:בלבד|חלק)|(?:בלי|ללא)\s*(?:כיתוב|טקסט|אותיות|לוגו|כלום)|רק\s*(?:פס|הסתרה|פרטיות))(?![\u0590-\u05FF])/;
const VINYL_COLORS: [RegExp, string][] = [
  [/(?:לבן|לבנה|לבנות|לבנים)(?![\u0590-\u05FF])/, "#FFFFFF"],
  [/(?:שחור|שחורה|שחורות|שחורים)(?![\u0590-\u05FF])/, "#111111"],
  [/(?:זהב|זהובות|זהובה|זהוב|גולד)(?![\u0590-\u05FF])/, "#C9A227"],
  [/(?:כסף|כסוף|כסופה|כסופות|סילבר)(?![\u0590-\u05FF])/, "#B8BCC2"],
  [/(?:אדום|אדומה|אדומות|אדומים)(?![\u0590-\u05FF])/, "#D62828"],
  [/(?:כחול|כחולה|כחולות|כחולים)(?![\u0590-\u05FF])/, "#1D4ED8"],
  [/(?:ירוק|ירוקה|ירוקות|ירוקים)(?![\u0590-\u05FF])/, "#15803D"],
  [/(?:צהוב|צהובה|צהובות|צהובים)(?![\u0590-\u05FF])/, "#FACC15"],
  [/(?:כתום|כתומה|כתומות|כתומים)(?![\u0590-\u05FF])/, "#EA580C"],
  [/(?:אפור|אפורה|אפורות|אפורים)(?![\u0590-\u05FF])/, "#6B7280"],
];

/** first affirmed (not negated: "לא/בלי/ללא …") match of a pattern */
function affirmed(t: string, re: RegExp): boolean {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  for (const m of t.matchAll(g)) {
    const before = t.slice(Math.max(0, (m.index ?? 0) - 7), m.index);
    if (!/(?:לא|בלי|ללא|במקום)\s*$/.test(before)) return true;
  }
  return false;
}

/** inside / outside application side — skipping "שיראו מבחוץ" style visibility phrases */
function sideIn(t: string, re: RegExp): boolean {
  const g = new RegExp(re.source, "g");
  for (const m of t.matchAll(g)) {
    const i = m.index ?? 0;
    if (SEE_RE.test(t.slice(Math.max(0, i - 14), i)) || SEE_AFTER_RE.test(t.slice(i + m[0].length))) continue;
    return true;
  }
  return false;
}

/** Decal journey score: ≥7 means the message is about a window / glass decal, 2 = a bare "מדבקות". */
function decalScore(t: string): number {
  const decalWord = DECAL_WORD_RE.test(t);
  const sign = SIGN_WORD_RE.test(t);
  const elsewhere = DECAL_ELSEWHERE_RE.test(t);
  const window = WINDOW_RE.test(t) || /חלון\s*ה?ראווה/.test(t);
  const glass = GLASS_RE.test(t) && !sign && !/ספייסר|ספיסר|פרספקס|אקריל/.test(t);
  if (ONE_WAY_RE.test(t) && !elsewhere) return 8;
  if (PERFORATED_RE.test(t) && !PERF_OTHER_RE.test(t)) return decalWord || window || glass ? 8 : 3;
  // "פרספקס חלבי" / "ארגז אור חלבי" is a lit sign face, not a film
  const litSign = /ארגז|לייטבוקס|פרספקס|אקריל|מואר|תאורה|ניאון|ספייסר|ספיסר|אותיות\s*(?:תלת|בנויות|מוארות)/.test(t);
  if (FROSTED_STRONG_RE.test(t) && !sign && !litSign) return 8;
  if (FROSTED_RE.test(t) && !sign && !litSign) return decalWord || window || glass || /משרד|פרטיות|הסתרה|קליניקה/.test(t) ? 8 : 3;
  if (BRANDING_RE.test(t) && !elsewhere) return 8;
  if (decalWord && !elsewhere && (window || glass)) return 8;
  if (decalWord && !elsewhere && !sign && DECAL_BUSINESS_RE.test(t)) return 7;
  if (decalWord && !elsewhere && !sign) return 2;
  return 0;
}

const PRIVATE_PARKING = ["דיירים", "רכב זר", "ייגרר", "יגרר", "חניה פרטית", "חנייה פרטית", "בניין מגורים", "ועד בית", "ועד הבית", "פרטי"];

export const BUSINESS_TYPES: { words: string[]; label: string; productId?: number }[] = [
  { words: ["מסעדה", "בית קפה", "קפה", "פיצרייה", "המבורגר", "בר מסעדה"], label: "מסעדנות / בית קפה", productId: 172 },
  { words: ["מספרה", "ברברשופ", "מכון יופי", "קוסמטיקה", "ציפורניים"], label: "מספרה / יופי", productId: 173 },
  { words: ["קליניקה", "מרפאה", "רופא", "רופאת", "שיניים", "אסתטיקה"], label: "קליניקה / מרפאה", productId: 170 },
  { words: ["עורך דין", "עורכי דין", "עו\"ד", "רואה חשבון", "רואי חשבון", "נוטריון"], label: "משרד מקצועי", productId: 171 },
  { words: ["חדר כושר", "סטודיו פילאטיס", "פילאטיס", "יוגה", "מועדון ספורט"], label: "כושר וספורט", productId: 174 },
  { words: ["הייטק", "סטארטאפ", "היי טק"], label: "משרדי הייטק", productId: 175 },
  { words: ["תיווך", "נדל\"ן", "נדלן"], label: "תיווך ונדל״ן", productId: 177 },
  { words: ["בית ספר", "גן ילדים"], label: "חינוך", productId: 178 },
  { words: ["מלון", "צימר", "צימרים"], label: "אירוח", productId: 179 },
  { words: ["מוסך", "פנצריה", "פנצ'ריה", "שטיפת רכב"], label: "רכב ומוסכים", productId: 181 },
  { words: ["בית מרקחת", "פארם", "אופטיקה"], label: "פארם ואופטיקה", productId: 182 },
  { words: ["מאפייה", "קונדיטוריה", "מעדנייה", "חנות יין"], label: "מאפייה / מעדנייה", productId: 183 },
  { words: ["חנות בגדים", "אופנה", "נעליים", "תכשיטים", "בוטיק"], label: "אופנה ותכשיטים", productId: 184 },
  { words: ["בית כנסת", "ישיבה"], label: "מוסד דת", productId: 187 },
  { words: ["מפעל", "בית מלאכה", "אזור תעשייה", "מחסן"], label: "תעשייה", productId: 188 },
  { words: ["סופר", "סופרמרקט", "מכולת", "מינימרקט"], label: "מזון וקמעונאות" },
];

export const CITIES = [
  "תל אביב", "ירושלים", "חיפה", "ראשון לציון", "פתח תקווה", "פתח תקוה", "אשדוד", "נתניה", "באר שבע", "חולון", "בני ברק", "רמת גן",
  "אשקלון", "רחובות", "בת ים", "הרצליה", "כפר סבא", "חדרה", "מודיעין", "רעננה", "לוד", "רמלה", "נצרת", "עפולה", "אילת", "טבריה",
  "קריית גת", "ראש העין", "הוד השרון", "גבעתיים", "יבנה", "נס ציונה", "קריית אתא", "עכו", "נהריה", "כרמיאל", "בית שמש", "אלעד",
  "אריאל", "מעלה אדומים", "יהוד", "קריית ביאליק", "קריית מוצקין", "זכרון יעקב", "פרדס חנה", "רהט", "דימונה", "ערד", "צפת", "קריית שמונה",
  "אור יהודה", "גבעת שמואל", "טירת כרמל", "נשר", "שוהם", "קיסריה", "אום אל פחם", "סכנין", "שדרות", "נתיבות", "אופקים",
];

const MATERIAL_VOCAB: { key: string; words: string[]; label: string }[] = [
  { key: "alucobond", words: ["אלוקובונד", "אלוקבונד", "אלקובונד", "אלוקו בונד", "acm", "alucobond", "דיבונד"], label: "אלוקובונד" },
  { key: "sheet-metal", words: ["פח", "פח מגולוון"], label: "פח" },
  { key: "perspex", words: ["פרספקס", "אקריל", "אקריליק", "plexiglass"], label: "פרספקס" },
  { key: "glass", words: ["זכוכית"], label: "זכוכית" },
  { key: "stainless", words: ["נירוסטה", "נירוסטא"], label: "נירוסטה" },
  { key: "aluminum", words: ["אלומיניום", "אלומניום"], label: "אלומיניום" },
  { key: "pvc", words: ["pvc", "פוליגל", "פי וי סי"], label: "PVC" },
  { key: "kappa", words: ["קאפה", "קאפא"], label: "קאפה" },
  { key: "vinyl", words: ["ויניל", "מדבקה", "מדבקות"], label: "ויניל" },
  { key: "wood", words: ["עץ", "mdf"], label: "עץ" },
  { key: "banner-mesh", words: ["מאש", "mesh", "שמשונית רשת", "רשת מאש"], label: "רשת מאש" },
  { key: "banner-blockout", words: ["בלוקאאוט", "blockout", "בלוק אאוט"], label: "בלוקאאוט" },
];

/* ───────── dimension parsing ───────── */

const UNIT_RE = `(מטרים|מטר|מ'|מ"|ס"מ|סמ|סנטימטרים|סנטימטר|מ(?![\\u0590-\\u05FF])|cm|m(?![a-z]))?`;
const DIM_RE = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*${UNIT_RE}\\s*(?:על|x|X|×|\\*|ב-)\\s*(\\d+(?:[.,]\\d+)?)\\s*${UNIT_RE}`,
  "g",
);

type Unit = "m" | "cm" | undefined;
function unitOf(u?: string): Unit {
  if (!u) return undefined;
  if (/ס"מ|סמ|סנטימטר|cm/.test(u)) return "cm";
  return "m";
}
function toCm(v: number, u: Unit, other?: Unit): { cm: number; guessed: boolean } {
  const unit = u ?? other;
  if (unit === "m") return { cm: Math.round(v * 100), guessed: !u };
  if (unit === "cm") return { cm: Math.round(v), guessed: !u };
  // no unit at all: small numbers are metres, larger are centimetres ("1 על 1" vs "100 על 100")
  return v <= 12 ? { cm: Math.round(v * 100), guessed: true } : { cm: Math.round(v), guessed: true };
}

export function parseDimensions(text: string): Dim[] {
  const t = normalizeNumbers(normalize(text));
  const out: Dim[] = [];
  for (const m of t.matchAll(DIM_RE)) {
    const a = parseFloat(m[1].replace(",", "."));
    const b = parseFloat(m[3].replace(",", "."));
    const ua = unitOf(m[2]);
    const ub = unitOf(m[4]);
    // "3 מטר על 80" — mixed: second unitless number > 12 with first in metres → centimetres
    let wa = toCm(a, ua, ub);
    let hb = toCm(b, ub, ua);
    if (ua === "m" && !ub && b > 12) hb = { cm: Math.round(b), guessed: true };
    if (ub === "m" && !ua && a > 12) wa = { cm: Math.round(a), guessed: true };
    out.push({ widthCm: wa.cm, heightCm: hb.cm, raw: m[0].trim(), guessedUnit: wa.guessed && hb.guessed });
  }
  return out;
}

function parseSingleDim(t: string, label: "רוחב|באורך|אורך" | "גובה"): number | undefined {
  const re = new RegExp(`(?:${label})\\s*(?:של\\s*)?(\\d+(?:[.,]\\d+)?)\\s*${UNIT_RE}`);
  const m = re.exec(t);
  if (!m) return undefined;
  const v = parseFloat(m[1].replace(",", "."));
  return toCm(v, unitOf(m[2])).cm;
}

/* ───────── questions (review round 2, M2): a question names options, it does not choose one ───────── */

/** comparison / advice phrasing — always a question, never a choice */
export const COMPARE_RE =
  /(מה\s*ה?הבדל|ה?הבדלים?\s*בין|(?:מה|איזה|איזו)\s*(?:[\u0590-\u05FF]+\s*)?(?:עדיף|עדיפה)|מה\s*כדאי|מה\s*יותר\s*(?:טוב|כדאי|מתאים|עמיד|יפה|משתלם)|איזה\s*יותר|במה\s*(?:הם\s*|הן\s*)?שונ|לעומת|להשוות|השוואה\s*בין)/;
/** a request phrased as a question ("אפשר ארגז אור?", "אני רוצה אותיות?") is still a statement */
const REQUEST_RE =
  /^(?:אז\s*)?(?:אפשר|ניתן|תוכל[וי]?|בוא[וי]?\s*נ|נלך|תעשו|תוסיפ[וי]|תחליפ[וי]|תשנ[וי])|(?:^|\s)(?:רוצה|רוצים|מעדיפ(?:ה|ים)?|בוחר(?:ת|ים)?|נבחר|ניקח|לשנות\s*ל|במקום)(?=\s|$)/;
/** a stated need before a question in the same sentence ("אני צריך שלט מואר, מה עדיף?") */
const STATEMENT_RE = /(?:^|\s)(?:אני|אנחנו)\s*(?:צריכ|צריך|רוצ|מחפש|מעוניי)|(?:^|\s)(?:צריך|צריכה|צריכים|יש\s*(?:לי|לנו))(?=\s|$)/;

export function isQuestion(sentence: string): boolean {
  return COMPARE_RE.test(sentence) || (/\?\s*$/.test(sentence) && !REQUEST_RE.test(sentence));
}

/** The statement part of a message: question sentences are dropped, except a stated need that leads one. */
export function choiceText(text: string): string {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?;])\s+|\n+/)) {
    if (!sentence.trim()) continue;
    if (!isQuestion(sentence)) {
      out.push(sentence);
      continue;
    }
    for (const part of sentence.split(/\s*,\s*/)) {
      if (STATEMENT_RE.test(part) && !isQuestion(part)) out.push(part);
      else break;
    }
  }
  return out.join(". ");
}

/** The question part of a message (the complement of `choiceText`) — what a comparison answer is about. */
export function questionText(text: string): string {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?;])\s+|\n+/)) {
    if (!sentence.trim() || !isQuestion(sentence)) continue;
    const parts = sentence.split(/\s*,\s*/);
    let i = 0;
    while (i < parts.length - 1 && STATEMENT_RE.test(parts[i]) && !isQuestion(parts[i])) i++;
    out.push(parts.slice(i).join(", "));
  }
  return out.join(" ");
}

/** "רק הלוגו", "רק עם הלוגו", "הלוגו בלבד", "בלי טקסט" */
export const LOGO_ONLY_RE = /(?:^|\s)(?:רק\s*(?:עם\s*)?(?:את\s*)?ה?לוגו|ה?לוגו\s*בלבד|(?:בלי|ללא)\s*(?:טקסט|כיתוב))(?![\u0590-\u05FF])/;

/* ───────── main ───────── */

export function extract(rawText: string, ctx: { lastAsked?: string[]; journey?: Journey } = {}): Extraction {
  const text = normalize(rawText);
  const t = normalizeNumbers(text);
  const lower = t.toLowerCase();
  const asked = new Set(ctx.lastAsked ?? []);
  const ex: Extraction = { intents: {}, dims: [], journeyScores: { "store-sign": 0, banner: 0, parking: 0, "window-decal": 0 }, segmentHints: {} };

  /* intents */
  ex.intents.correction = /(בעצם|טעיתי|התכוונתי|תשנ[והי]\s*ל|שנ[וי]\s*ל|במקום\s|לא,|לא\s+(?=\d)|סליחה,?\s*(?:זה|רציתי))/.test(t);
  ex.intents.unknownNeed = /(לא\s*(?:יודע|יודעת|בטוח|בטוחה)|מה\s*(?:מתאים|כדאי|הכי טוב|אתם ממליצים)|תמליצ[ויה]|ממליצים|עזרה\s*בבחירה|איזה\s*שלט\s*(?:מתאים|כדאי)|אין לי מושג)/.test(t);
  ex.intents.visualization = /(הדמי[יה]|הדמייה|לראות\s*איך|איך\s*(?:זה|הוא|היא)?\s*(?:י?ראה|ייראה|יראה)|סקיצה|הדמיה)/.test(t);
  ex.intents.quote = /(הצעת?\s*מחיר|כמה\s*(?:זה\s*)?(?:עולה|יעלה|עולים)|מחיר|עלות|תמחור|כמה\s*זה)/.test(t);
  ex.intents.handoff = /(נציג|בן\s*אדם|אדם\s*אמיתי|לדבר\s*עם\s*(?:מישהו|מומחה|גדי|איש)|שיחזרו\s*אלי|תחזרו\s*אלי|להתקשר|תתקשרו|תתקשר|טלפון|שיחה\s*טלפונית|איש\s*מכירות)/.test(t);
  if (/(בילבורד|בילבורדים|שלט\s*חוצות|שילוט\s*חוצות|פרסום\s*חוצות|שלט\s*פרסום\s*(?:ענק|בכביש|על\s*הכביש|לצד\s*הכביש))/.test(t)) ex.intents.outOfScope = "billboard";
  else if (/(מסך|מסכים|שלט\s*דיגיטלי|שילוט\s*דיגיטלי|שלט\s*אלקטרוני|שילוט\s*אלקטרוני|וידאו\s*וול|video\s*wall|שלט\s*רץ|לד\s*רץ|לוח\s*לד\s*מתחלף)/i.test(t))
    ex.intents.outOfScope = "digital";
  ex.intents.greeting = /^(היי|הי|שלום|בוקר טוב|ערב טוב|אהלן|hello|hi)[\s!.,]*$/i.test(text);
  ex.intents.yes = /^(כן|בטח|בהחלט|מאשר|מאשרת|אוקיי|אוקי|ok|סגור|מעולה|יאללה|נשמע טוב|כן תודה|כן,? בבקשה|למה לא|קדימה)[\s!.,]*$/i.test(text);
  ex.intents.no = /^(לא|לא תודה|לא צריך|לא,? תודה|עדיף שלא|לא רוצה)[\s!.,]*$/.test(text);
  ex.intents.finish = /(זהו|זה הכל|זה הכול|סיימנו|תסכם|תסכמו|סכם|סיכום|אפשר\s*לסכם)/.test(t);
  ex.intents.restart = /(להתחיל\s*מחדש|מההתחלה|פרויקט\s*חדש|התחל\s*מחדש|נתחיל\s*מחדש|מתחילים\s*מחדש)/.test(t);
  ex.intents.compare = COMPARE_RE.test(t);
  ex.intents.question = ex.intents.compare || text.split(/(?<=[.!?;])\s+|\n+/).some((x) => isQuestion(x));
  // choices (style, material, lighting, installation, files, finishing…) come from statements only — a question that
  // names options ("מה ההבדל בין ארגז אור לאותיות?") never records one of them
  const ct = ex.intents.question ? normalizeNumbers(choiceText(text)) : t;
  const lowerCt = ct.toLowerCase();

  /* journey scoring */
  const sc = ex.journeyScores;
  for (const w of BANNER_STRONG) if (has(t, w)) sc.banner += 4;
  for (const w of BANNER_WEAK) if (has(t, w)) sc.banner += 1;
  for (const w of PARKING_STRONG) if (has(t, w)) sc.parking += 4;
  for (const w of PARKING_WEAK) if (has(t, w)) sc.parking += 1;
  for (const w of STORE_WORDS) if (has(t, w)) sc["store-sign"] += w === "קפה" ? 1 : 3;
  if (/אותיות|ארגז\s*(?:אור|מואר)|לייטבוקס|שלט\s*מואר/.test(t)) sc["store-sign"] += 2;
  sc["window-decal"] = decalScore(t);
  const best = (Object.entries(sc) as [Exclude<Journey, "general">, number][]).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= 2) ex.journey = best[0];
  if (PRIVATE_PARKING.some((w) => has(t, w)) && (sc.parking > 0 || ctx.journey === "parking")) ex.privateParking = true;

  /* window decals: type, side, plain frosted field, vinyl colour */
  ex.decal = sc["window-decal"] >= 7;
  const decalCtx = ex.decal || ctx.journey === "window-decal" || ex.journey === "window-decal";
  if (decalCtx) {
    if (affirmed(ct, PERFORATED_RE) && (ONE_WAY_RE.test(ct) || !PERF_OTHER_RE.test(ct))) ex.decalType = "perforated";
    else if (affirmed(ct, FROSTED_RE)) ex.decalType = "frosted";
    else if (affirmed(ct, FULL_PRINT_RE)) ex.decalType = "full-print";
    else if (affirmed(ct, CUT_VINYL_RE)) ex.decalType = "cut-vinyl";
    else if (asked.has("decalType")) {
      // bare answers to "which film?"
      if (/^(?:ה)?(?:חיתוך|ויניל|אותיות)(?![\u0590-\u05FF])/.test(ct)) ex.decalType = "cut-vinyl";
      else if (/^(?:ה)?(?:הדפסה|מודפס|מלאה|צבעוני)/.test(ct)) ex.decalType = "full-print";
    }
    if (sideIn(ct, SIDE_IN_RE) && !sideIn(ct, SIDE_OUT_RE)) ex.decalSide = "inside";
    else if (sideIn(ct, SIDE_OUT_RE) && !sideIn(ct, SIDE_IN_RE)) ex.decalSide = "outside";
    else if (asked.has("decalSide")) {
      if (/^(?:מ|ב|מה)?(?:פנים|פנימי|פנימית)(?![\u0590-\u05FF])|^מצד\s*פנים/.test(ct)) ex.decalSide = "inside";
      else if (/^(?:מ|ב|מה)?(?:חוץ|חיצוני|חיצונית)(?![\u0590-\u05FF])|^מצד\s*חוץ/.test(ct)) ex.decalSide = "outside";
    }
    if (new RegExp(`${DECAL_STICK}\\s*(?:\\S+\\s*){0,2}?(?:פנימית|פנימה)`).test(ct) && !ex.decalSide) ex.decalSide = "inside";
    if (PLAIN_RE.test(ct) && (ex.decalType === "frosted" || asked.has("text"))) ex.decalPlain = true;
    for (const [re, hex] of VINYL_COLORS) {
      if (re.test(ct)) {
        ex.vinylColor = hex;
        break;
      }
    }
    if (ex.decal) ex.style = "window-decal";
  }

  /* dimensions */
  ex.dims = parseDimensions(text);
  const w = parseSingleDim(t, "רוחב|באורך|אורך");
  const h = parseSingleDim(t, "גובה");
  const installCtx = /(התקנה|מהקרקע|מהרצפה|לתלות|להתקין|יותקן|מותקן|תלוי|קומה)/.test(t);
  if (w) ex.widthCm = w;
  if (h) {
    if (installCtx && /(בגובה|גובה\s*התקנה)/.test(t)) ex.installHeightM = h / 100;
    else ex.heightCm = h;
  }
  // a lone measurement answer to a dimensions question: "2 מטר" → width
  if (!ex.dims.length && !w && !h && asked.has("dims")) {
    const m = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*${UNIT_RE}$`).exec(t);
    if (m) ex.widthCm = toCm(parseFloat(m[1].replace(",", ".")), unitOf(m[2])).cm;
  }

  /* installation height in metres: "בגובה 4 מטר" / "קומה שנייה" */
  const hm = /(?:בגובה|גובה\s*התקנה|גובה\s*של)\s*(?:של\s*)?(\d+(?:[.,]\d+)?)\s*(?:מטר|מ')/.exec(t);
  if (hm && installCtx) ex.installHeightM = parseFloat(hm[1].replace(",", "."));
  if (asked.has("installDetails") && ex.installHeightM === undefined) {
    const ah = /(?:עד|מעל|בערך|כ-?)?\s*(\d+(?:[.,]\d+)?)\s*(?:מטר|מ')/.exec(t);
    if (ah) ex.installHeightM = /מעל/.test(t) ? Math.max(parseFloat(ah[1].replace(",", ".")) + 0.5, 3) : parseFloat(ah[1].replace(",", "."));
    else if (/נמוך|קומת\s*קרקע/.test(t)) ex.installHeightM = 2.5;
  }
  if (/קומה\s*(?:שנייה|שניה|2|שלישית|3|גבוהה)|על\s*הגג|גג\s*המבנה|מנוף|פיגום/.test(t)) ex.installHeightM = Math.max(ex.installHeightM ?? 0, 4);

  /* quantity */
  ex.quantity = parseQuantity(t, asked, decalCtx);

  /* arrow */
  const arrowCtx = /חץ|חצים/.test(ct) || asked.has("text") || asked.has("arrow") || ctx.journey === "parking" || ex.journey === "parking";
  if (/(?:בלי|ללא|אין)\s*חץ/.test(ct)) ex.arrow = "none";
  else if (arrowCtx) {
    if (/(?:שמאלה|לשמאל|שמאל)/.test(ct) && /(?:למעלה|ישר|קדימה)/.test(ct)) ex.arrow = "up-left";
    else if (/(?:ימינה|לימין|ימין)/.test(ct) && /(?:למעלה|ישר|קדימה)/.test(ct)) ex.arrow = "up-right";
    else if (/(?:שמאלה|לשמאל|שמאלית|שמאל)/.test(ct)) ex.arrow = "left";
    else if (/(?:ימינה|לימין|ימנית|ימין)/.test(ct)) ex.arrow = "right";
    else if (/(?:למעלה|ישר|קדימה)/.test(ct) && /חץ/.test(ct)) ex.arrow = "up";
    else if (/למטה/.test(ct) && /חץ/.test(ct)) ex.arrow = "down";
  }

  /* material: first non-negated mention in text order (last one when the user is correcting) */
  const mentions: { pos: number; key: string; label: string }[] = [];
  for (const m of MATERIAL_VOCAB) {
    const re = heWord(m.words, "gi");
    for (const mm of lowerCt.matchAll(re)) {
      const before = lowerCt.slice(Math.max(0, (mm.index ?? 0) - 8), mm.index);
      if (/(לא|בלי|ללא|במקום)\s*$/.test(before)) continue;
      mentions.push({ pos: mm.index ?? 0, key: m.key, label: m.label });
    }
  }
  mentions.sort((a, b) => a.pos - b.pos);
  const pick = ex.intents.correction ? mentions[mentions.length - 1] : mentions[0];
  if (pick) {
    ex.material = pick.label;
    ex.materialKey = pick.key;
  }
  if (ex.materialKey === "banner-mesh" && !/(שמשונית|באנר|מאש|mesh)/.test(lower)) {
    ex.material = undefined;
    ex.materialKey = undefined;
  }

  /* style & lighting */
  if (ex.style === "window-decal") {
    // a window decal: nothing below names its style (a film is not lit, "זכוכית" is not a glass sign)
  } else if (/(הילה|halo|תאורה\s*אחורית|תאורת\s*רקע)/i.test(ct)) {
    ex.style = "halo-letters";
    ex.lighting = "halo";
  } else if (/(ארגז\s*(?:אור|מואר)|לייטבוקס|lightbox|קופסת\s*אור)/i.test(ct)) {
    ex.style = "lightbox";
    ex.lighting = "internal";
  } else if (/ניאון/.test(ct)) {
    ex.style = "neon-flex";
    ex.lighting = "front";
  } else if (/ספייסר|ספיסר/.test(ct) || (/זכוכית/.test(ct) && /שלט/.test(ct) && !/חלון/.test(ct))) {
    ex.style = "glass-spacers";
  } else if (/אותיות/.test(ct)) {
    if (/(לא\s*מוארות|ללא\s*תאורה|בלי\s*תאורה)/.test(ct)) ex.style = "flat-letters";
    else if (/(מוארות|מואר|תאורה|לד)/.test(ct)) ex.style = "channel-letters";
    else ex.style = /תלת|בנויות|3d/i.test(ct) ? "channel-letters" : "flat-letters";
  }
  if (/(לא\s*מואר|ללא\s*תאורה|בלי\s*תאורה|לא\s*צריך\s*תאורה|בלי\s*אור)/.test(ct)) {
    ex.lighting = "none";
    ex.lit = false;
  } else if (/(מואר|מוארת|מוארים|מוארות|תאורה|תאורת|led|לד(?![֐-׿])|לדים|יאיר|שיאיר|בלילה)/i.test(ct)) {
    ex.lit = true;
    if (!ex.lighting && ex.style !== "lightbox") ex.lighting = ex.style === "halo-letters" ? "halo" : "front";
  }
  if (/(3000|לבן\s*חם|אור\s*חם|גוון\s*חם|צהבהב)/.test(ct)) ex.colorTemperatureK = 3000;
  else if (/(4000|ניטרלי|נייטרלי)/.test(ct)) ex.colorTemperatureK = 4000;
  else if (/(6500|6000|לבן\s*קר|אור\s*קר|גוון\s*קר)/.test(ct)) ex.colorTemperatureK = 6500;
  else if (asked.has("lighting") && /^חם/.test(ct)) ex.colorTemperatureK = 3000;
  else if (asked.has("lighting") && /^קר/.test(ct)) ex.colorTemperatureK = 6500;

  /* environment — context the customer states even inside a question ("שמשונית לגדר — מה עדיף?") */
  if (/(בחוץ|חיצוני|חיצונית|לחוץ|חוץ(?![\u0590-\u05FF])|ברחוב|בחזית|לחזית|על\s*ה?גדר|לגדר|בגדר|על\s*ה?חזית|על\s*פיגום|בשמש|גשם|שטח\s*פתוח)/.test(t)) ex.environment = "outdoor";
  else if (/(בפנים|פנימי|פנימית|לפנים|פנים\s*(?:המשרד|החנות|המבנה)|במשרד|בלובי|בקניון|באולם|באירוע|בכנס)/.test(t)) ex.environment = "indoor";
  if (/(גדר|שטח\s*פתוח)/.test(t) && (ctx.journey === "banner" || ex.journey === "banner")) ex.usageNote = "תלייה על גדר / שטח פתוח";
  else if (/(על\s*ה?חזית|לחזית|בחזית|חזית\s*ה?(?:מבנה|בניין|הבניין|המבנה))/.test(t) && (ctx.journey === "banner" || ex.journey === "banner")) ex.usageNote = "תלייה על חזית";

  /* installation */
  if (/(בלי\s*התקנה|ללא\s*התקנה|לא\s*צריך\s*התקנה|לא\s*צריכ[הים]\s*התקנה|נתקין\s*(?:לבד|בעצמנו)|אתקין\s*(?:לבד|בעצמי)|התקנה\s*עצמית|רק\s*משלוח|רק\s*ייצור|איסוף\s*עצמי|אאסוף|נדביק\s*(?:לבד|בעצמנו|אנחנו)|אדביק\s*(?:לבד|בעצמי)|הדבקה\s*עצמית|(?:בלי|ללא)\s*הדבקה|לא\s*צריכ?[הים]?\s*הדבקה)/.test(ct))
    ex.installNeeded = false;
  else if (/(עם\s*התקנה|כולל\s*התקנה|צריך\s*התקנה|צריכ[הים]\s*התקנה|תתקינו|שתתקינו|מתקין|להתקין|התקנה\s*שלכם|התקנה\s*מקצועית|עם\s*הדבקה|כולל\s*הדבקה|צריכ?[הים]?\s*הדבקה|תדביקו|שתדביקו|הדבקה\s*(?:שלכם|מקצועית)|מדביק(?![\u0590-\u05FF]))/.test(ct)) ex.installNeeded = true;
  if (/(יש\s*(?:נקודת\s*)?חשמל|נקודת\s*חשמל\s*קיימת|יש\s*שקע)/.test(t)) ex.electricityPoint = true;
  else if (/(אין\s*(?:נקודת\s*)?חשמל|אין\s*שקע)/.test(t)) ex.electricityPoint = false;
  const surf = /(?:על\s*)?(?:קיר\s*)?(גבס|בלוק|בטון|אבן|זכוכית|עמוד|גדר)/.exec(t);
  if (surf && /(קיר|על\s*ה?(?:גדר|עמוד|זכוכית)|משטח)/.test(t)) ex.surface = surf[1];
  if (/(קיר\s*(?:כהה|שחור|אפור\s*פחם|אפור\s*כהה))/.test(t)) ex.darkWall = true;

  /* design / files */
  if (/(אין\s*(?:לי|לנו)\s*(?:קובץ|עיצוב|גרפיקה)|צריכ?[הים]?\s*(?:עיצוב|מעצב)|תעצבו|שתעצבו|אין\s*עיצוב|בלי\s*עיצוב|לעצב\s*לי|לעצב\s*לנו)/.test(ct)) {
    ex.hasPrintReadyFile = false;
    ex.needsDesign = true;
  } else if (/(יש\s*(?:לי|לנו)\s*(?:קובץ|עיצוב|קבצים|גרפיקה)|קובץ\s*(?:מוכן|להדפסה|וקטורי|סגור)|עיצוב\s*מוכן|קבצים\s*מוכנים|pdf|קובץ\s*ai|\.ai\b|\beps\b)/i.test(ct)) {
    ex.hasPrintReadyFile = true;
  }
  if (/(אין\s*(?:לי|לנו)\s*לוגו|בלי\s*לוגו)/.test(ct)) ex.hasLogo = false;
  else if (/לוגו/.test(ct) && /(יש|מצרף|מצרפת|שלחתי|העליתי|נעלה|אעלה)/.test(ct)) ex.hasLogo = true;
  if (/(אין\s*(?:לי|לנו)?\s*ספר\s*מותג|בלי\s*ספר\s*מותג)/.test(ct)) ex.hasBrandBook = false;
  else if (/(ספר\s*מותג|brand\s*book|מדריך\s*מותג)/i.test(ct)) ex.hasBrandBook = true;
  const url = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]{0,62}(?:\.[a-z0-9-]{2,63})*\.(?:co\.il|org\.il|com|net|org|io|co|il|biz|info|shop|store|app)(?:\/[^\s"'<>]*)?)/i.exec(rawText);
  if (url) ex.websiteUrl = url[1].startsWith("http") ? url[1] : `https://${url[1]}`;

  /* business, branches, segment */
  for (const b of BUSINESS_TYPES) if (b.words.some((wd) => has(t, wd))) { ex.businessType = b.label; break; }
  const br = /(\d+)\s*(?:סניפים|חנויות|נקודות|סניפי)/.exec(t);
  if (br) ex.branches = parseInt(br[1], 10);
  else {
    const wm = new RegExp(`${NUM_WORD_RE.source}\\s*(?:סניפים|חנויות)`).exec(t);
    if (wm) ex.branches = NUMBER_WORDS[wm[1]];
  }
  if (/(רשת\s*(?:של|חנויות|סניפים|ארצית)|כל\s*הסניפים|לכל\s*הסניפים|הסבת\s*מיתוג|ריברנדינג|rebranding|מיתוג\s*מחדש\s*לרשת)/i.test(t)) ex.chainHint = true;
  if (/(מנהל[ת]?\s*רכש|רכש|מכרז|ספק\s*מאושר|הזמנת\s*רכש|הצעה\s*רשמית)/.test(t)) ex.segmentHints.procurement = true;
  if (/(אני\s*מעצב|אני\s*מעצבת|סטודיו\s*לעיצוב|משרד\s*פרסום|אדריכל|אדריכלית|עבור\s*לקוח\s*שלי|ללקוח\s*שלי)/.test(t)) ex.segmentHints.designer = true;
  if (/(דחוף|בדחיפות|בהקדם|הכי\s*מהר|עד\s*מחר|השבוע|asap)/i.test(t)) ex.urgency = "urgent";

  /* sign text (after the choices: a bare answer that is really a choice is not the wording) */
  const i = ex.intents;
  const bareAllowed =
    !ex.dims.length && !ex.widthCm && !ex.heightCm && !ex.quantity && (!ex.journey || ex.journey === ctx.journey) &&
    !(i.question || i.compare || i.correction || i.unknownNeed || i.visualization || i.quote || i.handoff || i.outOfScope || i.greeting || i.yes || i.no || i.finish || i.restart) &&
    // an answer that names a style, a light colour or the installation is not the sign's wording ("לבן חם")
    !ex.style && !ex.colorTemperatureK && ex.installNeeded === undefined &&
    !ex.decalType && !ex.decalSide && !ex.decalPlain && !(ex.vinylColor && ctx.journey === "window-decal") &&
    !/(אני|צריך|צריכה|רוצה|אפשר|יש\s*לי|תודה|\?)/.test(text);
  ex.logoOnly = LOGO_ONLY_RE.test(t);
  ex.text = parseSignText(text, bareAllowed ? asked : new Set());

  /* city — a bare short answer counts only right after the city was asked and when nothing else was understood */
  const otherFacts =
    ex.dims.length || ex.widthCm || ex.quantity || ex.text || ex.material || ex.style || ex.lighting || ex.colorTemperatureK ||
    ex.installNeeded !== undefined || ex.installHeightM !== undefined || ex.electricityPoint !== undefined || ex.surface ||
    ex.hasPrintReadyFile !== undefined || ex.businessType || ex.decalType || ex.decalSide || ex.decalPlain ||
    Object.values(ex.intents).some(Boolean);
  ex.city = parseCity(text, otherFacts ? new Set() : asked);

  /* finishing */
  if (/(בלי\s*טבעות|ללא\s*טבעות|לא\s*צריך\s*טבעות)/.test(ct)) ex.grommets = false;
  else if (/טבעות/.test(ct) || (asked.has("finishing") && ex.intents.yes)) {
    ex.grommets = true;
    if (/(למעלה|עליון|רק\s*בצד\s*העליון)/.test(ct)) ex.grommetsWhere = "top";
    else if (/(היקפי|מסביב|בכל\s*הצדדים|בכל\s*ההיקף|בפינות)/.test(ct)) ex.grommetsWhere = "perimeter";
  }
  if (/כיס\s*(?:ל)?מוט|שרוול/.test(ct)) ex.grommetsWhere = "pole-pocket";
  if (/(בלי|ללא|לא\s*צריך)\s*מחזיר\s*אור/.test(ct)) ex.reflective = false;
  else if (/(מחזיר\s*אור|זוהר|רפלקטיבי)/.test(ct)) ex.reflective = true;
  if (/(בלי|ללא|לא\s*צריך)\s*(?:חורי|חורים)/.test(ct)) ex.mountingHoles = false;
  else if (/(חורי\s*עיגון|חורים|קדחים|לקדוח)/.test(ct)) ex.mountingHoles = true;
  if (/(דו[\s-]?צדדי|שני\s*צדדים|משני\s*הצדדים)/.test(ct)) ex.doubleSided = true;
  if (/(רוח|גדר\s*ארוכה|גדרות|פיגום|בגובה\s*רב|קומה\s*גבוהה|חשוף)/.test(t)) ex.windExposed = true;

  /* conflicting / suspicious sizes */
  const allDims = ex.dims;
  for (const d of allDims) {
    if (d.widthCm < 5 || d.heightCm < 5 || d.widthCm > 5000 || d.heightCm > 5000) ex.suspiciousDims = d;
  }
  return ex;
}

/** Prefixes that start real place names with "ב" — never stripped as the preposition ("בני ברק", "בית שאן", "באר שבע"). */
const B_PLACE = /^(?:בני|בית|באר|בת|בנימינה|בוסתן|ביר|בסמ"ה|בועיינה|בקעת)(?![\u0590-\u05FF])/;

/**
 * Installation city from free text: a known city anywhere ("בתל אביב", "בחיפה"), "בעיר/ביישוב X", or — only right after
 * the city was asked — a short bare answer ("קריית טבעון"). No gazetteer beyond the short CITIES list.
 */
export function parseCity(rawText: string, asked: Set<string> = new Set()): string | undefined {
  const text = normalize(rawText);
  for (const c of CITIES) if (has(text, c)) return c === "פתח תקוה" ? "פתח תקווה" : c;
  const m = /(?:^|\s)(?:בעיר|ביישוב|בישוב|במושב|בקיבוץ)\s+([\u0590-\u05FF][\u0590-\u05FF"'-]*(?:\s+[\u0590-\u05FF][\u0590-\u05FF"'-]*)?)/.exec(text);
  if (m) return m[1].trim();
  if (asked.has("installCity")) {
    const bare = text.replace(/[.!?,]+$/, "").trim();
    const words = bare.split(/\s+/);
    const noise = /(?:^|\s)(?:לא|כן|אין|יש|דלג|יודע|יודעת|בטוח|בטוחה|אחר|בהמשך|לשנות|לשלוח|בקשה|הצעת|מחיר|פרט|נציג|תודה|זהו|סיכום|עוד|רגע)(?=\s|$)/;
    if (bare && words.length <= 3 && /^[\u0590-\u05FF"'\s-]+$/.test(bare) && !noise.test(bare)) {
      // "בקריית טבעון" → "קריית טבעון", but keep "בית שאן" / "בני ברק"
      return /^ב[\u0590-\u05FF]{3,}/.test(bare) && !B_PLACE.test(bare) ? bare.slice(1) : bare.startsWith("בב") ? bare.slice(1) : bare;
    }
  }
  return undefined;
}

function parseQuantity(t: string, asked: Set<string>, decal = false): number | undefined {
  const NOUN = decal
    ? "(?:שלטים|יחידות|יחידה|יח'|יח|עותקים|חתיכות|כאלה|כאלו|מהם|מהן|זגוגיות|זגוגית|חלונות|חלונות\\s*ראווה|ויטרינות|ויטרינה|מדבקות|מדבקה|שמשות|דלתות|חלקים|פאנלים|פנלים)"
    : "(?:שלטים|שלט|יחידות|יחידה|יח'|יח|שמשוניות|באנרים|עותקים|פריטים|חתיכות|דגלים|כאלה|כאלו|מהם|מהן)";
  const m1 = new RegExp(`(\\d{1,5})\\s*${NOUN}(?![\\u0590-\\u05FF])`).exec(t);
  if (m1) return parseInt(m1[1], 10);
  const m2 = /כמות\s*(?:של\s*)?:?\s*(\d{1,5})/.exec(t) || /(?:^|\s)[x×](\d{1,4})(?:\s|$)/.exec(t);
  if (m2) return parseInt(m2[1], 10);
  const m3 = new RegExp(`${NUM_WORD_RE.source}\\s*${NOUN}`).exec(t);
  if (m3) return NUMBER_WORDS[m3[1]];
  if (/(?:^|\s)(?:שלט|שמשונית|באנר)\s*(?:אחד|אחת)(?![֐-׿])/.test(t)) return 1;
  if (decal && /(?:^|\s)ה?(?:חלון|ויטרינה|זגוגית|מדבקה|דלת)\s*(?:אחד|אחת)(?![֐-׿])/.test(t)) return 1;
  if (decal && /זוג\s*(?:חלונות|ויטרינות|זגוגיות|דלתות)/.test(t)) return 2;
  if (/זוג\s*(?:שלטים|שמשוניות)/.test(t)) return 2;
  if (asked.has("quantity") || asked.has("panes")) {
    const bare = /^\s*(\d{1,5})\s*$/.exec(t);
    if (bare) return parseInt(bare[1], 10);
    const word = new RegExp(`^\\s*${NUM_WORD_RE.source}\\s*$`).exec(t);
    if (word) return NUMBER_WORDS[word[1]];
  }
  return undefined;
}

const TEXT_STOP =
  /\s*(?:,|\.(?!\w)|!|\?|;)|\s+(?:עם\s+חץ|וחץ|חץ|ו?בגודל|ו?במידה|במידות|ו?מפח|ו?מאלוקובונד|ו?מפרספקס|ו?מזכוכית|ו?על\s+רקע|בצבע|באותיות|ו?בכמות|\d+\s*(?:על|x|X|×)|ש?יהיה\s+מואר|מואר|ו?בלי\s+חץ|ו?ללא\s+חץ|ו?על\s+ה?(?:חלון|חלונות|זכוכית|ויטרינה|דלת|זגוגית)|ו?(?:מבפנים|מבחוץ)|ו?בויניל|ו?בחיתוך|ו?ב?מדבק(?:ה|ות))/;

export function parseSignText(rawText: string, asked: Set<string> = new Set()): string | undefined {
  const text = normalize(rawText);
  // 1. quoted text
  const q = /(?:^|[\s:(])["'](.{1,80}?)["'](?=$|[\s.,!?;:)])/.exec(text);
  if (q && !/^(מ|ס"מ)$/.test(q[1])) return clean(q[1]);
  // 2. after a "written" marker
  const m = /(?:שיהיה\s+כתוב|שיהיה\s+רשום|יהיה\s+כתוב|יהיה\s+רשום|עם\s+הכיתוב|הכיתוב\s+(?:יהיה\s+)?|הטקסט\s+(?:יהיה\s+)?|ייכתב|שייכתב|כתוב\s+(?:עליו|עליהם|עליה)?\s*|רשום\s+(?:עליו|עליהם)?\s*|עם\s+השם|שם\s+העסק\s+(?:הוא\s+)?|העסק\s+(?:שלי\s+)?נקרא|החנות\s+(?:שלי\s+)?נקראת)\s*[:-]?\s*(.+)$/.exec(text);
  if (m) {
    const cut = m[1].split(TEXT_STOP)[0];
    const v = clean(cut);
    if (v && v.length <= 60) return v;
  }
  // 3. direct answer to "what should be written?"
  if (asked.has("text")) {
    const cut = text.split(TEXT_STOP)[0];
    const v = clean(cut.replace(/^(?:שיהיה\s+כתוב|כתוב|הכיתוב|טקסט)\s*:?\s*/, ""));
    if (v && v.length <= 60 && !/[?]/.test(text) && !/^(לא יודע|לא בטוח|אין)/.test(v) && !LOGO_ONLY_RE.test(` ${text}`)) return v;
  }
  return undefined;
}

function clean(s: string): string {
  return s
    .replace(/^["'\s:-]+|["'\s.,!:-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Human readable echo for dims — engine OUTPUT only (never a spec value: it carries bidi isolates) */
export function fmtDims(w?: number, h?: number): string {
  if (!w || !h) return "";
  // width first in an RTL line: the numbers sit in an LTR isolate, the unit after it (review round 2, M5)
  if (w % 100 === 0 && h % 100 === 0) return `${isoLtr(`${w / 100} × ${h / 100}`)} מ׳`;
  if (w % 10 === 0 && h % 10 === 0 && w >= 100 && h >= 100) return `${isoLtr(`${w / 100} × ${h / 100}`)} מ׳`;
  return `${isoLtr(`${w} × ${h}`)} ס״מ`;
}
