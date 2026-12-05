import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { allRoutes } from "@/lib/seo/routes";

/**
 * Sitemap של כל העמודים הציבוריים הקנוניים. אין changeFrequency/priority (Google מתעלם מהם),
 * ו-lastModified מופיע רק היכן שהתאריך אמיתי — תאריך שגוי פוגע באמון במפה.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return allRoutes().map((r) => ({
    url: `${SITE_URL}${r.path}`,
    ...(r.lastModified ? { lastModified: r.lastModified } : {}),
  }));
}
