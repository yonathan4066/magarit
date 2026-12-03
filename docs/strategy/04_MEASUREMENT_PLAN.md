# 04 — Measurement Plan ו-Event Taxonomy

> דרישות: H1–H4, H8, I11 · NG §26, §27, §40 · עיקרון: מוצר שלא ניתן למדוד אינו מוכן. **פרטיות קודמת**: תוכן שיחות, קבצים ופרטי קשר לעולם לא נשלחים לכלי אנליטיקה/פרסום.

## 1. שאלות עסקיות שהמדידה עונה עליהן
1. מאיפה מגיעים ואיזה ערוץ מביא פניות **איכותיות**? 2. האם הצ׳אט מוביל להדמיה, למפרט, להצעה? 3. איפה נוטשים? 4. כמה עולה ה-AI לכל פרויקט מוכשר? 5. מה קורה אחרי ההצעה (מכירה)? 6. האם החוויה נגישה וקלה (שגיאות, זמן לערך)?

## 2. מוסכמות Taxonomy
- שם אירוע: `object_action` ב-snake_case, פועל בזמן עבר (`file_uploaded`). אירוע = משהו שקרה, לא "ניסיון" (חריגים: `upload_failed`).
- אירוע אחד לפעולה; ללא כפילות בין client ל-server (שימוש ב-`event_id` ל-dedupe).
- ערכי enum באנגלית קטנה; ערכי טקסט חופשי **אסורים** בפרמטרים.
- גרסת סכמה `schema_v` בכל אירוע.

## 3. אירועים (מיושרים עם הקוד הקיים)
פרמטרים משותפים לכל האירועים: `event_id`, `ts`, `session_id` (אקראי, ללא קישור לזהות), `page_path`, `locale`, `device_class` (mobile/tablet/desktop), `consent_state` (analytics: granted/denied), `schema_v`; ו-UTM (`utm_source/medium/campaign/content/term`, `gclid`/`fbclid` קיימים רק כאשר ניתנה הסכמה לפרסום).

| אירוע | מתי | פרמטרים ייעודיים (ללא PII) | המרה? |
|---|---|---|---|
| `page_view` | טעינת עמוד/ניווט | `page_type` (home/studio/guide/legal…), `referrer_class` | — |
| `cta_clicked` | לחיצה על CTA | `cta_id`, `location`, `intent` | מיקרו |
| `chat_started` | הודעה/פעולה ראשונה | `entry_point` (hero/studio/guide), `segment_hint` | **כן** |
| `message_sent` | הלקוח שלח הודעה | `turn_index`, `input_mode` (text/voice/chip), `char_bucket` (אין תוכן) | — |
| `voice_used` | שימוש בקול | `mode` (dictation/recording), `duration_bucket`, `supported` | מיקרו |
| `file_uploaded` | העלאה הצליחה | `file_kind` (photo/logo/pdf/other), `size_bucket` | **כן** |
| `upload_failed` | העלאה נכשלה | `reason` (type/size/network/quality), `file_kind` | — |
| `block_answered` | תשובה לרכיב Generative UI | `block_type`, `block_id`, `answer_type` (ערך מסווג, לא טקסט חופשי) | — |
| `visualization_generated` | נוצרה הדמיה | `source` (scene/photo), `sign_type`, `variant_count`, `gen_ms` | **כן** |
| `visualization_viewed` | הדמיה נצפתה ≥ N שניות | `view_ms_bucket` | מיקרו |
| `variant_selected` | נבחרה חלופה | `variant` (economy/recommended/premium) | מיקרו |
| `day_night_toggled` | מעבר יום/לילה | `to` (day/night) | מיקרו |
| `spec_completed` | המפרט מלא | `fields_missing_count`, `turns_to_complete` | **כן** |
| `summary_viewed` | נצפה סיכום | `has_visualization` | מיקרו |
| `quote_form_viewed` | נצפה טופס הצעה | `source_page` | מיקרו |
| `quote_requested` | נשלחה בקשת הצעה | `sign_type`, `route` (online/hybrid/install), `segment_hint` | **כן (ליבה)** |
| `lead_submitted` | ליד נקלט בשרת | `lead_score_bucket`, `delivery` (live/mock) — נשלח מהשרת | **כן** |
| `handoff_clicked` | בקשה לנציג/טלפון/ווטסאפ | `channel` | **כן** |
| `contact_submitted` | טופס יצירת קשר | `topic` | **כן** |

**אירועים מוצעים להוספה (דורשים תיאום עם בעל הקוד):** `consent_updated` (`analytics`,`marketing`), `experiment_exposed` (`experiment_id`,`variant`), `project_deleted`, `project_shared`, `design_approved` (שלב 3), `ai_error_shown` (`kind`), `chat_abandoned` (נגזר), `export_downloaded` (PNG).

## 4. הגדרות מדדים נגזרים
| מדד | נוסחה |
|---|---|
| Activation | `chat_started` ÷ ביקורים (`page_view` ייחודי) |
| זמן לערך ראשון (TTFV) | חציון `visualization_generated.ts` − `chat_started.ts` |
| השלמת אפיון | `spec_completed` ÷ `chat_started` |
| המרה לבקשת הצעה | `quote_requested` ÷ `chat_started` ו÷ ביקורים |
| איכות ליד | % לידים בציון ≥ סף / % שהפכו להצעה / להזמנה (מסמך 05) |
| נטישה | השלב האחרון שהושג לפי funnel (`chat_started`→`message_sent`→`visualization_generated`→`spec_completed`→`quote_form_viewed`→`quote_requested`) |

## 5. מדיניות PII ופרטיות
| קטגוריה | GA4/אנליטיקה | פרסום (Meta/Google Ads) | שרת (CRM/מייל) |
|---|---|---|---|
| תוכן הודעות/קבצים/הקלטות | **לעולם לא** | **לעולם לא** | כן (לפרויקט בלבד) |
| שם/טלפון/מייל | לא | רק Enhanced Conversions/CAPI **מגובבים (SHA-256)**, **רק עם הסכמה פרסומית** | כן |
| סוג שלט, מסלול, ציון ליד (bucket) | כן | כן (מצומצם) | כן |
| UTM/click IDs | כן (אחרי הסכמה) | כן (אחרי הסכמה) | נשמר בליד |
| IP | אנונימיזציה | — | שימוש לאבטחה בלבד |
כלל: אין טקסט חופשי בפרמטרים; בדיקת PII אוטומטית בסביבת QA (regex לטלפון/מייל).

## 6. Consent Management
- **מצבים:** necessary (תמיד), analytics, marketing/advertising — נפרדים; ברירת מחדל = דחוי (אין pre-checked).
- ממשק: באנר עם "אישור" ו"דחייה" שווי משקל + "הגדרות"; שינוי הסכמה בכל עת מהתחתית.
- **Consent Mode v2:** `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization` — ברירת מחדל `denied`.
- ללא הסכמה: אין טעינת GA4/Meta/Clarity; רק מונים מצטברים ללא זיהוי (אם יוחלט, באישור עו״ד) ודיווח שרתי תפעולי (שגיאות).
- ההסכמה נשמרת (גרסה, זמן) ונגישה לבדיקה.

## 7. מוכנות כלים (NG §26)
| כלי | מטרה | מצב מוצע | הערה |
|---|---|---|---|
| **GTM** | שכבת תיוג יחידה; dataLayer מההזמנות | המלצה: dataLayer אחד, כל התגיות דרך GTM | |
| **GA4** | התנהגות, funnel | אירועי המסמך; המרות: `quote_requested`, `lead_submitted`, `contact_submitted`, `handoff_clicked` | הגדרת "Key events" מצומצמת |
| **Search Console** | חיפוש אורגני | אימות דומיין, sitemap | ללא PII |
| **Meta Pixel + CAPI** | פרסום | רק לאחר הסכמה; `event_id` זהה ל-dedupe בין דפדפן/שרת | אין תוכן שיחה |
| **Google Ads + Enhanced Conversions** | המרות פרסום | `lead_submitted` עם גיבוב מייל/טלפון, רק בהסכמה | |
| **Microsoft Clarity** | הקלטות/heatmaps | **המלצה: מסכים רגישים (שיחה, העלאות, טפסים) מוסתרים (masking)**; ללא הקלטה בסטודיו אלא לאחר החלטה משפטית | סיכון פרטיות גבוה |
| **Server-side tagging** | עמידות בפני חוסמי פרסומות, שליטה ב-PII | שלב 4; הכנת endpoint `/api/events` שמחזיר ack | MOCK כעת |
| **Product analytics** | funnel/cohort | ניתן לשקול PostHog/Amplitude — החלטה עתידית | |
| **CMP** | הסכמה | מנגנון פנימי או ספק | |

**סטטוס כעת:** ה-bridge הצד-לקוח ממתין למודול `track()` צרכני-הסכמה (DOM event זמני בקוד). אין חיבור חי לכלים — **MOCK** עד שיסופקו מזהים.

## 8. UTM ו-Attribution (H8)
קליטת `utm_*` + `gclid/fbclid` (רק בהסכמה) בכניסה הראשונה; שמירה ב-sessionStorage; הצמדה ל-`Lead`. מודל: First-touch + Last-touch (דיווח שניהם); לא "Data-driven" עד שיש נפח.

## 9. כלכלה של AI (NG §27)
| מדד | הגדרה | מקור |
|---|---|---|
| עלות לשיחה | סכום עלויות טוקנים/ספקים ÷ שיחות | לוג שרת (`llm_usage`) |
| עלות להדמיה | עלות תמונה גנרטיבית (אם בשימוש; המדמה הדטרמיניסטי ≈ 0) | |
| עלות לאפיון מלא | עלות ÷ `spec_completed` | |
| עלות לפנייה איכותית / להזמנה | עלות AI ÷ לידים איכותיים / הזמנות | |
| Latency | חציון/P95 תגובה | |
| שיעור הצלחת הדמיה | הדמיות תקינות ÷ ניסיונות | |
| שיעור השלמת שיחות | | |
| העברה לנציג | `handoff_clicked` ÷ שיחות | |
| שגיאות תוכן | סימוני "תשובה שגויה" + סקירה ידנית של מדגם | |
| שביעות רצון | 👍/👎 קצר | |
| קבלת המלצות | `variant_selected` מול ההמלצה | |
| דיוק הצעות | סטיית הערכה מול הצעה סופית (**רק כשתהיה הערכה**) | |
**ממשל עלות:** תקציב חודשי + התראות, rate-limit לכל IP/סשן (קיים), נפילה למנוע כללים מקומי כשחורגים, שימוש במודל זול כברירת מחדל ושדרוג רק להחלטה חשובה.

## 10. מסגרת מדדי הצלחה (NG §40) — יעדים רק עם נתונים
| תחום | מדד | יעד |
|---|---|---|
| חוויית משתמש | זמן לערך ראשון, השלמת משימות, CSAT קצר, "בהירות" (סקר 1 שאלה) | **baseline needed** |
| עסקי | המרת ביקור→שיחה→בקשת הצעה, פניות איכותיות, שיעור סגירה, הכנסה, AOV, CAC, חוזרים | **baseline needed** (הכנסה/AOV/CAC דורשים נתוני העסק) |
| AI | איכות המלצות, דיוק, הצלחת משימות, latency, עלות, CSAT | baseline needed |
| תפעול | זמן הכנת הצעה, ידני לפנייה, שיעור תיקונים, זמן מהזמנה לייצור | baseline needed — **נדרש נתון מהעסק** |
| טכנולוגי | Core Web Vitals (Google: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 — ערכי "טוב" ציבוריים), נגישות WCAG 2.2 AA, זמינות, שגיאות | CWV: יעד ציבורי; השאר baseline |
| נראות | רינדור AEO/GEO, JSON-LD תקין, ביקורים אורגניים | baseline needed |
**הערכה עצמית 1–100 (I11):** נקבעת בדוח הסופי על בסיס בדיקות מבוצעות בפועל; לא נכתבת כאן מראש.

## 11. QA למדידה
בדיקות: אין אירוע כפול (`event_id`); אין PII (סריקה); הסכמה חוסמת טעינה; funnel שלם ב-QA; ניטור נפילת תגים. בעלות: מדידה = Agent F (קוד), אסטרטגיה = מסמך זה.
