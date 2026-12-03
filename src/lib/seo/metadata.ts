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
  /**
   * ברירת מחדל: תמונת המותג מ-/opengraph-image. `null` = לא להגדיר images כאן, כדי ש-opengraph-image
   * שבתוך אותו segment (למשל עמוד מוצר) ייכנס אוטומטית. חייבים להגדיר זאת במפורש: openGraph של עמוד
   * מחליף את ה-openGraph של ה-layout, וגם את תמונת הקובץ הראשי.
   */
  image?: string | null;
  noindex?: boolean;
}

/**
 * generateMetadata אחיד: title + description + canonical + Open Graph + Twitter.
 * חשוב: openGraph בעמוד מחליף (shallow) את זה של ה-layout, לכן כל השדות המשותפים נקבעים כאן מחדש.
 */
/** Meta description for SERPs: ≤160 chars, cut on a word boundary (OG/Twitter keep the full text). */
export function clampDescription(s: string, max = 160): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:—–-]+$/, "") + "…";
}

export function pageMetadata(m: PageMetaInput): Metadata {
  const ogImage = m.image === null ? undefined : (m.image ?? "/opengraph-image");
  const twImage = m.image === null ? undefined : (m.image ?? "/twitter-image");
  return {
    title: m.title,
    description: clampDescription(m.description),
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
      ...(ogImage ? { images: [{ url: ogImage, width: 1200, height: 630 }] } : {}),
    },
    twitter: { card: "summary_large_image", title: m.title, description: m.description, ...(twImage ? { images: [twImage] } : {}) },
  };
}
