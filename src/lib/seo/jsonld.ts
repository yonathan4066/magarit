import { SITE_URL, business, services } from "@/lib/site";

/**
 * Schema.org JSON-LD builders.
 * כל ה-builders מחזירים אובייקטים "חשופים" (ללא @context) כדי שאפשר יהיה לאגד אותם ל-@graph אחד בעמוד.
 * ראו docs/SEO_AI_READINESS.md לנימוקים ולהבחנה בין דרישות מוכחות לניסיוניות.
 */

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const abs = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`);

/** Organization / LocalBusiness entity — the site's Knowledge-Graph anchor. (נשמר: נצרך מ-src/app/layout.tsx) */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "LocalBusiness"],
    "@id": ORG_ID,
    name: business.legalName,
    alternateName: [business.shortName, business.brandLatin],
    url: SITE_URL,
    logo: `${SITE_URL}/icon.svg`,
    email: business.leadsEmail,
    telephone: business.phone.e164,
    taxID: business.companyId.value,
    address: { "@type": "PostalAddress", streetAddress: business.address.street, addressCountry: "IL" },
    founder: { "@type": "Person", name: business.leader.name },
    description: `${business.legalName} — ${business.tagline}. ${business.experienceLabel} בייצור והתקנת שילוט לעסקים ולרשתות בפריסה ארצית.`,
    knowsAbout: [...services],
    areaServed: { "@type": "Country", name: "Israel" },
    slogan: "הרעיון שלכם. השלט שלנו.",
  };
}

/** @graph wrapper — one <script> per page, nodes cross-reference each other by @id. */
export function graph(...nodes: Array<Record<string, unknown> | null | undefined | false>) {
  return {
    "@context": "https://schema.org",
    "@graph": nodes.filter((n): n is Record<string, unknown> => Boolean(n)),
  };
}

export interface Crumb {
  name: string;
  /** site-relative path; omit on the last item (current page) only if you want it without a link */
  href: string;
}

/** BreadcrumbList — Google structured-data guideline: every item has position, name and item (URL). */
export function breadcrumbJsonLd(crumbs: Crumb[], pageUrlPath?: string) {
  return {
    "@type": "BreadcrumbList",
    ...(pageUrlPath ? { "@id": `${abs(pageUrlPath)}#breadcrumb` } : {}),
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: abs(c.href),
    })),
  };
}

export interface QA {
  q: string;
  a: string;
}

/** FAQPage — only for Q&As that are visibly rendered on the same page (Google content-parity guideline). */
export function faqJsonLd(items: QA[], pagePath?: string) {
  return {
    "@type": "FAQPage",
    ...(pagePath ? { "@id": `${abs(pagePath)}#faq` } : {}),
    mainEntity: items.map((it) => ({
      "@type": "Question",
      name: it.q,
      acceptedAnswer: { "@type": "Answer", text: it.a },
    })),
  };
}

export interface ArticleInput {
  path: string;
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
  keywords?: string[];
  wordCount?: number;
  /** Optional about-topics for entity linking */
  about?: string[];
}

/** Article — authored by the Organization (no invented individual bylines). */
export function articleJsonLd(a: ArticleInput) {
  return {
    "@type": "Article",
    "@id": `${abs(a.path)}#article`,
    headline: a.headline,
    description: a.description,
    inLanguage: "he-IL",
    mainEntityOfPage: abs(a.path),
    url: abs(a.path),
    datePublished: a.datePublished,
    dateModified: a.dateModified ?? a.datePublished,
    author: { "@id": ORG_ID },
    publisher: { "@id": ORG_ID },
    ...(a.keywords?.length ? { keywords: a.keywords.join(", ") } : {}),
    ...(a.wordCount ? { wordCount: a.wordCount } : {}),
    ...(a.about?.length ? { about: a.about.map((name) => ({ "@type": "Thing", name })) } : {}),
  };
}

export interface ProductLdInput {
  path: string;
  name: string;
  alternateName?: string;
  description: string;
  category?: string;
  material?: string;
  sku?: string;
  /** שם-נכס → ערך. יוצגו כ-additionalProperty (PropertyValue). */
  properties?: Record<string, string>;
}

/**
 * Product — מוצר בהתאמה אישית ללא מחירון: במכוון **אין** offers / price (D-009).
 * Google לא יציג rich result של מוצר ללא offers/review — זו החלטה מודעת; הישות נשארת קריאה למנועי AI.
 */
export function productJsonLd(p: ProductLdInput) {
  return {
    "@type": "Product",
    "@id": `${abs(p.path)}#product`,
    name: p.name,
    ...(p.alternateName ? { alternateName: p.alternateName } : {}),
    description: p.description,
    url: abs(p.path),
    inLanguage: "he-IL",
    ...(p.category ? { category: p.category } : {}),
    ...(p.material ? { material: p.material } : {}),
    ...(p.sku ? { sku: p.sku } : {}),
    brand: { "@id": ORG_ID },
    manufacturer: { "@id": ORG_ID },
    ...(p.properties
      ? {
          additionalProperty: Object.entries(p.properties).map(([name, value]) => ({
            "@type": "PropertyValue",
            name,
            value,
          })),
        }
      : {}),
  };
}

/** Service — לפתרונות פרויקטליים (הסבת מיתוג ארצית, סקר שטח, תחזוקה) שאין להם "מוצר" פיזי יחיד. */
export function serviceJsonLd(s: Omit<ProductLdInput, "material" | "sku"> & { serviceType: string }) {
  return {
    "@type": "Service",
    "@id": `${abs(s.path)}#service`,
    name: s.name,
    ...(s.alternateName ? { alternateName: s.alternateName } : {}),
    description: s.description,
    url: abs(s.path),
    serviceType: s.serviceType,
    provider: { "@id": ORG_ID },
    areaServed: { "@type": "Country", name: "Israel" },
    ...(s.properties
      ? {
          additionalProperty: Object.entries(s.properties).map(([name, value]) => ({
            "@type": "PropertyValue",
            name,
            value,
          })),
        }
      : {}),
  };
}

/** ItemList — לדפי hub/קטגוריה. הפריטים מפנים ל-URL הקנוני של כל עמוד. */
export function itemListJsonLd(items: Array<{ name: string; href: string }>, id?: string) {
  return {
    "@type": "ItemList",
    ...(id ? { "@id": id } : {}),
    numberOfItems: items.length,
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      url: abs(it.href),
    })),
  };
}

export function collectionPageJsonLd(c: { path: string; name: string; description: string; items?: Array<{ name: string; href: string }> }) {
  return {
    "@type": "CollectionPage",
    "@id": `${abs(c.path)}#page`,
    url: abs(c.path),
    name: c.name,
    description: c.description,
    inLanguage: "he-IL",
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": ORG_ID },
    breadcrumb: { "@id": `${abs(c.path)}#breadcrumb` },
    ...(c.items?.length ? { mainEntity: itemListJsonLd(c.items) } : {}),
  };
}

export function webPageJsonLd(w: { path: string; name: string; description: string; type?: "WebPage" | "AboutPage" | "ContactPage" | "FAQPage" }) {
  return {
    "@type": w.type ?? "WebPage",
    "@id": `${abs(w.path)}#page`,
    url: abs(w.path),
    name: w.name,
    description: w.description,
    inLanguage: "he-IL",
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": ORG_ID },
    breadcrumb: { "@id": `${abs(w.path)}#breadcrumb` },
  };
}

/**
 * WebSite entity. SearchAction **לא** מוגדרת בכוונה: אין באתר חיפוש אתר אמיתי, ו-Google דורש שה-SearchAction
 * תתאים לחוויית חיפוש קיימת. כשיתווסף חיפוש — להוסיף potentialAction (ראו docs/SEO_AI_READINESS.md).
 */
export function websiteJsonLd() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: business.shortName,
    alternateName: [business.studioName, business.legalName],
    inLanguage: "he-IL",
    publisher: { "@id": ORG_ID },
  };
}
