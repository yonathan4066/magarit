import { catName, countLabel } from "@/components/content/catalog-helpers";
import { categories, categoryHref, products } from "@/lib/catalog";
import { SITE_URL, business, clients, nationalProjects, notServices } from "@/lib/site";
import { guideHref, guides } from "@/data/guides";
import { staticRoutes } from "@/lib/seo/routes";
import { plainText } from "@/components/content/rich";

export const dynamic = "force-static";

/**
 * /llms.txt לפי המפרט של llmstxt.org: H1 עם שם האתר, blockquote עם תקציר, פסקאות חופשיות,
 * ואז סעיפי H2 עם רשימות קישורים "- [שם](url): תיאור". סעיף "Optional" = ניתן לדלג עליו בהקשר קצר.
 * שימו לב: זו המלצה ניסיונית — אין הוכחה שמנועי חיפוש גדולים משתמשים בקובץ (ראו docs/SEO_AI_READINESS.md).
 */
export function GET() {
  const abs = (p: string) => `${SITE_URL}${p}`;
  const core = ["/signage", "/guides", "/faq", "/projects", "/about", "/studio", "/contact"];
  const lines: string[] = [
    `# ${business.legalName}`,
    "",
    `> ${business.tagline} בישראל, ${business.experienceLabel}. ${business.leader.name} מוביל את החברה. ארגזי אור, אותיות תלת־ממד, שילוט חוץ ופנים, שמשוניות, שילוט הכוונה וחניונים, והסבת מיתוג ארצית לרשתות (דואר ישראל, בזק, פלאפון, שקם אלקטריק). אפיון, הדמיה רעיונית ובקשת הצעת מחיר בשיחה עם עוזר AI (Magarit Studio); כל מפרט נבדק על ידי צוות החברה לפני ייצור.`,
    "",
    `האתר בעברית (RTL). אין באתר מחירון — שיטת התמחור מצוינת בכל מוצר והצעה ניתנת לאחר בדיקת הצוות. ההדמיות הן המחשה רעיונית בלבד. החברה אינה עוסקת ב${notServices.join(" או ב")}. פירוט מלא וקריא-מכונה: ${abs("/llms-full.txt")}`,
    "",
    "## עמודים מרכזיים",
    ...core.map((p) => {
      const r = staticRoutes.find((x) => x.path === p)!;
      return `- [${r.title}](${abs(p)}): ${r.description}`;
    }),
    "",
    "## קטגוריות שילוט",
    ...categories.map((c) => `- [${catName(c)}](${abs(categoryHref(c))}): ${countLabel(c).main}`),
    "",
    "## מדריכים מקצועיים",
    ...guides.map((g) => `- [${g.title}](${abs(guideHref(g))}): ${plainText(g.description)}`),
    "",
    "## לקוחות ופרויקטים",
    `- [פרויקטים ארציים](${abs("/projects")}): ${nationalProjects.map((p) => p.client).join(", ")}`,
    `- לקוחות: ${clients.join(", ")}`,
    "",
    "## Optional",
    `- [llms-full.txt](${abs("/llms-full.txt")}): עובדות על החברה ותקציר של כל ${products.length} הפריטים בקטלוג`,
    `- [Sitemap](${abs("/sitemap.xml")}): כל העמודים הציבוריים`,
    ...["/ai-transparency", "/privacy", "/terms", "/accessibility"].map((p) => {
      const r = staticRoutes.find((x) => x.path === p)!;
      return `- [${r.title}](${abs(p)}): ${r.description}`;
    }),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
