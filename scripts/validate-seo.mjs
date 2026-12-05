// SEO/AEO/LLMO validation crawl: every sitemap URL → status, <title>, meta description, canonical, robots, h1 count,
// og:image, html lang/dir, and JSON-LD (parse + @type inventory). Writes docs/reports/seo-validation.json.
// Usage: node scripts/validate-seo.mjs [baseUrl]
import { writeFileSync, mkdirSync } from "node:fs";

const base = (process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
const sm = await (await fetch(base + "/sitemap.xml")).text();
const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

const pick = (html, re) => (html.match(re) || [])[1];
const decode = (s) => (s ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const pages = [];
const types = {};
const titles = new Map();
const problems = [];
for (const p of urls) {
  const res = await fetch(base + p);
  const html = await res.text();
  const title = decode(pick(html, /<title>([^<]*)<\/title>/));
  const desc = decode(pick(html, /<meta name="description" content="([^"]*)"/));
  const canonical = pick(html, /<link rel="canonical" href="([^"]*)"/);
  const robots = pick(html, /<meta name="robots" content="([^"]*)"/);
  const ogImage = pick(html, /<meta property="og:image" content="([^"]*)"/);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  const lang = pick(html, /<html[^>]*\slang="([^"]+)"/);
  const dir = pick(html, /<html[^>]*\sdir="([^"]+)"/);
  const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const ldTypes = [];
  let ldErrors = 0;
  for (const block of ld) {
    try {
      const j = JSON.parse(block);
      const walk = (o) => {
        if (Array.isArray(o)) return o.forEach(walk);
        if (o && typeof o === "object") {
          if (o["@type"]) [].concat(o["@type"]).forEach((t) => ldTypes.push(t));
          if (o["@graph"]) walk(o["@graph"]);
        }
      };
      walk(j);
    } catch {
      ldErrors++;
    }
  }
  for (const t of new Set(ldTypes)) types[t] = (types[t] || 0) + 1;
  const row = { path: p, status: res.status, title, titleLen: title.length, descLen: desc.length, canonical, robots, ogImage: !!ogImage, h1, lang, dir, jsonLd: [...new Set(ldTypes)], ldErrors };
  pages.push(row);
  if (titles.has(title)) problems.push(`duplicate title: ${p} = ${titles.get(title)}`);
  titles.set(title, p);
  if (res.status !== 200) problems.push(`${p}: status ${res.status}`);
  if (!title) problems.push(`${p}: no title`);
  if (desc.length < 50 || desc.length > 170) problems.push(`${p}: description length ${desc.length}`);
  if (!canonical) problems.push(`${p}: no canonical`);
  if (h1 !== 1) problems.push(`${p}: h1 count ${h1}`);
  if (lang !== "he" || dir !== "rtl") problems.push(`${p}: lang/dir ${lang}/${dir}`);
  if (ldErrors) problems.push(`${p}: ${ldErrors} invalid JSON-LD block(s)`);
  if (!ld.length) problems.push(`${p}: no JSON-LD`);
  if (robots && /noindex/.test(robots)) problems.push(`${p}: in sitemap but noindex`);
}

const extra = {};
for (const p of ["/robots.txt", "/llms.txt", "/llms-full.txt", "/manifest.webmanifest", "/opengraph-image"]) {
  const r = await fetch(base + p);
  extra[p] = { status: r.status, type: r.headers.get("content-type"), bytes: (await r.arrayBuffer()).byteLength };
}
const robotsTxt = await (await fetch(base + "/robots.txt")).text();
const aiBots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"].filter((b) => robotsTxt.includes(b));

const summary = {
  base,
  checkedAt: new Date().toISOString(),
  sitemapUrls: urls.length,
  ok200: pages.filter((p) => p.status === 200).length,
  withCanonical: pages.filter((p) => p.canonical).length,
  withSingleH1: pages.filter((p) => p.h1 === 1).length,
  withJsonLd: pages.filter((p) => p.jsonLd.length).length,
  invalidJsonLdPages: pages.filter((p) => p.ldErrors).length,
  withOgImage: pages.filter((p) => p.ogImage).length,
  jsonLdTypes: types,
  endpoints: extra,
  aiCrawlersNamedInRobots: aiBots,
  problems,
};
mkdirSync("docs/reports", { recursive: true });
writeFileSync("docs/reports/seo-validation.json", JSON.stringify({ summary, pages }, null, 1));
console.log(JSON.stringify({ ...summary, problems: problems.slice(0, 25), problemCount: problems.length }, null, 1));
