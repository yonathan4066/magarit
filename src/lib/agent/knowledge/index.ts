/**
 * בסיס הידע המקצועי של יועץ השילוט (NG §13).
 * מקורות: catalog.json (חומרים/תיאורים/טיפים), source-materials/03-quote-letterhead-extract.md (מפרט טכני מהצעת החברה),
 * source-materials/02-catalog-200-usage-guide.md. אמירות מקצועיות כלליות שאינן מופיעות במקורות החברה מסומנות verified:false —
 * הן מוצגות ללקוח כהסבר כללי בלבד ולעולם לא כהתחייבות.
 * מה שחסר (מחירים, זמני ייצור, מגבלות גודל מאושרות) מסומן במפורש ב-`knownGaps` ואסור להשלים אותו בניחוש.
 */

export type Suitability = "indoor" | "outdoor" | "both";

export interface MaterialInfo {
  key: string;
  label: string;
  aliases: string[];
  suitability: Suitability;
  summary: string;
  pros: string[];
  cons: string[];
  /** catalog product ids where the material appears */
  products: number[];
  source: string;
  /** false = general industry knowledge, not confirmed by Magarit sources */
  verified: boolean;
}

export const materials: MaterialInfo[] = [
  {
    key: "alucobond",
    label: "אלוקובונד 3 מ״מ",
    aliases: ["אלוקובונד", "אלוקבונד", "אלקובונד", "acm", "alucobond", "דיבונד"],
    suitability: "both",
    summary: "לוח מרוכב: שתי שכבות אלומיניום דקות עם ליבה — שטוח, קשיח ועמיד לחוץ.",
    pros: ["לא מחליד", "קל להתקנה", "נראה נקי ושטוח", "מתאים להדפסת UV ישירה"],
    cons: ["פחות מתאים לשימוש זמני וזול"],
    products: [33, 108, 194, 24, 40, 4],
    source: "מדריך השימוש (מוצר 108): 'אלוקובונד 3 מ״מ במקום פח: לא מחליד, קל יותר להתקנה ונראה נקי יותר'; קטלוג 33",
    verified: true,
  },
  {
    key: "sheet-metal",
    label: "פח מגולוון",
    aliases: ["פח", "פח מגולוון", "ברזל"],
    suitability: "outdoor",
    summary: "פח מגולוון על מסגרת — פתרון קלאסי לשילוט חוץ.",
    pros: ["חסכוני", "מוכר ונפוץ לשילוט חוץ"],
    cons: ["בשלטים גדולים (כמו 1×1 מ׳) כבד יותר ופחות נקי מאלוקובונד", "חשוף לחלודה בקצוות ובחורים לאורך זמן"],
    products: [32, 108],
    source: "קטלוג 32, 108; מדריך השימוש (השוואה לאלוקובונד)",
    verified: true,
  },
  {
    key: "perspex",
    label: "פרספקס (אקריל)",
    aliases: ["פרספקס", "אקריל", "אקריליק", "plexiglass", "plexi"],
    suitability: "both",
    summary: "לוח אקרילי שקוף או חלבי — לשלטי ספייסרים, חזיתות לארגזי אור ואותיות CNC.",
    pros: ["מראה יוקרתי ונקי", "קל משקל יחסית לזכוכית", "מתאים להדפסה אחורית ולתאורה (חלבי)"],
    cons: ["רגיש לשריטות יותר מזכוכית"],
    products: [48, 22, 2, 19],
    source: "קטלוג 2, 22, 47 (טיפ: חלופת פרספקס לזכוכית לקיר גבס/משלוח), 48",
    verified: true,
  },
  {
    key: "glass",
    label: "זכוכית מחוסמת",
    aliases: ["זכוכית", "זכוכית מחוסמת"],
    suitability: "both",
    summary: "זכוכית מחוסמת אקסטרה-קליר 6–10 מ״מ עם הדפסת UV אחורית, מורחקת מהקיר בספייסרים.",
    pros: ["מראה יוקרתי במיוחד", "עמידה לשריטות"],
    cons: ["כבדה — פחות מתאימה לקיר גבס רגיש", "משלוח רגיש יותר"],
    products: [47],
    source: "קטלוג 47 (כולל המלצת חלופת פרספקס 48)",
    verified: true,
  },
  {
    key: "aluminum",
    label: "אלומיניום",
    aliases: ["אלומיניום", "אלומניום"],
    suitability: "both",
    summary: "פרופילים ודפנות לאותיות בנויות וארגזי אור, או לוחות 1.5–3 מ״מ לשלטים שטוחים.",
    pros: ["לא מחליד", "צביעה בתנור בגוון RAL לבחירה"],
    cons: [],
    products: [16, 34, 35, 194],
    source: "קטלוג 16, 34, 35; הצעת החברה: 'דפנות אלומיניום 0.8–1 מ״מ צבועות בתנור'",
    verified: true,
  },
  {
    key: "stainless",
    label: "נירוסטה",
    aliases: ["נירוסטה", "נירוסטא", "stainless"],
    suitability: "both",
    summary: "אותיות תלת-ממד מנירוסטה מוברשת או מראה.",
    pros: ["מראה יוקרתי ועמיד"],
    cons: [],
    products: [21, 17],
    source: "קטלוג 21",
    verified: true,
  },
  {
    key: "pvc",
    label: "PVC מוקצף / פוליגל",
    aliases: ["pvc", "פי וי סי", "פוליגל", "פי.וי.סי"],
    suitability: "both",
    summary: "לוחות PVC מוקצף או פוליגל — קלים ומשתלמים, מתאימים לשימוש זמני או לאותיות CNC.",
    pros: ["קל ומשתלם", "מתאים לשילוט זמני"],
    cons: ["פחות עמיד לשימוש חוץ ארוך טווח מאלוקובונד (כללי)"],
    products: [42, 23],
    source: "קטלוג 42, 23",
    verified: false,
  },
  {
    key: "kappa",
    label: "קאפה",
    aliases: ["קאפה", "קאפא", "kapa", "foam board"],
    suitability: "indoor",
    summary: "לוח קצף קל לשימוש פנים.",
    pros: ["קל ומשתלם לפנים"],
    cons: ["לא מתאים לחוץ — לחוץ עדיף PVC"],
    products: [56],
    source: "לשונית תהליך השיחה בקטלוג: 'קאפה -> PVC לחוץ'",
    verified: true,
  },
  {
    key: "vinyl",
    label: "ויניל (מדבקה)",
    aliases: ["ויניל", "מדבקה", "מדבקות", "סטיקר"],
    suitability: "both",
    summary: "ויניל פולימרי מודפס או בחיתוך — על לוחות, חלונות וקירות.",
    pros: ["גמיש לשימושים רבים"],
    cons: [],
    products: [33, 108],
    source: "קטלוג 33, 108",
    verified: true,
  },
  {
    key: "banner-flex",
    label: "שמשונית PVC (פלקס) 440–510 גרם",
    aliases: ["שמשונית", "פלקס", "flex", "באנר"],
    suitability: "both",
    summary: "יריעת PVC מודפסת בפורמט רחב עם הלחמת שוליים וטבעות מתכת.",
    pros: ["משתלם לשטחים גדולים", "קל לתלייה על גדר, חזית או פיגום"],
    cons: ["באזורים חשופי רוח עלול להיקרע — שם עדיפה רשת מאש"],
    products: [64],
    source: "קטלוג 64 (כולל המלצת מאש לאזורים חשופי רוח)",
    verified: true,
  },
  {
    key: "banner-mesh",
    label: "רשת מאש מחוררת",
    aliases: ["מאש", "mesh", "רשת"],
    suitability: "outdoor",
    summary: "רשת PVC מחוררת שמעבירה רוח — לגדרות ארוכות ולגובה.",
    pros: ["מפחיתה עומס רוח וסיכון קריעה"],
    cons: ["הגרפיקה פחות רוויה מיריעה אטומה (כללי)"],
    products: [66, 68],
    source: "קטלוג 66",
    verified: true,
  },
  {
    key: "banner-blockout",
    label: "בלוקאאוט (אטום לאור, דו-צדדי)",
    aliases: ["בלוקאאוט", "blockout", "בלוק אאוט", "דו צדדי", "דו-צדדי"],
    suitability: "both",
    summary: "שמשונית 610–650 גרם עם ליבה שחורה — להדפסה דו-צדדית ללא שקיפות.",
    pros: ["אין 'שקיפות' של הצד השני", "מתאים לתלייה באמצע חלל"],
    cons: ["כבדה יותר משמשונית רגילה"],
    products: [65],
    source: "קטלוג 65",
    verified: true,
  },
  {
    key: "wood",
    label: "עץ",
    aliases: ["עץ", "mdf", "אלון"],
    suitability: "both",
    summary: "עץ מלא בחריטת CNC או אותיות עץ — למראה כפרי/בוטיק.",
    pros: ["מראה חם וטבעי"],
    cons: ["דורש טיפול/צבע חוץ לשימוש בחוץ (כללי)"],
    products: [36, 27],
    source: "קטלוג 36, 27",
    verified: false,
  },
];

export interface LightingInfo {
  mode: "none" | "front" | "halo" | "internal" | "neon";
  label: string;
  explain: string;
  products: number[];
  verified: boolean;
}

export const lighting: LightingInfo[] = [
  { mode: "front", label: "תאורה חזיתית (Front-Lit)", explain: "האור יוצא דרך חזית הפרספקס של כל אות — נראות מקסימלית בלילה.", products: [16], verified: true },
  { mode: "halo", label: "תאורת הילה (Halo)", explain: "האור מוקרן לאחור על הקיר ויוצר הילה עדינה סביב האותיות — מראה יוקרתי בלי סנוור.", products: [17], verified: true },
  { mode: "internal", label: "ארגז אור", explain: "תאורת LED בתוך ארגז עם חזית חלבית — אור אחיד על כל השטח.", products: [2, 3, 5], verified: true },
  { mode: "neon", label: "ניאון LED גמיש", explain: "צינורית LED גמישה על לוח פרספקס — מראה ניאון בלי זכוכית וגז.", products: [26], verified: true },
  { mode: "none", label: "ללא תאורה", explain: "שלט לא מואר — אפשר להוסיף בהמשך פנסי זרוע חיצוניים.", products: [33, 46], verified: true },
];

export const colorTemperatures = [
  { k: 3000 as const, label: "לבן חם 3000K", note: "אווירה חמה ונעימה — נפוץ בתאורת הילה ובבוטיק" },
  { k: 4000 as const, label: "לבן ניטרלי 4000K", note: "מאוזן ונקי — מופיע במפרטי החברה לשילוט חוץ ופנים" },
  { k: 6500 as const, label: "לבן קר 6500K", note: "בוהק וחד — נראות גבוהה מרחוק" },
];

/** דרישות קבצים להדפסה/ייצור — כלליות (אין מסמך preflight רשמי של החברה). */
export const printFileRequirements = {
  verified: false,
  items: [
    "לוגו וטקסט — עדיף קובץ וקטורי (AI / PDF / SVG / EPS) עם פונטים מומרים לקווים.",
    "תמונות — ברזולוציה מספקת לגודל ההדפסה בפועל; קבצי JPG/PNG קטנים מהאינטרנט בדרך כלל אינם מספיקים לפורמט רחב.",
    "גלישות הדפסה (Bleed) סביב הגרפיקה ומרווח בטיחות מהקצוות ומהטבעות.",
    "צבעי מותג — לפי ספר המותג (קודי Pantone / CMYK) אם קיים.",
  ],
  reviewNote: "כל קובץ עובר בדיקה מקצועית של צוות מאגרית לפני ייצור (Preflight).",
};

/** מושגים שהיועץ מסביר בפעם הראשונה (Brand voice: מסבירים מונח מקצועי). */
export const glossary: Record<string, string> = {
  ספייסרים: "ספייסרים — מרווחנים שמרחיקים את השלט מהקיר",
  אלוקובונד: "אלוקובונד — לוח אלומיניום מרוכב, קל ולא מחליד",
  הילה: "תאורת הילה — אור שמוקרן לאחור על הקיר סביב האותיות",
  טבעות: "טבעות — עיניות מתכת בשולי השמשונית לקשירה ולתלייה",
  מאש: "מאש — יריעה מחוררת שמעבירה רוח",
  "מחזיר אור": "מחזיר אור — יריעה שמחזירה את אור הפנסים בלילה",
};

/** עובדות שחסרות במקורות — אסור להשלים בניחוש (NG §13: "סמן כמידע שצריך להשלים"). */
export const knownGaps = [
  "מחירון בסיס למוצרים (אין — כל הצעה נבנית ע״י צוות מאגרית)",
  "זמני ייצור ואספקה כלליים (קיים רק דוגמה מהצעה ספציפית)",
  "מגבלות גודל ייצור מאושרות לכל מוצר",
  "אזורי שירות והתקנה",
];

export function findMaterial(text: string): MaterialInfo | undefined {
  const t = text.toLowerCase();
  return materials.find((m) => m.aliases.some((a) => t.includes(a.toLowerCase())) || t.includes(m.label.toLowerCase()));
}

export function materialByKey(key: string): MaterialInfo | undefined {
  return materials.find((m) => m.key === key);
}
