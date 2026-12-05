#!/usr/bin/env python3
"""
Builds docs/report/status.json (consumed by scripts/build-report.mjs) from:
  - REQUIREMENTS.md (ids, groups, titles)
  - the lead's per-requirement verdicts below (status + evidence text)
  - live numbers read from the QA reports in docs/reports/** (so the report cannot drift from the evidence)
Statuses: PASS · PARTIAL · MOCK (implemented, external service not connected) · BLOCKED (needs business input or access the cloud session does not have) · DOC (planning deliverable) · FAIL
Usage: python3 scripts/make-status.py
"""
import json, re, os, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)

def rd(path, default=None):
    try:
        with open(P(path), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default

# ── live numbers ────────────────────────────────────────────────────────────────
e2e = rd("docs/reports/e2e-results.json", {}) or {}
st = e2e.get("stats", {})
E2E = f"E2E (Playwright, build ייצור): {st.get('expected','?')} עברו · {st.get('unexpected','?')} נכשלו · {st.get('flaky','?')} flaky · {st.get('skipped','?')} דולגו בכוונה"
unit = rd("docs/reports/unit-results.json", {}) or {}
UNIT = f"Vitest: {unit.get('numPassedTests','?')}/{unit.get('numTotalTests','?')} בדיקות יחידה ({len(unit.get('testResults', []) or []) or '?'} קבצים)"
lh = rd("docs/reports/lighthouse/summary.json", {}) or {}
def lh_of(url, ff):
    for r in lh.get("results", []):
        if r["url"] == url and r["formFactor"] == ff:
            return r
    return {}
hm, hd = lh_of("/", "mobile"), lh_of("/", "desktop")
LH = (f"Lighthouse בית — מובייל: ביצועים {hm.get('performance')} · נגישות {hm.get('accessibility')} · BP {hm.get('best-practices')} · SEO {hm.get('seo')} (LCP {hm.get('LCP')}, CLS {hm.get('CLS')}, TBT {hm.get('TBT')}); "
      f"דסקטופ: {hd.get('performance')}/{hd.get('accessibility')}/{hd.get('best-practices')}/{hd.get('seo')}")
links = rd("docs/reports/links.json", {}) or {}
LINKS = f"בודק קישורים: {links.get('checked','?')} כתובות פנימיות, {len(links.get('broken', []) or [])} שבורים"
seo = (rd("docs/reports/seo-validation.json", {}) or {}).get("summary", {})
SEO = (f"סריקת SEO: {seo.get('sitemapUrls','?')} כתובות ב-sitemap · {seo.get('ok200','?')} מחזירות 200 · canonical {seo.get('withCanonical','?')} · H1 יחיד {seo.get('withSingleH1','?')} · "
       f"JSON-LD תקין {seo.get('withJsonLd','?')} (שגויים {seo.get('invalidJsonLdPages','?')}) · og:image {seo.get('withOgImage','?')}")
LDTYPES = ", ".join(f"{k} ({v})" for k, v in (seo.get("jsonLdTypes") or {}).items())
axe = rd("docs/reports/a11y-axe.json", {}) or {}
axe_fail = sum(1 for v in axe.values() if v)
AXE = f"axe-core WCAG 2.2 AA (serious/critical): {len(axe)} בדיקות נתיב×רוחב, {axe_fail} עם הפרות"
cons = rd("docs/screenshots/final/console-errors.json", []) or []
shots = len([f for f in os.listdir(P("docs/screenshots/final")) if f.endswith(".png")]) if os.path.isdir(P("docs/screenshots/final")) else 0
SHOTS = f"{shots} צילומי מסך ב-5 רוחבים (390/768/1024/1440/1920) · {len(cons)} שגיאות קונסול/גלישה אופקית"
checks = rd("docs/reports/checks.json", {}) or {}
CHECKS = " · ".join(f"{k}: {'PASS' if v.get('ok') else 'FAIL'}" for k, v in checks.items()) or "ראו checks.json"

def reviews_note():
    out = []
    for n in (1, 2):
        d = P("docs", "reviews")
        if os.path.isdir(d) and any(f.startswith(f"round-{n}-") for f in os.listdir(d)):
            out.append(f"סבב {n}: " + ", ".join(sorted(f for f in os.listdir(d) if f.startswith(f"round-{n}-"))))
    return " · ".join(out) or "—"

# ── verdicts (lead) ─────────────────────────────────────────────────────────────
V = {
 "A1": ("PASS", "דף בית קולנועי ״לילה ויום״: Hero עם אותיות LED נדלקות, 30+, לקוחות, פרויקטים ארציים, תהליך, אנשים. " + LH),
 "A2": ("PASS", "סקשן Daybreak: ״30+״ ענק (Frank Ruhl) שמתקרר מענבר לדיו בגלילה — src/components/home/Daybreak.tsx"),
 "A3": ("PASS", "קיר לקוחות עם הלוגואים האמיתיים (16 מתוך 17 — כולל 9 לקוחות שהוסיף בעל העסק, D-042; טורנדו כשם — לא אומת לוגו) לפי הנחיית בעל העסק, D-039: אפור במנוחה ומתמלא בצבע המותג במעבר עכבר / בכניסה למסך במגע — דף הבית ו-/projects; שמות בטקסט ב-/about"),
 "A4": ("PASS", "סקשן NationalRollout + עמוד /projects: דואר ישראל, בזק, פלאפון, שקם אלקטריק + 5 שלבי החלפה ארצית (ללא מספרי סניפים מומצאים)"),
 "A5": ("PARTIAL", "גדי הלפרין מוצג (People, /about) — שלט זכוכית חי ב-WebGL שמגיב לעכבר (D-040); ללא ביוגרפיה/תמונה כי לא סופקו; לא הומצאו פרטים"),
 "A6": ("PASS", "11 תחומי עיסוק + ״מה אנחנו לא עושים״ (חוצות, מסכים דיגיטליים) בבית, /about, ומנוע ה-AI מפנה בקשות כאלה"),
 "A7": ("PASS", "אין לקוחות/המלצות/פרויקטים/תמונות/מחירים מומצאים; כל עובדה מ-site.ts/קטלוג/הצעת מחיר. בדיקות יחידה מוודאות שאין ₪ בתשובות המנוע"),
 "A8": ("PASS", "Brand Voice ב-docs/CREATIVE_DIRECTION.md; אחיד בצ׳אט, בטפסים, בתבניות המייל (src/lib/server/email-templates.ts) ובסיכום הפרויקט"),
 "A9": ("PASS", "״עוזר AI · כל מפרט נבדק ע״י צוות מאגרית״ בכל הודעת פתיחה ובסטודיו, עמוד /ai-transparency, תגי ״הדמיה רעיונית״, הודעות אמת על מצב שליחה"),
 "A10": ("PARTIAL", "טלפון, דוא״ל, ח.פ וכתובת מנייר הפירמה; העיר לא מופיעה במקור (סומן verify). תנאי שירות מוצגים כציטוט מהצעת דוגמה בלבד (D-017)"),
 "B1": ("PASS", "כיוון מקורי ״Night & Daylight״ + קווי מידה; ביקורת Creative Director עצמאית — " + reviews_note()),
 "B2": ("PASS", "docs/CREATIVE_DIRECTION.md — טבלת השוואה של 3 הכיוונים + נימוק הבחירה"),
 "B3": ("PASS", "src/app/globals.css — טוקנים (צבע, רדיוס, easing, טיפוגרפיה זורמת), קומפוננטות בסיס, מצבי ממשק, reduced-motion, הדפסה"),
 "B4": ("PASS", "אין גרדיאנטים סגולים/כחולים, אין סטוק, Glassmorphism רק ב-header; כרטיסים רק לאובייקטים לבחירה"),
 "B5": ("PASS", "Hero: כותרת ״הרעיון שלכם. השלט שלנו.״, Composer מרכזי מעל הקפל גם ב-390, 6 הצעות פתיחה, אמינות (30+, לקוחות), מסלול המשך"),
 "B6": ("PASS", "DECISIONS.md D-005 — 4 חלופות נבחנו לפי אמון/בהירות/הנעה"),
 "B7": ("PASS", "SignArt (SVG) לכל סגנון: עומק אותיות, יום/לילה, זכוכית+ספייסרים, טקסטורת שמשונית — src/components/visualizer/SignArt.tsx"),
 "B8": ("PASS", "כל הדמיה מסומנת ״הדמיה רעיונית — אינה התחייבות״, כולל חותמת בקובץ PNG המיוצא"),
 "B9": ("PASS", "Scroll-driven ב-CSS בלבד (animation-timeline), הצתה, לפני/אחרי, תאורה אינטראקטיבית; כבוי ב-prefers-reduced-motion. " + LH),
 "B10": ("PASS", "Heebo + Frank Ruhl Libre self-hosted, RTL מלא, מידות עם `.num` (bidi isolate + tabular) — " + SHOTS),
 "B11": ("PASS", "פלטת חומרים: פחם, גרפיט, אלומיניום, נייר + ענבר LED רק למה שמואר"),
 "B12": ("PASS", "דף בית ב-10 פרקים (Hero → שחר → פריסה ארצית → דרך חדשה → פתרונות → חומרים ואור → תהליך → אנשים → FAQ → CTA)"),
 "C1": ("PASS", "תיבת ״איזה שלט תרצו ליצור היום?״ במרכז ה-Hero ובסטודיו — לא בועה בפינה"),
 "C2": ("PARTIAL", "טקסט, תמונות, לוגו, ספר מותג, קובצי עיצוב — נבדקו E2E; סריקת אתר — נבדקה בדפדפן מול אתר ציבורי אמיתי (כתובת בצ׳אט → כרטיס מותג עם שם האתר וצבעים, עם הגנת SSRF); הכתבה קולית — התחלה/עצירה ומצב ״מקשיבים…״ נבדקו עם מיקרופון מדומה, 0 שגיאות; התמלול עצמו תלוי בשירות הדיבור של הדפדפן ואינו זמין בדפדפן headless"),
 "C3": ("PASS", "6 הצעות פתיחה (STARTER_PROMPTS) מתחת לתיבה בבית ובסטודיו"),
 "C4": ("PASS", "ללא הרשמה; ה-Composer ״מתגלגל״ לסטודיו דרך sessionStorage עם המשך השיחה"),
 "C5": ("PASS", "15 סוגי בלוקים (בחירות, חומרים, מידות עם שרטוט חי, כמות, טקסט+חץ, צבעים, העלאה, הדמיה, חלופות, המלצה, השוואה, סיכום, הצעת מחיר, נציג, הודעה) — " + E2E),
 "C6": ("PASS", "דסקטופ: שיחה 40% + סביבת עבודה 60% (שלבים, הדמיה, מפרט ניתן לעריכה, סטטוס מחיר, נציג); מובייל: שיחה/הדמיה/סיכום"),
 "C7": ("PASS", "≤2 שאלות לתור, ללא חזרה, תיקונים באמצע, המלצות מקצועיות, החלפת מסע — " + UNIT),
 "C8": ("PASS", "E2E: משפט אחד → 4 שלטים, 1×1 מ׳, פח, ״יציאה״ + חץ שמאלה, המלצת אלוקובונד, הדמיה, סיכום, בקשת הצעה — tests/e2e/journeys.spec.ts"),
 "C9": ("PASS", "E2E: מידות → כמות → טבעות → מיקום → קובץ עיצוב (העלאת PDF) → סיכום → הצעה; ענף ״צריך עיצוב״ מבקש לוגו/ספר מותג/אתר ומסר"),
 "C10": ("PASS", "E2E: העלאת תמונת חזית → סוג → טקסט → הדמיה על התמונה, יום/לילה → מידות → תאורה → התקנה → סיכום + נציג → הצעה"),
 "C11": ("PASS", "3 מסלולי הזמנה מהקטלוג (אונליין+משלוח / היברידי / מדידה והתקנה) קובעים את זרימת השאלות וה-Handoff"),
 "C12": ("PASS", "שליפה: ״שאלות חובה״ ו״המלצת שדרוג״ מכל מוצר בקטלוג — src/lib/agent/retrieval.ts"),
 "C13": ("MOCK", "מנוע היברידי: כללים מקומיים (פעיל תמיד) + מתאם Claude עם Tool-Calling/zod/Guardrails/Fallback — פעיל רק עם ANTHROPIC_API_KEY (לא הוגדר; נבדק עם לקוח מדומה)"),
 "C14": ("PASS", "Guardrail טקסטואלי חוסם ₪/אחוזים/הנחות/זמני אספקה מפלט ה-LLM; מחיר תמיד requires-review — בדיקות pricing/agent"),
 "C15": ("PASS", "src/lib/agent/knowledge — קטגוריות, חומרים, פנים/חוץ, תאורה, התקנה, קבצים + סימון מידע חסר"),
 "C16": ("PASS", "זיהוי סגמנט (עסק קטן / רשת / רכש / מעצב) משנה סדר שאלות ו-Handoff"),
 "C17": ("PASS", "המשך שיחה אחרי רענון (localStorage), ״שיחה קודמת״, פרויקט שמור בקישור /project/[id]"),
 "C18": ("PASS", "הודעת פתיחה מצהירה ״עוזר AI״ + שורת שקיפות קבועה + /ai-transparency"),
 "D1": ("PASS", "הדמיה דטרמיניסטית מתיאור מילולי בקנה מידה אמיתי (דלת 220 ס״מ / אדם / רכב)"),
 "D2": ("PASS", "תמונת הלקוח כרקע + גרירה/צביטה/מקלדת לשינוי מיקום וגודל — נבדק E2E (store sign)"),
 "D3": ("PASS", "לוגו הלקוח משולב בהדמיה (SignVisualizer)"),
 "D4": ("PASS", "3 חלופות דטרמיניסטיות עם תמונות ממוזערות ובחירה שמעדכנת את המפרט"),
 "D5": ("PASS", "עריכה מהירה (טקסט, צבעים, סגנון, תאורה, ±10%) מסונכרנת למפרט דרך onPatch"),
 "D6": ("PASS", "יום/לילה עם crossfade + 3000/4000/6500K — נבדק E2E"),
 "D7": ("PASS", "לפני/אחרי עם מחיצה נגררת, נגישה למקלדת, ולחיצה אחת על הבמה מזיזה אותה (WCAG 2.5.7)"),
 "D8": ("PASS", "4 מצבי תוצר מוצגים: הדמיה רעיונית / טיוטת עיצוב / גרסה לאישור / קובץ ייצור; תגים בסיכום ובעמוד הפרויקט"),
 "D9": ("MOCK", "ממשק ImageGenerationProvider מוכן (D-011); מודל גנרטיבי דורש מפתח בתשלום — לא חובר"),
 "D10": ("PASS", "סגנון window-decal מקצה לקצה (D-041): זיהוי בשיחה כולל מידות בתוך המשפט, 4 סוגי מדבקות, מידות לכל זגוגית ומספר זגוגיות, צד הדבקה, צבע ויניל; הדמיה על זכוכית ויטרינה עם קווי מידה, דמות 175 ס״מ לקנה מידה, יום/לילה, ועל תמונת חזית שהועלתה — src/components/visualizer/DecalGlass.tsx; 46 בדיקות יחידה + מסע E2E (desktop + mobile)"),
 "E1": ("PASS", "סיכום פרויקט בצ׳אט + /project/[id] על נייר פירמה, מודפס, עם שיתוף ומחיקה"),
 "E2": ("MOCK", "ליד נשמר תמיד; מייל לצוות (magarit4066@gmail.com) + עותק ללקוח דרך Resend כשמוגדר RESEND_API_KEY — כרגע MOCK ל-.data/outbox (מוצג ב-/admin/outbox)"),
 "E3": ("PASS", "אישור רק אחרי 2xx מהשרת; כשל מייל → 502 saved:true ללא ״נשלח״; במצב הדגמה ה-UI אומר זאת במפורש — נבדק E2E בכל 3 המסעות"),
 "E4": ("PASS", "אין מחיר מומצא; PricingProvider מציג שיטת תמחור ומה חסר; הבחנה הערכה/מחייבת/דורשת בדיקה — בדיקות pricing.test.ts"),
 "E5": ("BLOCKED", "התשתית מוכנה (TablePricing, Good/Better/Best) — ממתין למחירון בסיס מאושר ע״י העסק (src/data/price-table.json ריק)"),
 "E6": ("PASS", "אישור עיצוב בעמוד הפרויקט: שם, תאריך, גרסה, SHA-256 + הבהרה שאינה חתימה אלקטרונית מאושרת"),
 "E7": ("MOCK", "/api/payments מדומה בלבד, לא מחייב, מוצג רק למסלול אונליין+משלוח עם סימון ״לא פעיל — דורש חיבור סליקה״"),
 "E8": ("PARTIAL", "בדיקות העלאה: זיהוי סוג לפי תוכן, גודל, רזולוציה נמוכה, הסרת EXIF; Preflight מלא (CMYK, גלישות, וקטור) — ממשק עתידי"),
 "E9": ("PASS", "קישור שיתוף לפרויקט (טוקן), עמוד noindex, מחיקה ע״י הבעלים בלבד"),
 "E10": ("PASS", "אין חיוב ואין ייצור ללא אישור — מוצג בזרימה ובתנאים"),
 "F1": ("PASS", "ניווט רגיל: פתרונות שילוט → קטגוריה → מוצר → יצירת קשר, ללא צ׳אט — " + LINKS),
 "F2": ("MOCK", "טופס /contact עם ולידציה ואנטי-ספאם → ליד; מייל MOCK עד RESEND_API_KEY — נבדק E2E"),
 "F3": ("PARTIAL", "12 עמודי קטגוריה + 126 עמודי מוצר (/signage/p/{slug}) עם תגיות וכפתור לסטודיו; פריטים 76–150 לא סופקו ולכן לא נבנו (D-002)"),
 "F4": ("PASS", "7 מדריכים + FAQ (18 שאלות) שעונים על שאלות אמיתיות"),
 "F5": ("PASS", SEO),
 "F6": ("PASS", "JSON-LD: " + LDTYPES),
 "F7": ("PASS", "llms.txt + llms-full.txt, robots עם סוכני AI (" + ", ".join(seo.get("aiCrawlersNamedInRobots", [])) + "), כל התוכן SSR/SSG קריא ללא JS"),
 "F8": ("PARTIAL", "ישות חברה עקבית (Organization/LocalBusiness בכל עמוד); חסרים sameAs, Google Business Profile, ביקורות — דורש את העסק"),
 "F9": ("PASS", "docs/SEO_AI_READINESS.md מפריד מוכח / מומלץ / ניסיוני; ללא הבטחת דירוג"),
 "F10": ("PASS", "docs/SEO_AI_READINESS.md — ציון 0–100 ל-10 תחומים לפי קריטריונים מדידים + תוצאות אימות"),
 "F11": ("PASS", "אין עמודים גנריים/כפולים; פילטרים noindex עם canonical למרכז"),
 "G1": ("PASS", LH),
 "G2": ("PASS", "הדמיה ו-motion נטענים lazy רק בסטודיו; אפקטים כבים במגע/reduced-motion"),
 "G3": ("PASS", AXE + " · ביקורת נגישות ידנית (מקלדת, פוקוס, קורא מסך) בשני סבבים — 86/100 בסבב 2 (מ-74); הממצאים החלקיים מסבב 2 (פוקוס בסטודיו <1024, ניגודיות שלב תשלום, באנר עוגיות, עורך חץ) תוקנו ואומתו ב-axe · הצהרת נגישות /accessibility עם מגבלות ידועות (רכז/ת נגישות ונגישות המבנה — פעולה עסקית, ראו פערים)"),
 "G4": ("PASS", "כל פעולה זמינה בממשק רגיל (טפסים, קטלוג, טלפון/מייל); קול אופציונלי"),
 "G5": ("PASS", "העלאות: sniff לפי תוכן, חסימת HTML/SVG מסוכן/הרצה, הסרת EXIF; גוף JSON בזרימה עם תקרה (413 מיידי); Rate limit לכל API + תקרה גלובלית ונעילת כניסת מנהל; מייל ללקוח בטקסט קבוע עם מכסות; ליד מקושר לפרויקט רק עם טוקן; סינון CR/LF ו-bidi; Audit log עם IP מגובב — ממצאי S1–S7 מסבב 1 תוקנו ונבדקו מחדש · " + reviews_note()),
 "G6": ("PASS", "LLM רק מציע עדכון מפרט מאומת בסכמה, ללא שדות מחיר; Guardrail טקסטואלי; אין הרצת כלים לא מורשים"),
 "G7": ("PASS", "CSP, HSTS (ייצור), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP — נבדק E2E"),
 "G8": ("PASS", "Consent לפני אנליטיקס, ללא PII, מחיקת פרויקט ע״י הלקוח, שמירת מינימום"),
 "H1": ("PASS", "docs/strategy/04_MEASUREMENT_PLAN.md + אירועים ממומשים (chat_started, file_uploaded, visualization_viewed, summary_viewed, quote_form_viewed…)"),
 "H2": ("PASS", "ConsentBanner — אנליטיקס רק אחרי הסכמה; PII מסונן ב-track()"),
 "H3": ("MOCK", "dataLayer + GA4/Meta Pixel נטענים רק עם NEXT_PUBLIC_GA4_ID/NEXT_PUBLIC_META_PIXEL_ID ואחרי הסכמה; CSP מתרחב אוטומטית"),
 "H4": ("PASS", "log ai-usage (ללא תוכן) + לוח בקרה ב-/admin: זמני תגובה, מצב מנוע, שיעור העברה לנציג"),
 "H5": ("MOCK", "לידים + ציון (חם/פושר/קר) + סטטוסים + סיכום לאיש מכירות ב-/admin; CRM חיצוני דרך CRM_WEBHOOK_URL — MOCK"),
 "H6": ("PARTIAL", "תשתית בלבד: עותק סיכום ללקוח, הפרדת הסכמה שיווקית; תזכורות/משוב — מסמך 05_GROWTH_AUTOMATION_CRM"),
 "H7": ("DOC", "השערות ומדדים לניסויים ב-docs/strategy/03_CRO_BEHAVIORAL_NEURO.md ו-01; אין תשתית A/B פעילה"),
 "H8": ("PASS", "UTM + referrer נלכדים (src/lib/analytics/attribution.ts) ומצורפים לליד"),
 "I1": ("DOC", "docs/strategy/01_BUSINESS_PRODUCT_STRATEGY.md"),
 "I2": ("DOC", "docs/strategy/01_BUSINESS_PRODUCT_STRATEGY.md"),
 "I3": ("DOC", "docs/strategy/03_CRO_BEHAVIORAL_NEURO.md — ללא Dark Patterns"),
 "I4": ("DOC", "docs/strategy/03_CRO_BEHAVIORAL_NEURO.md"),
 "I5": ("DOC", "docs/strategy/02_CUSTOMER_JOURNEY_SERVICE_BLUEPRINT.md"),
 "I6": ("DOC", "docs/strategy/02_CUSTOMER_JOURNEY_SERVICE_BLUEPRINT.md"),
 "I7": ("DOC", "docs/strategy/08_LEGAL_COMPLIANCE.md — נושאים לבדיקת עו״ד, ללא מדיניות מומצאת"),
 "I8": ("DOC", "docs/strategy/09_OPERATIONS_SCALABILITY.md"),
 "I9": ("DOC", "docs/strategy/06_COMPETITIVE_INTELLIGENCE.md"),
 "I10": ("DOC", "docs/strategy/07_INNOVATION_SCORECARD.md"),
 "I11": ("DOC", "FINAL_REPORT.md — מדדי הצלחה והערכה עצמית מנומקת"),
 "I12": ("PASS", "ביקורות רב-תחומיות עצמאיות: " + reviews_note()),
 "J1": ("PASS", "lang=he dir=rtl בכל עמוד; " + SHOTS),
 "J2": ("PASS", E2E + " — חניון, שמשונית, שלט לחנות, מדבקות לחלון ראווה (desktop + mobile)"),
 "J3": ("PASS", CHECKS + " · " + UNIT),
 "J4": ("PASS", SHOTS + " · " + LINKS),
 "J5": ("PASS", "מקרי קצה במנוע (לא יודע, מידות לא סבירות, סתירה, שינוי החלטה, מחוץ לתחום) — בדיקות agent-engine; UI: קובץ לא תקין, רזולוציה נמוכה, כשל רשת/429 עם ניסיון חוזר, המשך אחרי רענון"),
 "J6": ("PASS", "שני סבבי ביקורת עצמאיים עם צילומי מסך אמיתיים ותיקונים — " + reviews_note()),
 "J7": ("PASS", "כל החיבורים מאחורי ממשקים עם מצב MOCK/LIVE לפי משתני סביבה; /admin/integrations מציג מצב; .env.example מתעד"),
 "J8": ("PASS", "FINAL_REPORT.md + docs/report/index.html"),
 "J9": ("BLOCKED", "סשן הענן אינו יכול לכתוב לתיקיית ה-Mac: Remote Control מדווח על Vibe-Coding במצב not_available (תיקייה שהמחשב אינו מציע לסשני ענן), ואין סשן Claude פעיל על המחשב. חלופה בטוחה: הקוד המלא בענף claude/kind-bardeen-z63eb8 ב-GitHub; פקודת git clone לנתיב המדויק מופיעה ב-FINAL_REPORT.md; הוכן כרטיס להפעלת סשן מקומי שמבצע את ההעתקה והאימות על ה-Mac."),
}

# ── parse REQUIREMENTS.md ──────────────────────────────────────────────────────
reqs, group = [], ""
with open(P("REQUIREMENTS.md"), encoding="utf-8") as f:
    for line in f:
        m = re.match(r"^## ([A-J])\. (.+?)(?: \(.*\))?\s*$", line)
        if m:
            group = f"{m.group(1)}. {m.group(2)}"
            continue
        m = re.match(r"^\| *([A-J][0-9]+) *\| *(.+?) *\| *(.+?) *\|", line)
        if m and group:
            rid, title = m.group(1), re.sub(r"\*\*", "", m.group(2))
            status, evidence = V.get(rid, ("FAIL", "לא סווג — לבדיקה"))
            reqs.append({"id": rid, "group": group, "title": title, "status": status, "evidence": evidence, "source": m.group(3)})

counts = {s: sum(1 for r in reqs if r["status"] == s) for s in ["PASS", "PARTIAL", "MOCK", "BLOCKED", "DOC", "FAIL"]}

integrations = [
    {"name": "מנוע AI — Claude (Anthropic)", "mode": "MOCK", "env": "ANTHROPIC_API_KEY, ANTHROPIC_MODEL", "note": "ללא מפתח פועל מנוע כללים מקומי מלא (ברירת מחדל). עם מפתח: Tool-Calling + Guardrails + Fallback אוטומטי."},
    {"name": "מייל לידים + עותק ללקוח (Resend)", "mode": "MOCK", "env": "RESEND_API_KEY, EMAIL_FROM, LEADS_EMAIL_TO", "note": "כרגע נשמר ל-.data/outbox ומוצג ב-/admin/outbox; ה-UI אומר ״מצב הדגמה״. יעד: magarit4066@gmail.com"},
    {"name": "WhatsApp Business (התראה לצוות)", "mode": "MOCK", "env": "WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_NOTIFY_TO", "note": "קישור wa.me ללקוח פעיל; הודעות API — MOCK"},
    {"name": "CRM (Webhook)", "mode": "MOCK", "env": "CRM_WEBHOOK_URL (https)", "note": "לידים, ציון וסטטוס מנוהלים מקומית ב-/admin"},
    {"name": "תשלום אונליין", "mode": "MOCK", "env": "— (דורש ספק סליקה + החלטה עסקית)", "note": "לא ניתן להפעלה דרך env; אין חיוב"},
    {"name": "חתימה/אישור עיצוב", "mode": "PASS", "env": "—", "note": "אישור מקומי עם SHA-256; לא חתימה אלקטרונית מאושרת"},
    {"name": "יצירת תמונות גנרטיבית", "mode": "MOCK", "env": "IMAGE_API_KEY", "note": "הדמיה בפועל = מנוע SVG/Canvas מקומי מדויק-מידות"},
    {"name": "תמלול קול בשרת", "mode": "MOCK", "env": "TRANSCRIPTION_API_KEY", "note": "הכתבה בדפדפן (Web Speech API) פעילה בכרום/אדג׳/ספארי"},
    {"name": "GA4 / Meta Pixel", "mode": "MOCK", "env": "NEXT_PUBLIC_GA4_ID, NEXT_PUBLIC_META_PIXEL_ID", "note": "נטען רק אחרי הסכמה; dataLayer + /api/events פעילים"},
    {"name": "סריקת אתר מותג", "mode": "PASS", "env": "—", "note": "פועל בשרת עם הגנת SSRF; לא נבדק מול אתר חיצוני בסביבה (אין רשת חיצונית)"},
    {"name": "אחסון", "mode": "PASS", "env": "DATA_DIR", "note": "קובצי JSON מקומיים מאחורי שכבת repository — להחלפה ב-DB מנוהל בייצור"},
]

gaps = [
    "פריטי קטלוג 76–150 לא סופקו — לא נבנו ולא הומצאו (קטגוריות 6, 7, 9, 10 מוצגות ״בהתאמה אישית״).",
    "לוגו רשמי, תמונות עבודות אמיתיות, תמונה וביוגרפיה של גדי הלפרין — לא סופקו (מוצגים Wordmark זמני ואיורים מסומנים ״המחשה״).",
    "לוגואי 17 הלקוחות מוצגים לפי הנחיית בעל העסק (D-039, D-042) — מומלץ לוודא הרשאת שימוש מול כל לקוח; לטורנדו נדרש לוגו מאושר (כרגע שם בלבד).",
    "עיר בכתובת החברה, אימות טלפון/ח״פ — מסומנים verify ב-src/lib/site.ts.",
    "מחירון בסיס, זמני אספקה, תנאי אחריות ומדיניות ביטולים — דורשים החלטה עסקית ובדיקת עו״ד.",
    "מפתחות חיבור: RESEND_API_KEY (מייל אמיתי), ANTHROPIC_API_KEY (LLM), WhatsApp, CRM, GA4/Meta, סליקה — כולם MOCK עד הגדרה.",
    "NEXT_PUBLIC_SITE_URL (דומיין ייצור) — canonical/sitemap/OG מצביעים ל-localhost עד שיוגדר.",
    "ייצור: Rate limit ואחסון הם single-instance (זיכרון/JSON) — להחלפה ב-Redis/DB בפריסה מרובת מופעים; להגדיר CLIENT_IP_HEADER/TRUSTED_PROXY_HOPS לפי הפלטפורמה (docs/PLATFORM.md › Deployment security), ADMIN_PASSWORD ו-RATE_LIMIT_SECRET.",
    "הצהרת נגישות: מינוי רכז/ת נגישות (שם ופרטי קשר) ובדיקת נגישות המבנה בכתובת החברה — פעולות עסקיות; ההצהרה אומרת זאת במפורש ואינה מציגה פרטים שלא נבדקו.",
    "התיקייה /Users/doron/Developer/Vibe-Coding/magarit אינה נגישה מסשן הענן (Remote Control: not_available) — הקוד נמצא ב-GitHub בענף claude/kind-bardeen-z63eb8 ויש להעתיקו ל-Mac (git clone -b claude/kind-bardeen-z63eb8 … לנתיב הזה).",
    "מאגר ה-GitHub (yonathan4066/magarit) ציבורי — כולל את מסמך האפיון; מומלץ להפוך לפרטי.",
    "Preflight מלא לקובצי דפוס (CMYK/גלישות/וקטור) ותמלול בשרת — ממשקים עתידיים.",
]

now = datetime.datetime.now(datetime.timezone.utc)
status = {
    "meta": {
        "date": now.strftime("%Y-%m-%d"),
        "generatedAt": now.strftime("%Y-%m-%d %H:%M UTC"),
        "summary": (f"{len(reqs)} דרישות: {counts['PASS']} עברו · {counts['PARTIAL']} חלקיות · {counts['MOCK']} מוכנות לחיבור (מדומות) · "
                    f"{counts['BLOCKED']} חסומות (נתוני עסק / גישה לתיקיית ה-Mac) · {counts['DOC']} מסמכי תכנון · {counts['FAIL']} נכשלו. "
                    "אתר + פלטפורמת Magarit Studio רצים מקומית; כל השירותים החיצוניים מוכנים לחיבור ומסומנים MOCK. פריסת תצוגה (noindex) לבקשת המשתמש: https://magarit-demo.netlify.app — מחוברת ל-GitHub ומתעדכנת אוטומטית בכל push; מצב הדגמה, נתונים זמניים, ללא שליחת מיילים."),
        "localUrl": "http://localhost:3000",
        "runInstructions": "npm install\nnpm run dev            # http://localhost:3000  (admin: /admin · סיסמת פיתוח: magarit-admin)\n\n# ייצור מקומי\nnpm run build && npm start\n\n# בדיקות\nnpm run lint && npm run typecheck && npm test\nnpx playwright test     # בונה/מריץ שרת על :3100 עם DATA_DIR=.data-e2e\nnode scripts/lighthouse.mjs http://localhost:3100 /",
        "lighthouseNote": LH,
        "counts": counts,
    },
    "requirements": reqs,
    "integrations": integrations,
    "gaps": gaps,
}
os.makedirs(P("docs", "report"), exist_ok=True)
with open(P("docs", "report", "status.json"), "w", encoding="utf-8") as f:
    json.dump(status, f, ensure_ascii=False, indent=1)
print(status["meta"]["summary"])
missing = [r["id"] for r in reqs if r["id"] not in V]
print("unclassified:", missing or "none", "| total parsed:", len(reqs))
