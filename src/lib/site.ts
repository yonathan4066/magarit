/**
 * מקור אמת יחיד לעובדות העסקיות של מאגרית מימד.
 * כל עובדה כאן מגיעה ממסמכי המקור (source-materials/). אין להוסיף עובדות שלא סופקו.
 * שדה `verify` מסמן פרטים שמומלץ לאמת מול החברה לפני השקה ציבורית (ראו DECISIONS.md).
 */

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export const business = {
  legalName: "מאגרית מימד עבודות שילוט בע״מ",
  shortName: "מאגרית מימד",
  brandLatin: "Magarit Meimad",
  studioName: "Magarit Studio",
  tagline: "תכנון, ייצור והתקנת שילוט",
  leader: { name: "גדי הלפרין", role: "מוביל החברה" },
  experienceYears: 30, // "מעל 30 שנות ניסיון" — source: 01-project-brief-full.md §4
  experienceLabel: "מעל 30 שנות ניסיון",
  /** טופס יצירת קשר — יעד הפניות בשלב הראשון (source: brief §20, §25) */
  leadsEmail: "magarit4066@gmail.com",
  phone: { display: "050-5365460", e164: "+972505365460", verify: true }, // source: quote letterhead (Drive)
  companyId: { label: "ח.פ", value: "512877309", verify: true }, // source: quote letterhead (Drive)
  address: { street: "אברהם קרן 36", city: null as string | null, verify: true }, // city not stated in sources
  /** Terms stated on the company's own quote document (Drive, 08.10.2026) */
  statedTerms: {
    warrantyLighting: "12 חודשים על מערכת התאורה וספקי הכוח",
    warrantyStructure: "24 חודשים על הקונסטרוקציה וההתקנה",
    leadTimeExample: "עד 21 ימי עבודה מאישור הסקיצה וקבלת מקדמה (בהצעה לדוגמה; משתנה לפי פרויקט)",
    paymentExample: "50% מקדמה עם אישור ההזמנה, 50% עם סיום ההתקנה (בהצעה לדוגמה)",
    approvalFlow: "סקיצה גרפית והדמיה נשלחות לאישור הלקוח לפני תחילת הייצור",
    notIncluded: "אגרת שילוט והיתר מהרשות המקומית, ועבודות חשמל מעבר לחיבור השלט לנקודה קיימת",
    sourceNote: "מתוך הצעת מחיר לדוגמה של החברה. אינו מחייב לכל פרויקט — כל הצעה מפרטת תנאים משלה.",
  },
} as const;

/** לקוחות החברה — source: brief §4. מוצגים כשמות (טיפוגרפיה), לא כלוגואים, עד לקבלת הרשאת שימוש. */
export const clients = [
  "בזק",
  "דואר ישראל",
  "משטרת ישראל",
  "אלקטרה",
  "פלאפון",
  "שקם אלקטריק",
  "טורנדו",
  "ACE",
] as const;

/** פרויקטי מיתוג/החלפת שילוט בפריסה ארצית — source: brief §4 (ללא מספרים שלא סופקו) */
export const nationalProjects = [
  { client: "דואר ישראל", summary: "החלפת כל השילוט בארץ במסגרת המיתוג החדש" },
  { client: "בזק", summary: "החלפת שילוט ומיתוג בפריסה ארצית" },
  { client: "פלאפון", summary: "החלפת שילוט ומיתוג בפריסה ארצית" },
  { client: "שקם אלקטריק", summary: "החלפת שילוט ומיתוג בפריסה ארצית" },
] as const;

/** תחומי עיסוק — source: brief §4 */
export const services = [
  "ארגזים מוארים",
  "אותיות תלת־ממד",
  "אותיות מוארות",
  "שמשוניות",
  "מדבקות בפורמט רחב",
  "אותיות בחיתוך CNC",
  "שלטי זכוכית עם ספייסרים",
  "שילוט לחנויות ולעסקים",
  "שלטי הכוונה",
  "שילוט לחניונים",
  "פתרונות מיתוג ושילוט בהתאמה אישית",
] as const;

/** מה החברה אינה עושה — source: brief §4. הסוכן מפנה הלאה בנימוס. */
export const notServices = ["שילוט חוצות פרסומי (בילבורדים)", "שילוט אלקטרוני ומסכים דיגיטליים"] as const;

export const nav = [
  { href: "/studio", label: "Magarit Studio" },
  { href: "/signage", label: "פתרונות שילוט" },
  { href: "/projects", label: "פרויקטים" },
  { href: "/about", label: "החברה" },
  { href: "/guides", label: "מדריכים" },
  { href: "/contact", label: "צור קשר" },
] as const;

/** האם מצב הדגמה פעיל לאינטגרציה (ללא מפתח API). לשימוש בצד שרת בלבד. */
export function integrationMode(envKey: string | undefined): "live" | "mock" {
  return envKey && envKey.trim().length > 0 ? "live" : "mock";
}
