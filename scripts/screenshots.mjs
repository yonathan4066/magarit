// Captures key pages at 390/768/1024/1440/1920 (first viewport + full page) and records console errors.
// Usage: node scripts/screenshots.mjs [baseUrl] [outDir] [path ...]
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
const base = (process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
const out = path.resolve(process.argv[3] || "docs/screenshots/final");
const pages = process.argv.slice(4).length ? process.argv.slice(4) : ["/", "/studio", "/visualizer", "/signage", "/signage/illuminated-lightboxes", "/signage/p/standard-parking-sign", "/projects", "/about", "/guides", "/faq", "/contact", "/accessibility"];
const widths = [390, 768, 1024, 1440, 1920];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
const consoleErrors = [];
for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w <= 390 ? 844 : w <= 768 ? 1024 : w <= 1024 ? 768 : w <= 1440 ? 900 : 1080 }, deviceScaleFactor: 1, locale: "he-IL", reducedMotion: "no-preference" });
  // Default: a returning visitor who already answered the consent banner (set SHOW_CONSENT=1 to capture first-visit state).
  if (!process.env.SHOW_CONSENT) {
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem("magarit:consent", JSON.stringify({ v: 1, necessary: true, analytics: false, marketing: false, at: new Date().toISOString() }));
      } catch {}
    });
  }
  for (const p of pages) {
    const page = await ctx.newPage();
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push({ page: p, width: w, text: m.text().slice(0, 300) }); });
    page.on("pageerror", (e) => consoleErrors.push({ page: p, width: w, text: "pageerror: " + e.message.slice(0, 300) }));
    await page.goto(base + p, { waitUntil: "networkidle" }).catch(() => {});
    await page.waitForTimeout(1200);
    const slug = (p === "/" ? "home" : p.replace(/^\//, "").replace(/\//g, "_")) + `-${w}`;
    await page.screenshot({ path: path.join(out, slug + "-fold.png") });
    await page.screenshot({ path: path.join(out, slug + "-full.png"), fullPage: true });
    // horizontal overflow check
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) consoleErrors.push({ page: p, width: w, text: `horizontal overflow ${overflow}px` });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(out, "console-errors.json"), JSON.stringify(consoleErrors, null, 2));
console.log(`screens: ${pages.length * widths.length * 2}, console/overflow issues: ${consoleErrors.length}`);
for (const e of consoleErrors.slice(0, 40)) console.log(" ✗", e.width, e.page, e.text);
