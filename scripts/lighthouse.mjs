// Lighthouse runner — mobile + desktop for given URLs (default: home on :3100 production server).
// Usage: node scripts/lighthouse.mjs [baseUrl] [path1 path2 ...]
import fs from "node:fs";
import path from "node:path";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const base = process.argv[2] || "http://localhost:3100";
const paths = process.argv.slice(3).length ? process.argv.slice(3) : ["/"];
const outDir = path.resolve("docs/reports/lighthouse");
fs.mkdirSync(outDir, { recursive: true });

const chrome = await chromeLauncher.launch({
  chromePath: process.env.CHROME_PATH || "/opt/pw-browsers/chromium",
  chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});
const summary = [];
try {
  for (const p of paths) {
    for (const formFactor of ["mobile", "desktop"]) {
      const config = {
        extends: "lighthouse:default",
        settings:
          formFactor === "desktop"
            ? { formFactor: "desktop", screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false }, throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1, requestLatencyMs: 0, downloadThroughputKbps: 0, uploadThroughputKbps: 0 } }
            : { formFactor: "mobile" },
      };
      const res = await lighthouse(base + p, { port: chrome.port, output: ["json", "html"], logLevel: "error", locale: "he" }, config);
      const lhr = res.lhr;
      const slug = (p === "/" ? "home" : p.replace(/^\//, "").replace(/\//g, "_")) + "-" + formFactor;
      fs.writeFileSync(path.join(outDir, slug + ".json"), res.report[0]);
      fs.writeFileSync(path.join(outDir, slug + ".html"), res.report[1]);
      const s = Object.fromEntries(Object.entries(lhr.categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
      const m = lhr.audits;
      const row = {
        url: p, formFactor, ...s,
        LCP: m["largest-contentful-paint"].displayValue, CLS: m["cumulative-layout-shift"].displayValue,
        TBT: m["total-blocking-time"].displayValue, FCP: m["first-contentful-paint"].displayValue,
        failing: Object.values(m).filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== "informative" && a.scoreDisplayMode !== "manual").map((a) => a.id).slice(0, 25),
      };
      summary.push(row);
      console.log(JSON.stringify(row));
    }
  }
} finally {
  await chrome.kill();
}
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({ base, ranAt: new Date().toISOString(), results: summary }, null, 2));
