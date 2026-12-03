import type { Metadata } from "next";
import { business } from "@/lib/site";

interface PageMetaInput {
  /** כותרת העמוד — תקבל אוטומטית את הסיומת "| מאגרית מימד" מה-template הראשי */
  title: string;
  description: string;
  /** נתיב יחסי קנוני, למשל "/signage/lightboxes" */
  path: string;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  keywords?: string[];
  /** אם לא סופק — נעשה שימוש ב-opengraph-image הקרוב ביותר בעץ הנתיבים */
  image?: string;
  noindex?: boolean;
}

/**
 * generateMetadata אחיד: title + description + canonical + Open Graph + Twitter.
 * חשוב: openGraph בעמוד מחליף (shallow) את זה של ה-layout, לכן כל השדות המשותפים נקבעים כאן מחדש.
 */
export function pageMetadata(m: PageMetaInput): Metadata {
  return {
    title: m.title,
    description: m.description,
    keywords: m.keywords,
    alternates: { canonical: m.path },
    robots: m.noindex ? { index: false, follow: true } : undefined,
    openGraph: {
      type: m.type ?? "website",
      locale: "he_IL",
      siteName: business.shortName,
      url: m.path,
      title: m.title,
      description: m.description,
      ...(m.type === "article" ? { publishedTime: m.publishedTime, modifiedTime: m.modifiedTime ?? m.publishedTime, authors: [business.legalName] } : {}),
      ...(m.image ? { images: [{ url: m.image }] } : {}),
    },
    twitter: { card: "summary_large_image", title: m.title, description: m.description, ...(m.image ? { images: [m.image] } : {}) },
  };
}
