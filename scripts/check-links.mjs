// Crawls internal links (BFS from / and sitemap) and reports non-2xx/3xx responses.
// Usage: node scripts/check-links.mjs [baseUrl]
import fs from "node:fs";
const base = (process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
const seen = new Map(); // url -> status
const queue = ["/"];
const from = new Map();
try {
  const sm = await (await fetch(base + "/sitemap.xml")).text();
  for (const m of sm.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const u = new URL(m[1]); queue.push(u.pathname + u.search);
  }
} catch {}
const skip = (h) => /^(mailto:|tel:|https?:\/\/(?!localhost)|#|javascript:|data:|blob:)/.test(h) || h.startsWith("/_next") || h.startsWith("/api/");
while (queue.length && seen.size < 2000) {
  const p = queue.shift();
  if (seen.has(p)) continue;
  let status = 0, html = "";
  try {
    const r = await fetch(base + p, { redirect: "manual" });
    status = r.status;
    if ((r.headers.get("content-type") || "").includes("text/html")) html = await r.text();
  } catch (e) { status = -1; }
  seen.set(p, status);
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    let h = m[1].replace(/&amp;/g, "&");
    if (skip(h)) continue;
    if (h.startsWith(base)) h = h.slice(base.length);
    if (!h.startsWith("/")) continue;
    h = h.split("#")[0];
    if (!seen.has(h) && !queue.includes(h)) { queue.push(h); from.set(h, p); }
  }
}
const broken = [...seen].filter(([, s]) => !(s >= 200 && s < 400));
const report = { base, checked: seen.size, broken: broken.map(([u, s]) => ({ url: u, status: s, linkedFrom: from.get(u) || null })) };
fs.mkdirSync("docs/reports", { recursive: true });
fs.writeFileSync("docs/reports/links.json", JSON.stringify(report, null, 2));
console.log(`checked ${seen.size} internal URLs, broken: ${broken.length}`);
for (const b of report.broken) console.log(" ✗", b.status, b.url, "← from", b.linkedFrom);
process.exit(broken.length ? 1 : 0);
