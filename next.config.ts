import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// SITE_NOINDEX=1 — preview/demo deploys (e.g. *.netlify.app): every response carries X-Robots-Tag noindex so a
// shared preview link never competes in search with the real domain. Read at build time.
const noindexSite = process.env.SITE_NOINDEX === "1";

/**
 * Content-Security-Policy.
 * 'unsafe-inline' לסקריפטים נדרש ע"י Next.js App Router לסקריפטי hydration ללא nonce
 * (nonce היה מכריח רינדור דינמי לכל העמודים ופוגע בביצועים — ראו DECISIONS.md D-021).
 * דומיינים של אנליטיקס מתווספים רק כשהוגדרו מזהים בסביבה.
 */
const analyticsHosts = [
  process.env.NEXT_PUBLIC_GA4_ID ? "https://www.googletagmanager.com https://www.google-analytics.com" : "",
  process.env.NEXT_PUBLIC_META_PIXEL_ID ? "https://connect.facebook.net https://www.facebook.com" : "",
]
  .filter(Boolean)
  .join(" ");

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${analyticsHosts}`.trim(),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""} ${analyticsHosts}`.trim(),
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [
      // Uploaded files set their own sandboxed CSP in the route handler (api/uploads/[id]).
      { source: "/((?!api/uploads/).*)", headers: securityHeaders },
      ...(noindexSite ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }] : []),
      {
        source: "/api/uploads/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
