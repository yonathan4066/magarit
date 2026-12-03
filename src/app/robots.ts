import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * robots.txt — מאפשר את כל הסורקים, כולל סורקי AI, במפורש; חוסם רק אזורים פרטיים/טכניים.
 * חשוב: "/project/" עם לוכסן סוגר — "/project" היה חוסם גם את "/projects" (עמוד פרויקטים ציבורי).
 * הסיווג של סורקי ה-AI (אימון / חיפוש / פעולת משתמש) מתועד ב-docs/SEO_AI_READINESS.md. כל אלה
 * הנחיות וולנטריות — עמידה בהן תלויה בסורק; חסימה אמיתית דורשת מנגנוני שרת.
 */
const DISALLOW = ["/admin", "/api/", "/project/"];

const AI_AND_SEARCH_BOTS = [
  // חיפוש מסורתי
  "Googlebot",
  "Bingbot",
  // OpenAI: חיפוש / אימון / פעולת משתמש
  "OAI-SearchBot",
  "GPTBot",
  "ChatGPT-User",
  // Anthropic
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  // Perplexity
  "PerplexityBot",
  "Perplexity-User",
  // Google (אימון/Grounding של Gemini — אינו משפיע על דירוג בחיפוש)
  "Google-Extended",
  // Apple, Meta, Amazon, Common Crawl
  "Applebot",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Amazonbot",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOW },
      ...AI_AND_SEARCH_BOTS.map((userAgent) => ({ userAgent, allow: "/", disallow: DISALLOW })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
