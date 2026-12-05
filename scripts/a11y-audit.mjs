// Detailed axe audit: prints every serious/critical violation with colours/contrast, per route.
// Usage: node scripts/a11y-audit.mjs [baseUrl] [route...]
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { writeFileSync, mkdirSync } from "node:fs";

const base = process.argv[2] || "http://localhost:3100";
const routes = process.argv.slice(3).length
  ? process.argv.slice(3)
  : ["/", "/studio", "/signage", "/signage/illuminated-lightboxes", "/signage/p/standard-parking-sign", "/projects", "/about", "/contact", "/guides", "/guides/which-sign-for-a-store", "/faq", "/visualizer", "/accessibility", "/privacy", "/terms", "/ai-transparency", "/admin/login"];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
const out = {};
for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: "he-IL" });
  const page = await ctx.newPage();
  for (const r of routes) {
    await page.goto(base + r, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = res.violations.filter((x) => x.impact === "serious" || x.impact === "critical");
    out[`${width} ${r}`] = v.map((x) => ({
      id: x.id,
      n: x.nodes.length,
      nodes: x.nodes.slice(0, 6).map((nd) => ({ target: String(nd.target), html: nd.html.slice(0, 140), data: nd.any?.[0]?.data ? { fg: nd.any[0].data.fgColor, bg: nd.any[0].data.bgColor, ratio: nd.any[0].data.contrastRatio, size: nd.any[0].data.fontSize } : undefined, msg: nd.failureSummary?.slice(0, 160) })),
    }));
    console.log(`${width} ${r}: ${v.length ? v.map((x) => `${x.id}×${x.nodes.length}`).join(", ") : "OK"}`);
  }
  await ctx.close();
}
await browser.close();
mkdirSync("docs/reports", { recursive: true });
writeFileSync("docs/reports/a11y-axe.json", JSON.stringify(out, null, 1));
