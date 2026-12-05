// Builds docs/report/index.html — the Hebrew delivery report — from REAL artefacts:
//   docs/report/status.json        (requirement statuses + evidence, maintained by the lead)
//   docs/reports/lighthouse/summary.json, docs/reports/e2e-results.json, docs/reports/unit-results.json,
//   docs/reports/links.json, docs/reports/checks.json (build/lint/typecheck logs summary)
//   docs/screenshots/final/*.png, DECISIONS.md, docs/report/agents.json
// Usage: node scripts/build-report.mjs
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const rd = (p, fb = null) => { try { return JSON.parse(fs.readFileSync(path.join(root, p), "utf8")); } catch { return fb; } };
const rt = (p) => { try { return fs.readFileSync(path.join(root, p), "utf8"); } catch { return ""; } };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const status = rd("docs/report/status.json", { requirements: [], meta: {} });
const lh = rd("docs/reports/lighthouse/summary.json", { results: [] });
const e2e = rd("docs/reports/e2e-results.json", null);
const unit = rd("docs/reports/unit-results.json", null);
const links = rd("docs/reports/links.json", null);
const checks = rd("docs/reports/checks.json", {});
const agents = rd("docs/report/agents.json", []);

// e2e stats
let e2eStats = null;
if (e2e?.stats) e2eStats = { passed: e2e.stats.expected, failed: e2e.stats.unexpected, skipped: e2e.stats.skipped, flaky: e2e.stats.flaky, durationS: Math.round((e2e.stats.duration || 0) / 1000) };
const e2eTests = [];
const walk = (suite, trail = []) => {
  for (const s of suite.suites || []) walk(s, [...trail, s.title]);
  for (const sp of suite.specs || []) for (const t of sp.tests || []) {
    const r = t.results?.at(-1);
    e2eTests.push({ title: [...trail.filter(Boolean).slice(-1), sp.title].join(" › "), project: t.projectName, status: r?.status || t.status, ms: r?.duration });
  }
};
if (e2e) for (const s of e2e.suites || []) walk(s, [s.title]);

let unitStats = null;
if (unit) unitStats = { passed: unit.numPassedTests, failed: unit.numFailedTests, total: unit.numTotalTests, files: unit.numTotalTestSuites };

// decisions table from DECISIONS.md
const decisions = rt("DECISIONS.md").split("\n").filter((l) => /^\| D-\d+/.test(l)).map((l) => {
  const c = l.split("|").map((x) => x.trim());
  return { id: c[1], topic: c[2], decision: c[3], why: c[4] };
});

// screenshots
const shotDir = path.join(root, "docs/screenshots/final");
const shots = fs.existsSync(shotDir) ? fs.readdirSync(shotDir).filter((f) => f.endsWith("-fold.png")).sort() : [];
const shotGroups = {};
for (const f of shots) { const m = f.match(/^(.*)-(\d+)-fold\.png$/); if (!m) continue; (shotGroups[m[1]] ||= []).push({ w: Number(m[2]), f }); }
for (const k of Object.keys(shotGroups)) shotGroups[k].sort((a, b) => a.w - b.w);
const journeyDir = path.join(root, "docs/screenshots/journeys");
const journeyShots = fs.existsSync(journeyDir) ? fs.readdirSync(journeyDir).filter((f) => f.endsWith(".png")).sort() : [];
const reviewDirs = ["review-round-1", "review-round-2"].filter((d) => fs.existsSync(path.join(root, "docs/screenshots", d)));

const reqs = status.requirements || [];
const count = (s) => reqs.filter((r) => r.status === s).length;
const statusLabel = { PASS: "עבר", PARTIAL: "חלקי", MOCK: "מדומה (MOCK)", BLOCKED: "חסום", DOC: "תיעוד", FAIL: "נכשל" };
const chip = (s) => `<span class="chip chip-${esc(s)}" title="${esc(statusLabel[s] || s)}">${esc(s)} · ${esc(statusLabel[s] || "")}</span>`;
const score = (n) => `<span class="score ${n >= 90 ? "good" : n >= 50 ? "mid" : "bad"}">${n ?? "—"}</span>`;

const lhRows = (lh.results || []).map((r) => `<tr><td>${esc(r.url)}</td><td>${r.formFactor === "mobile" ? "מובייל" : "דסקטופ"}</td><td>${score(r.performance)}</td><td>${score(r.accessibility)}</td><td>${score(r["best-practices"])}</td><td>${score(r.seo)}</td><td class="num">${esc(r.LCP)}</td><td class="num">${esc(r.CLS)}</td><td class="num">${esc(r.TBT)}</td></tr>`).join("");
const homeMobile = (lh.results || []).find((r) => r.url === "/" && r.formFactor === "mobile");
const axe = rd("docs/reports/a11y-axe.json", null);
const axeChecks = axe ? Object.keys(axe).length : 0;
const axeBad = axe ? Object.values(axe).filter((v) => (Array.isArray(v) ? v.length : v?.violations?.length)).length : null;
const lhMobilePerf = (lh.results || []).filter((r) => r.formFactor === "mobile").map((r) => r.performance);
const lhMin = lhMobilePerf.length ? Math.min(...lhMobilePerf) : null;

const groupsOrder = [...new Set(reqs.map((r) => r.group))];
const code = (h) => h.replace(/`([^`]+)`/g, '<bdi dir="ltr" class="mono">$1</bdi>');
const reqTables = groupsOrder.map((g) => {
  const rows = reqs.filter((r) => r.group === g).map((r) => `<tr data-status="${esc(r.status)}"><td class="mono">${esc(r.id)}</td><td>${code(esc(r.title))}</td><td>${chip(r.status)}</td><td class="evidence">${code(esc(r.evidence))}</td></tr>`).join("");
  return `<details open class="group"><summary><h3>${esc(g)}</h3><span class="muted">${reqs.filter((r) => r.group === g).length} דרישות</span></summary><table class="req"><thead><tr><th>מזהה</th><th>דרישה</th><th>סטטוס</th><th>ראיה / הערה</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}).join("");

const html = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>דוח מסירה — מאגרית מימד · Magarit Studio</title>
<meta name="robots" content="noindex" />
<style>
@font-face{font-family:Heebo;src:url(../../public/fonts/heebo-hebrew-wght-normal.woff2) format("woff2");font-weight:100 900;unicode-range:U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F}
@font-face{font-family:Heebo;src:url(../../public/fonts/heebo-latin-wght-normal.woff2) format("woff2");font-weight:100 900}
@font-face{font-family:Frank;src:url(../../public/fonts/frank-ruhl-libre-hebrew-wght-normal.woff2) format("woff2");font-weight:300 900;unicode-range:U+0590-05FF}
@font-face{font-family:Frank;src:url(../../public/fonts/frank-ruhl-libre-latin-wght-normal.woff2) format("woff2");font-weight:300 900}
:root{--ink:#0a0a0b;--graphite:#1b1b1e;--carbon:#26262a;--steel:#8b8e95;--mist:#d9d7d2;--paper:#f4f2ee;--chalk:#fbfaf8;--line:#e3e0da;--amber:#ffb547;--amber-soft:#ffd59a;--amber-deep:#8a4b00;--ok:#1f7a4d;--warn:#8a5a00;--bad:#b42318}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:Heebo,system-ui,Arial,sans-serif;background:var(--paper);color:var(--ink);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--amber-deep)}.wrap{max-width:1240px;margin:0 auto;padding:0 28px}
.hero{background:radial-gradient(1200px 500px at 70% -10%,rgba(255,181,71,.18),transparent 60%),var(--ink);color:var(--chalk);padding:72px 0 56px;position:relative;overflow:hidden}
.hero .eyebrow{letter-spacing:.12em;font-size:.8rem;color:var(--steel);text-transform:uppercase}
.hero h1{font-size:clamp(2.4rem,1.4rem+4vw,5rem);line-height:1;margin:.3em 0 .25em;font-weight:850;letter-spacing:-.03em}
.hero h1 .lit{color:var(--amber-soft);text-shadow:0 0 14px rgba(255,181,71,.6),0 0 46px rgba(255,181,71,.3)}
.hero p{max-width:760px;color:var(--mist);font-size:1.15rem}
.dim{display:flex;align-items:center;gap:.6rem;color:var(--steel);font-size:.78rem;letter-spacing:.06em;margin-top:28px}.dim::before,.dim::after{content:"";flex:1;height:1px;background:currentColor;opacity:.45}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1px;background:rgba(255,255,255,.08);margin-top:36px;border:1px solid rgba(255,255,255,.08)}
.kpi{background:var(--ink);padding:20px 18px}.kpi b{display:block;font-family:Frank,serif;font-size:2.4rem;font-weight:700;line-height:1;color:var(--chalk)}.kpi span{color:var(--steel);font-size:.85rem}
.kpi b.sm{font-size:1.45rem;white-space:nowrap;letter-spacing:-.01em}.kpi b.ok{color:#7be0a9}.kpi b.warn{color:var(--amber-soft)}.kpi b.bad{color:#ff9b8f}
nav.toc{position:sticky;top:0;z-index:5;background:rgba(244,242,238,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
nav.toc ul{display:flex;gap:22px;list-style:none;margin:0;padding:12px 0;overflow-x:auto;white-space:nowrap}nav.toc a{color:var(--ink);text-decoration:none;font-size:.92rem;opacity:.75}nav.toc a:hover{opacity:1}
section{padding:56px 0;border-bottom:1px solid var(--line)}section h2{font-size:clamp(1.7rem,1.2rem+1.6vw,2.6rem);letter-spacing:-.02em;margin:0 0 .4em;line-height:1.1}
.lead{font-size:1.1rem;color:#3a3a40;max-width:820px}
table{width:100%;border-collapse:collapse;font-size:.92rem;background:var(--chalk);border:1px solid var(--line)}th,td{text-align:start;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}th{font-weight:600;background:#efece6;font-size:.82rem;letter-spacing:.02em}
.mono,.num{font-variant-numeric:tabular-nums;direction:ltr;unicode-bidi:isolate}.mono{font-family:ui-monospace,Menlo,monospace;font-size:.82rem;white-space:nowrap}td bdi.mono{white-space:normal;overflow-wrap:anywhere}
.chip{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.75rem;font-weight:700;letter-spacing:.04em;border:1px solid}
.chip-PASS{color:var(--ok);border-color:#9fd3b6;background:#eaf6ef}.chip-PARTIAL{color:var(--warn);border-color:#e9c98f;background:#fbf2e1}.chip-MOCK{color:#3d4a8a;border-color:#b8c0e6;background:#eef0fb}.chip-BLOCKED{color:#6b6b72;border-color:#cfcfd4;background:#f1f1f3}.chip-DOC{color:#245c6b;border-color:#a9d2dc;background:#e9f5f8}.chip-FAIL{color:var(--bad);border-color:#f0b0a8;background:#fdecea}
.score{display:inline-grid;place-items:center;min-width:38px;height:28px;border-radius:6px;font-weight:800;font-variant-numeric:tabular-nums}.score.good{background:#e3f4ea;color:var(--ok)}.score.mid{background:#fbf0dc;color:var(--warn)}.score.bad{background:#fde7e4;color:var(--bad)}
details.group{margin:18px 0;border:1px solid var(--line);background:var(--chalk)}details.group summary{display:flex;align-items:baseline;justify-content:space-between;cursor:pointer;padding:14px 16px;list-style:none}details.group summary h3{margin:0;font-size:1.1rem}details.group table{border:0;border-top:1px solid var(--line)}
.muted{color:var(--steel);font-size:.85rem}.evidence{color:#3a3a40;font-size:.86rem}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.filters button{font:inherit;font-size:.85rem;padding:6px 14px;border-radius:999px;border:1px solid var(--line);background:var(--chalk);cursor:pointer}.filters button[aria-pressed=true]{background:var(--ink);color:var(--chalk);border-color:var(--ink)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px}
figure{margin:0;background:var(--chalk);border:1px solid var(--line)}figure img{display:block;width:100%;height:auto;border-bottom:1px solid var(--line)}figcaption{padding:8px 10px;font-size:.82rem;color:#3a3a40}
.shotrow{display:flex;gap:12px;overflow-x:auto;padding-bottom:8px}.shotrow figure{flex:0 0 auto}.shotrow img{height:260px;width:auto}
pre{background:var(--ink);color:var(--mist);padding:18px;overflow:auto;direction:ltr;text-align:left;font-size:.85rem;border-radius:4px}
.cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px}.cols>*{min-width:0}td.mono{white-space:normal}td,#gaps li{overflow-wrap:anywhere}details.group{overflow-x:auto}@media(max-width:860px){.cols{grid-template-columns:minmax(0,1fr)}}
.callout{border-inline-start:3px solid var(--amber);background:#fff8ec;padding:14px 18px;margin:16px 0}
footer{padding:40px 0;color:var(--steel);font-size:.85rem}
@media (max-width:640px){table.req thead{display:none}table.req,table.req tbody,table.req tr,table.req td{display:block;width:auto}table.req tr{padding:10px 14px;border-bottom:1px solid var(--line)}table.req td{border:0;padding:3px 0}table.req tr[hidden]{display:none}table:not(.req){display:block;overflow-x:auto}}
@media print{nav.toc{display:none}.hero{padding:30px 0}}
</style>
</head>
<body>
<header class="hero"><div class="wrap">
  <div class="eyebrow">Magarit Studio · דוח מסירה · ${esc(status.meta.date || new Date().toISOString().slice(0, 10))}</div>
  <h1>מאגרית מימד —<br/><span class="lit">האתר והפלטפורמה</span></h1>
  <p>${esc(status.meta.summary || "")}</p>
  <div class="dim">${esc(status.meta.localUrl || "http://localhost:3000")}</div>
  <div class="kpis">
    <div class="kpi"><b class="ok">${count("PASS")}</b><span>דרישות PASS מתוך ${reqs.length}</span></div>
    <div class="kpi"><b class="warn">${count("PARTIAL") + count("MOCK")}</b><span>PARTIAL / MOCK</span></div>
    <div class="kpi"><b>${count("BLOCKED")}</b><span>BLOCKED (תלות חיצונית)</span></div>
    <div class="kpi"><b class="${count("FAIL") ? "bad" : "ok"}">${count("FAIL")}</b><span>FAIL</span></div>
    <div class="kpi"><b class="${e2eStats && !e2eStats.failed ? "ok" : "bad"}">${e2eStats ? `${e2eStats.passed}/${e2eStats.passed + e2eStats.failed}` : "—"}</b><span>בדיקות E2E שעברו</span></div>
    <div class="kpi"><b class="${unitStats && !unitStats.failed ? "ok" : "bad"}">${unitStats ? `${unitStats.passed}/${unitStats.total}` : "—"}</b><span>בדיקות יחידה שעברו</span></div>
    <div class="kpi"><b class="${homeMobile && homeMobile.performance >= 90 ? "ok" : "warn"}">${homeMobile ? homeMobile.performance : "—"}</b><span>Lighthouse ביצועים (בית, מובייל)</span></div>
    <div class="kpi"><b class="sm ${homeMobile && Math.min(homeMobile.accessibility, homeMobile.seo, homeMobile["best-practices"]) >= 95 ? "ok" : "warn"}">${homeMobile ? `<bdi dir="ltr">${homeMobile.accessibility} / ${homeMobile.seo} / ${homeMobile["best-practices"]}</bdi>` : "—"}</b><span>בית מובייל: <bdi dir="ltr">Accessibility / SEO / Best Practices</bdi></span></div>
    <div class="kpi"><b class="${lhMin !== null && lhMin >= 90 ? "ok" : "warn"}"><bdi dir="ltr">${lhMin ?? "—"}–${lhMobilePerf.length ? Math.max(...lhMobilePerf) : "—"}</bdi></b><span>Lighthouse ביצועים מובייל — ${lhMobilePerf.length} עמודים</span></div>
    <div class="kpi"><b class="${axeBad === 0 ? "ok" : "bad"}">${axeBad ?? "—"}</b><span>הפרות axe (WCAG 2.2 AA) ב-${axeChecks} בדיקות עמוד×רוחב</span></div>
    <div class="kpi"><b class="${links && !(links.broken?.length ?? links.broken) ? "ok" : "bad"}">${links ? (links.broken?.length ?? links.broken) : "—"}</b><span>קישורים שבורים מתוך ${links?.checked ?? "—"}</span></div>
    <div class="kpi"><b>${agents.length}</b><span>סוכנים — כולם שולבו</span></div>
  </div>
</div></header>
<nav class="toc" aria-label="תוכן הדוח"><div class="wrap"><ul>
  <li><a href="#run">הפעלה</a></li><li><a href="#reqs">דרישות</a></li><li><a href="#tests">בדיקות</a></li><li><a href="#lighthouse">Lighthouse</a></li><li><a href="#shots">צילומי מסך</a></li><li><a href="#integrations">חיבורים חיצוניים</a></li><li><a href="#decisions">החלטות</a></li><li><a href="#agents">סוכנים</a></li><li><a href="#gaps">פתוח</a></li>
</ul></div></nav>
<main>
<section id="run"><div class="wrap">
  <h2>הוראות הפעלה וכתובת מקומית</h2>
  <p class="lead">הפרויקט רץ מקומית ללא מפתחות API. כל החיבורים החיצוניים פועלים במצב הדגמה (MOCK) מסומן.</p>
  <pre>${esc(status.meta.runInstructions || "")}</pre>
  <div class="callout">כתובת האתר המקומית: <b class="mono">${esc(status.meta.localUrl || "http://localhost:3000")}</b> · לוח ניהול: <b class="mono">${esc((status.meta.localUrl || "http://localhost:3000") + "/admin")}</b></div>
</div></section>
<section id="reqs"><div class="wrap">
  <h2>מפת דרישות — סטטוס סופי</h2>
  <p class="lead">כל דרישה ממסמכי המקור, עם סטטוס וראיה. PASS = מומש ונבדק · PARTIAL = חלקי · MOCK = ממשק מוכן במצב הדגמה · BLOCKED = חסום ע״י תלות חיצונית · DOC = מסמך תכנון.</p>
  <div class="filters" role="group" aria-label="סינון לפי סטטוס">${["הכול", "PASS", "PARTIAL", "MOCK", "BLOCKED", "DOC", "FAIL"].map((s, i) => `<button type="button" data-filter="${s}" aria-pressed="${i === 0}">${s === "הכול" ? s : `${s} (${count(s)})`}</button>`).join("")}</div>
  ${reqTables}
</div></section>
<section id="tests"><div class="wrap">
  <h2>תוצאות בדיקות</h2>
  <div class="cols">
    <div><h3>בדיקות סטטיות ו-Build</h3><table><tbody>${Object.entries(checks).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${chip(v.ok ? "PASS" : "FAIL")}</td><td class="evidence mono">${esc(v.detail)}</td></tr>`).join("")}</tbody></table>
    <h3 style="margin-top:24px">בדיקות יחידה (Vitest)</h3><p>${unitStats ? `${unitStats.passed} עברו, ${unitStats.failed} נכשלו, ${unitStats.files} קבצים` : "—"}</p>
    <h3>קישורים פנימיים</h3><p>${links ? `נבדקו ${links.checked} כתובות פנימיות — ${links.broken.length} שבורות` : "—"}</p></div>
    <div><h3>E2E (Playwright)</h3><p>${e2eStats ? `${e2eStats.passed} עברו · ${e2eStats.failed} נכשלו · ${e2eStats.skipped} דולגו · ${e2eStats.durationS} שניות` : "—"}</p>
    <table><thead><tr><th>בדיקה</th><th>פרויקט</th><th>תוצאה</th></tr></thead><tbody>${e2eTests.map((t) => `<tr><td>${esc(t.title)}</td><td class="mono">${esc(t.project)}</td><td>${chip(t.status === "passed" ? "PASS" : t.status === "skipped" ? "DOC" : "FAIL").replace(">DOC<", ">SKIP<")}</td></tr>`).join("")}</tbody></table></div>
  </div>
</div></section>
<section id="lighthouse"><div class="wrap">
  <h2>Lighthouse</h2>
  <p class="lead">${esc(status.meta.lighthouseNote || "")}</p>
  <table><thead><tr><th>עמוד</th><th>מכשיר</th><th>ביצועים</th><th>נגישות</th><th>Best Practices</th><th>SEO</th><th>LCP</th><th>CLS</th><th>TBT</th></tr></thead><tbody>${lhRows}</tbody></table>
</div></section>
<section id="shots"><div class="wrap">
  <h2>צילומי מסך אמיתיים</h2>
  <p class="lead">צולמו בדפדפן Chromium מול build ייצור, ברוחבי 390 / 768 / 1024 / 1440 / 1920.</p>
  ${journeyShots.length ? `<h3>מסעות לקוח (E2E)</h3><div class="grid">${journeyShots.map((f) => `<figure><a href="../screenshots/journeys/${esc(f)}"><img loading="lazy" src="../screenshots/journeys/${esc(f)}" alt="${esc(f)}"/></a><figcaption>${esc(f.replace(/\.png$/, ""))}</figcaption></figure>`).join("")}</div>` : ""}
  ${Object.entries(shotGroups).map(([k, arr]) => `<h3>${esc(k)}</h3><div class="shotrow">${arr.map(({ w, f }) => `<figure><a href="../screenshots/final/${esc(f.replace("-fold", "-full"))}"><img loading="lazy" src="../screenshots/final/${esc(f)}" alt="${esc(k)} ${w}px"/></a><figcaption class="num">${w}px</figcaption></figure>`).join("")}</div>`).join("")}
  ${reviewDirs.length ? `<p class="muted">ביקורות ויזואליות: ${reviewDirs.map((d) => `<a href="../screenshots/${d}/">${d}</a>`).join(" · ")}</p>` : ""}
</div></section>
<section id="integrations"><div class="wrap">
  <h2>חיבורים חיצוניים — מה פעיל ומה מדומה</h2>
  <table><thead><tr><th>חיבור</th><th>מצב כעת</th><th>מה מפעיל LIVE</th><th>הערה</th></tr></thead><tbody>${(status.integrations || []).map((i) => `<tr><td>${esc(i.name)}</td><td>${chip(i.mode)}</td><td class="mono">${esc(i.env)}</td><td class="evidence">${esc(i.note)}</td></tr>`).join("")}</tbody></table>
</div></section>
<section id="decisions"><div class="wrap">
  <h2>החלטות מרכזיות</h2>
  <table><thead><tr><th>#</th><th>נושא</th><th>החלטה</th><th>נימוק</th></tr></thead><tbody>${decisions.map((d) => `<tr><td class="mono">${esc(d.id)}</td><td>${esc(d.topic)}</td><td>${esc(d.decision)}</td><td class="evidence">${esc(d.why)}</td></tr>`).join("")}</tbody></table>
</div></section>
<section id="agents"><div class="wrap">
  <h2>פעילות הסוכנים</h2>
  <table><thead><tr><th>סוכן</th><th>מודל</th><th>תחום</th><th>תוצרים עיקריים</th><th>שילוב</th></tr></thead><tbody>${agents.map((a) => `<tr><td>${esc(a.name)}</td><td class="mono">${esc(a.model)}</td><td>${esc(a.scope)}</td><td class="evidence">${esc(a.output)}</td><td>${chip(a.integrated ? "PASS" : "PARTIAL")}</td></tr>`).join("")}</tbody></table>
</div></section>
<section id="gaps"><div class="wrap">
  <h2>מה נותר פתוח</h2>
  <ul>${(status.gaps || []).map((g) => `<li>${esc(g)}</li>`).join("")}</ul>
</div></section>
</main>
<footer><div class="wrap">נוצר אוטומטית מתוצאות בדיקה אמיתיות ע״י <span class="mono">scripts/build-report.mjs</span> · ${esc(new Date().toISOString())}</div></footer>
<script>
document.querySelectorAll('.filters button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.filters button').forEach(x=>x.setAttribute('aria-pressed','false'));b.setAttribute('aria-pressed','true');const f=b.dataset.filter;document.querySelectorAll('tr[data-status]').forEach(tr=>{tr.hidden=!(f==='הכול'||tr.dataset.status===f)});document.querySelectorAll('details.group').forEach(g=>{g.hidden=!g.querySelector('tr[data-status]:not([hidden])')})}));
</script>
</body></html>`;

fs.mkdirSync(path.join(root, "docs/report"), { recursive: true });
fs.writeFileSync(path.join(root, "docs/report/index.html"), html);
console.log(`report written: docs/report/index.html (${reqs.length} requirements, ${shots.length} screenshots, ${e2eTests.length} e2e tests)`);
