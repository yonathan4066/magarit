import { catName } from "@/components/content/catalog-helpers";
import { categories, categoryHref, productHref, productsInCategory, routeLabels } from "@/lib/catalog";
import { SITE_URL, business, clients, nationalProjects, notServices, services } from "@/lib/site";
import { guideHref, guides } from "@/data/guides";
import { faqGroups } from "@/data/faq";
import { plainText } from "@/components/content/rich";
import { envLabel, lightingLabel } from "@/components/content/product-text";

export const dynamic = "force-static";

/** גרסה מלאה לקריאת מכונה: עובדות על החברה (רק מה שב-site.ts), מדריכים, שו״ת וקטלוג מקוצר. טקסט פשוט, ללא JS. */
export function GET() {
  const abs = (p: string) => `${SITE_URL}${p}`;
  const t = business.statedTerms;
  const out: string[] = [];
  const h = (s: string) => out.push("", s, "");

  out.push(`# ${business.legalName} — מידע מלא`, "", `מקור: ${SITE_URL} · שפה: עברית (RTL) · סיכום קצר: ${abs("/llms.txt")}`);

  h("## עובדות על החברה");
  out.push(
    `- שם: ${business.legalName} (${business.brandLatin})`,
    `- תחום: ${business.tagline}`,
    `- ניסיון: ${business.experienceLabel}`,
    `- מוביל החברה: ${business.leader.name}`,
    `- טלפון: ${business.phone.display}`,
    `- דוא״ל פניות: ${business.leadsEmail}`,
    `- כתובת: ${business.address.street}`,
    `- ${business.companyId.label}: ${business.companyId.value}`,
    `- לקוחות: ${clients.join(", ")}`,
  );
  h("### פרויקטים ארציים");
  out.push(...nationalProjects.map((p) => `- ${p.client}: ${p.summary}`), `פירוט: ${abs("/projects")}`);
  h("### תחומי עיסוק");
  out.push(...services.map((s) => `- ${s}`));
  h("### מה החברה אינה עושה");
  out.push(...notServices.map((s) => `- ${s}`));

  h("## איך עובד התהליך");
  out.push(
    "1. שיחה ב־Magarit Studio עם עוזר AI (מוצג ככזה) — שאלות מפרט, חלופות וסיכום פרויקט.",
    "2. הדמיה רעיונית על תמונת הלקוח, אם הועלתה. ההדמיה אינה התחייבות לתוצאה סופית.",
    "3. בדיקת מפרט והצעה על ידי צוות מאגרית מימד. אין באתר מחירון ואין מחירים.",
    `4. ${t.approvalFlow}.`,
    "5. ייצור והתקנה — תנאי כל פרויקט נקבעים בהצעה.",
    "",
    `שלושה מסלולי הזמנה: ${(["online", "hybrid", "measure"] as const).map((r) => `${routeLabels[r].short} (${routeLabels[r].long})`).join("; ")}.`,
  );
  h("### תנאים — מתוך הצעת מחיר לדוגמה (לא מדיניות כללית)");
  out.push(
    `- אחריות: ${t.warrantyLighting}; ${t.warrantyStructure}`,
    `- זמן אספקה: ${t.leadTimeExample}`,
    `- תשלום: ${t.paymentExample}`,
    `- לא כלול: ${t.notIncluded}`,
    `${t.sourceNote}`,
  );

  h("## מדריכים");
  for (const g of guides) {
    out.push(`### ${g.title}`, `URL: ${abs(guideHref(g))}`, plainText(g.answer), "");
  }

  h("## שאלות נפוצות");
  for (const grp of faqGroups) {
    out.push(`### ${grp.title}`);
    for (const q of grp.items) out.push(`ש: ${q.q}`, `ת: ${plainText(q.a)}`, "");
  }

  h("## קטלוג השילוט");
  out.push("לכל פריט: שם · סביבה · תאורה · מסלול הזמנה · שיטת תמחור · URL. אין מחירים.");
  for (const c of categories) {
    out.push("", `### ${catName(c)}`, `URL: ${abs(categoryHref(c))}`);
    const list = productsInCategory(c.id);
    if (!list.length) out.push("פתרונות זמינים בהתאמה אישית (אין פריטים בקטלוג המקוון).");
    for (const p of list) {
      out.push(`- ${p.nameHe} (${p.nameEn}) · ${envLabel[p.environment]} · ${lightingLabel[p.lighting]} · ${routeLabels[p.orderRoute].short} · המחיר נקבע לפי: ${p.pricingMethod} · ${abs(productHref(p))}`);
    }
  }
  out.push("");
  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
