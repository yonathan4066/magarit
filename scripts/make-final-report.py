#!/usr/bin/env python3
"""Generates FINAL_REPORT.md from the real machine outputs — nothing here is typed by hand:
docs/report/status.json (requirements + verdicts, made by make-status.py), docs/reports/checks.json (verify-all.mjs),
e2e-results.json (Playwright), lighthouse/summary.json, a11y-axe.json, links.json, seo-validation.json,
docs/report/agents.json, docs/reviews/*.md (score lines) and docs/report/self-assessment.md (written by the lead).
Usage: python3 scripts/make-final-report.py
"""
import json, os, re, glob
from datetime import datetime, timezone

R = "docs/reports"


def load(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def cell(s):
    return str(s if s is not None else "").replace("|", "\\|").replace("\n", " ")


status = load("docs/report/status.json")
meta, reqs, integ, gaps = status["meta"], status["requirements"], status["integrations"], status["gaps"]
checks = load(f"{R}/checks.json", {})
e2e = load(f"{R}/e2e-results.json")
lh = load(f"{R}/lighthouse/summary.json")
axe = load(f"{R}/a11y-axe.json", {})
links = load(f"{R}/links.json")
seo = load(f"{R}/seo-validation.json")
agents = load("docs/report/agents.json", [])
label = {"PASS": "עבר", "PARTIAL": "חלקי", "MOCK": "מדומה", "BLOCKED": "חסום", "DOC": "תיעוד", "FAIL": "נכשל"}

out = []
w = out.append
now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
w("# דוח סופי — מאגרית מימד · Magarit Studio\n")
w(f"_נוצר אוטומטית ע״י `scripts/make-final-report.py` · {now} · מקור הנתונים: קובצי הדוחות ב-`docs/reports/` (פלט אמיתי של הכלים)._\n")
w("> דוח HTML מעוצב: `docs/report/index.html` (לפתוח בדפדפן). צילומי מסך: `docs/screenshots/`.\n")

w("## 1. תקציר\n")
w(meta["summary"] + "\n")
c = meta["counts"]
w("| סטטוס | מספר |\n|---|---|")
for k in ["PASS", "PARTIAL", "MOCK", "BLOCKED", "DOC", "FAIL"]:
    w(f"| {k} · {label[k]} | {c.get(k, 0)} |")
w("")
w("**פריסה (Deploy):** לא בוצעה פריסה ציבורית (לפי ההנחיה). הקוד מוכן ל-build ייצור; לפני העלאה לאוויר נדרשים הפריטים בסעיף 7 (מפתחות, אימות פרטי קשר, מאגר פרטי).\n")

w("## 2. בדיקות — תוצאות אמיתיות\n")
w("| בדיקה | תוצאה | פירוט |\n|---|---|---|")
for k, v in checks.items():
    w(f"| {cell(k)} | {'PASS' if v.get('ok') else 'FAIL'} | {cell(v.get('detail'))} |")
if e2e:
    st = e2e["stats"]
    ok = st["unexpected"] == 0
    w(f"| E2E (Playwright, דסקטופ 1440 + Pixel 7) | {'PASS' if ok else 'FAIL'} | עברו {st['expected']} · נכשלו {st['unexpected']} · לא יציבות {st['flaky']} · דולגו {st['skipped']} (בדיקות דסקטופ-בלבד בפרויקט המובייל ולהפך) · {round(st['duration']/1000)} שנ׳ · {cell(st['startTime'])} |")
if links:
    w(f"| קישורים פנימיים | {'PASS' if not links['broken'] else 'FAIL'} | נבדקו {links['checked']} · שבורים {len(links['broken'])} |")
if axe:
    viol = sum(len(v) for v in axe.values() if isinstance(v, list))
    w(f"| axe-core (WCAG 2.1 AA) | {'PASS' if viol == 0 else 'FAIL'} | {len(axe)} בדיקות (עמוד × רוחב) · {viol} סוגי הפרות |")
if seo:
    s = seo["summary"]
    w(f"| סריקת SEO/JSON-LD | {'PASS' if not s['problems'] else 'PARTIAL'} | {s['sitemapUrls']} כתובות ב-sitemap · 200: {s['ok200']} · canonical: {s['withCanonical']} · h1 יחיד: {s['withSingleH1']} · JSON-LD תקין: {s['withJsonLd'] - s['invalidJsonLdPages']} · og:image: {s['withOgImage']} · בעיות: {len(s['problems'])} |")
w("")
if seo and seo["summary"]["problems"]:
    w("בעיות SEO שנותרו: " + "; ".join(cell(p) for p in seo["summary"]["problems"][:15]) + "\n")

if lh:
    w("### Lighthouse (build ייצור, " + cell(lh.get("ranAt", "")) + ")\n")
    w("| עמוד | מכשיר | ביצועים | נגישות | Best Practices | SEO | LCP | CLS | TBT |\n|---|---|---|---|---|---|---|---|---|")
    for r in lh["results"]:
        w(f"| `{r['url']}` | {r['formFactor']} | {r.get('performance')} | {r.get('accessibility')} | {r.get('best-practices')} | {r.get('seo')} | {cell(r.get('LCP'))} | {cell(r.get('CLS'))} | {cell(r.get('TBT'))} |")
    w("")

w("## 3. סטטוס לכל דרישה\n")
w("PASS = מומש ונבדק · PARTIAL = חלקי · MOCK = ממשק מוכן במצב הדגמה · BLOCKED = חסום בתלות חיצונית · DOC = מסמך תכנון. מקור הדרישות: `REQUIREMENTS.md`.\n")
group = None
for r in reqs:
    if r["group"] != group:
        group = r["group"]
        w(f"\n### {group}\n")
        w("| מזהה | דרישה | סטטוס | ראיה |\n|---|---|---|---|")
    w(f"| {r['id']} | {cell(r['title'])} | {r['status']} | {cell(r['evidence'])} |")
w("")

w("## 4. חיבורים חיצוניים — MOCK מול LIVE\n")
w("| שירות | מצב נוכחי | משתני סביבה להפעלה | הערה |\n|---|---|---|---|")
for i in integ:
    w(f"| {cell(i['name'])} | {i['mode']} | `{cell(i['env'])}` | {cell(i['note'])} |")
w("")

w("## 5. סבבי ביקורת עצמאיים\n")
for f in sorted(glob.glob("docs/reviews/*.md")):
    txt = open(f, encoding="utf-8").read()
    title = (re.search(r"^#\s+(.+)$", txt, re.M) or [None, os.path.basename(f)])[1]
    score = re.search(r"(?:ציון|Score)[^\n]{0,40}?(\d{1,3})\s*/\s*100", txt)
    w(f"- [{cell(title)}]({f})" + (f" — ציון {score.group(1)}/100" if score else ""))
w("\nצילומי לפני/אחרי: `docs/screenshots/review-round-1/`, `docs/screenshots/review-round-2/`.\n")

w("## 6. צוות הסוכנים\n")
w("| סוכן | מודל | תחום | תוצרים | שולב |\n|---|---|---|---|---|")
for a in agents:
    w(f"| {cell(a['name'])} | {cell(a['model'])} | {cell(a['scope'])} | {cell(a['output'])} | {'כן' if a.get('integrated') else 'חלקית'} |")
w("")

w("## 7. מה נותר / חסמים (בלי ייפוי)\n")
for g in gaps:
    w(f"- {g}")
w("")

w("## 8. הפעלה מקומית\n")
w("```bash\n" + meta["runInstructions"] + "\n```\n")
w(f"כתובת מקומית: {meta['localUrl']}\n")

if os.path.exists("docs/report/self-assessment.md"):
    w(open("docs/report/self-assessment.md", encoding="utf-8").read().strip() + "\n")

w("## מסמכים נלווים\n")
w("`REQUIREMENTS.md` · `DEFINITION_OF_DONE.md` · `DECISIONS.md` · `PROGRESS.md` · `docs/PLATFORM.md` · `docs/CREATIVE_DIRECTION.md` · `docs/SEO_AI_READINESS.md` · `docs/strategy/` · `docs/reviews/`\n")

open("FINAL_REPORT.md", "w", encoding="utf-8").write("\n".join(out))
print(f"FINAL_REPORT.md written: {len(out)} lines, {len(reqs)} requirements")
