import { categories, categoryHref, productHref, products } from "@/lib/catalog";
import { guideHref, guides } from "@/data/guides";

/** עמודים סטטיים ציבוריים — מקור יחיד ל-sitemap ול-llms.txt. אין כאן /admin, /api או /project/*. */
export const staticRoutes: Array<{ path: string; title: string; description: string }> = [
  { path: "/", title: "דף הבית", description: "מאגרית מימד — תכנון, ייצור והתקנת שילוט, ו־Magarit Studio לאפיון והדמיה בשיחה." },
  { path: "/studio", title: "Magarit Studio", description: "שיחה עם עוזר AI לאפיון שילוט, הדמיה רעיונית וסיכום פרויקט לבדיקת הצוות." },
  { path: "/signage", title: "פתרונות שילוט", description: "הקטלוג: 12 קטגוריות ו־126 פריטים עם מפרט, חומרים, שיטת תמחור ומסלול הזמנה." },
  { path: "/projects", title: "פרויקטים ארציים", description: "הסבת מיתוג והחלפת שילוט ארצית לרשתות: דואר ישראל, בזק, פלאפון, שקם אלקטריק." },
  { path: "/guides", title: "מדריכים", description: "שבעה מדריכים מקצועיים לבחירת שילוט, חומרים, קבצים וגורמי מחיר." },
  { path: "/faq", title: "שאלות נפוצות", description: "תהליך, הדמיות ו־AI, קבצים ופרטיות, מסלולי הזמנה, התקנה, אחריות והיתר." },
  { path: "/about", title: "החברה", description: "מאגרית מימד בהובלת גדי הלפרין: מעל 30 שנות ניסיון בתכנון, ייצור והתקנת שילוט." },
  { path: "/contact", title: "צור קשר", description: "טלפון, דוא״ל וטופס פנייה." },
  { path: "/ai-transparency", title: "שקיפות AI", description: "מה עושה ה־AI, מה בודק הצוות, ומה ההדמיה אינה." },
  { path: "/privacy", title: "מדיניות פרטיות", description: "איך נאספים ומשמשים פרטים וקבצים." },
  { path: "/terms", title: "תנאי שימוש", description: "תנאי השימוש באתר ובסטודיו." },
  { path: "/accessibility", title: "הצהרת נגישות", description: "מידע על נגישות האתר." },
];

export interface SitemapEntry {
  path: string;
  lastModified?: string;
}

/** כל ה-URLs הקנוניים לאינדוקס. lastModified רק היכן שהתאריך אמיתי (מדריכים). */
export function allRoutes(): SitemapEntry[] {
  return [
    ...staticRoutes.map((r) => ({ path: r.path })),
    ...categories.map((c) => ({ path: categoryHref(c) })),
    ...products.map((p) => ({ path: productHref(p) })),
    ...guides.map((g) => ({ path: guideHref(g), lastModified: g.dateModified })),
  ];
}
