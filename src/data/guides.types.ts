import type { QA } from "@/lib/seo/jsonld";

/**
 * מבנה תוכן למדריכים. טקסט בשורה תומך ב-`[טקסט](/נתיב)` לקישורים פנימיים וב-`**הדגשה**`.
 */
export type GuideBlock =
  | { t: "p"; text: string }
  | { t: "h3"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "ol"; items: string[] }
  | { t: "table"; caption: string; head: string[]; rows: string[][] }
  | { t: "callout"; title: string; text: string };

export interface GuideSection {
  id: string;
  h2: string;
  blocks: GuideBlock[];
}

export interface Guide {
  slug: string;
  /** H1 — מנוסח כשאלה כפי שמחפשים אותה */
  title: string;
  /** <title> */
  metaTitle: string;
  description: string;
  /** תשובה ישירה בראש המאמר (AEO) — 40–70 מילים */
  answer: string;
  datePublished: string;
  dateModified: string;
  readingMinutes: number;
  keywords: string[];
  sections: GuideSection[];
  faq: QA[];
  /** slugs של קטגוריות ומוצרים לקישור "להמשך קריאה/בחירה" */
  relatedCategories: string[];
  relatedProducts: string[];
  /** הנחיה קצרה ל-Studio בסוף המאמר */
  studioPrompt: string;
}
