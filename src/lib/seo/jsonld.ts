import { SITE_URL, business, services } from "@/lib/site";

/** Organization / LocalBusiness entity — the site's Knowledge-Graph anchor. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "LocalBusiness"],
    "@id": `${SITE_URL}/#organization`,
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
