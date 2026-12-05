import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_URL, business } from "@/lib/site";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationJsonLd } from "@/lib/seo/jsonld";
import { ConsentBanner } from "@/components/consent/ConsentBanner";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${business.shortName} — תכנון, ייצור והתקנת שילוט | ${business.experienceLabel}`,
    template: `%s | ${business.shortName}`,
  },
  description:
    "מאגרית מימד — ארגזים מוארים, אותיות תלת־ממד, שמשוניות, שילוט לחניונים ומיתוג ארצי. אפיון, הדמיה ובקשת הצעת מחיר בשיחה אחת ב-Magarit Studio.",
  applicationName: business.studioName,
  authors: [{ name: business.legalName }],
  creator: business.legalName,
  publisher: business.legalName,
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    locale: "he_IL",
    siteName: business.shortName,
    url: SITE_URL,
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
  robots:
    process.env.SITE_NOINDEX === "1"
      ? { index: false, follow: false } // preview deploy — see next.config.ts
      : { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  category: "business",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
    { media: "(prefers-color-scheme: light)", color: "#f4f2ee" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="he" dir="rtl" suppressHydrationWarning>
      <head>
        {/* Before first paint: a visitor who already decided on cookies never sees the server-rendered banner (CSP allows inline, D-021) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var c=JSON.parse(localStorage.getItem("magarit:consent")||"null");if(c&&c.v===1)document.documentElement.setAttribute("data-consent","1")}catch(e){}`,
          }}
        />
        <link rel="preload" href="/fonts/heebo-hebrew-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <JsonLd data={organizationJsonLd()} />
      </head>
      <body className="min-h-dvh">
        {children}
        <ConsentBanner />
      </body>
    </html>
  );
}
