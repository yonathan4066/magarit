# Review round 1: UX, CRO and conversational commerce

**Reviewer:** independent UX/CRO/conversational-commerce review (Claude)
**Date:** 2026-12-03
**Build:** production on `http://localhost:3100`. No LLM key, so the rule engine answered (about 0.4 s per turn). Email, CRM and WhatsApp were MOCK.
**Method:** I ran Playwright scripts end to end at 1440×900, at 390×844 (touch), and with Playwright's `iPhone 13` profile on Chromium. I covered 5 journeys plus extra probes: hero attachments, free-text answers, the handoff menu, before/after, download, mic denial, the visual editor syncing to the spec, approval and deletion on the project page as owner and as an anonymous viewer, anti-bot timing, and the stored leads in admin.
**Screenshots:** `docs/screenshots/review-round-1/ux/`. Prefixes: `j1` parking, `j2` banner, `j3` store sign, `j4` edge cases, `j5` re-entry, free text and handoff, `j6`/`j7` catalog and contact, `j8` approval, `j9`/`j10` visualizer, `j11`/`j12` hero logo, `m1`–`m4` mobile probes.

---

## 1. Score: **72 / 100**

| Area | Weight | Score | Notes |
|---|---|---|---|
| Core chat to quote flow completes (desktop) | 20 | 18 | All 3 core journeys reach summary, quote and confirmation. A one-sentence parking request is fully understood. Corrections work. |
| Mobile studio | 15 | 7 | Good tab design, but on Chromium/Android the quick-reply chips need two taps, and after a quick reply the tab bar (שיחה/הדמיה/סיכום) disappears (issue 1). |
| Visualization truthfulness and personalization | 15 | 9 | Facade overlay, day/night, before/after and the scale figure are excellent. The chat variants show "מאגרית" instead of the customer's text, and logos and print files are ignored by the visual (issues 3–5). |
| Spec integrity (what sales receives) | 15 | 9 | Recommendations can be silently dropped. Material conflicts across surfaces. An upsell contradicts the advice before it. The install city is never captured (issues 2, 6, 7, 9). |
| Trust and truthfulness | 15 | 13 | No prices anywhere. Every visual is labeled "הדמיה רעיונית". AI is disclosed. The stage ladder and demo mode are honest. The contact-form confirmation is a model answer. The Studio confirmation is softer (issue 10). |
| Non-chat path | 10 | 8 | Catalog to category to product to Studio works, and the product is loaded with the right first question. On mobile the CTA is 2.5–11 screens down (issue 11). |
| Forms and lead capture | 10 | 8 | Correct input types, autocomplete, LTR phone field, Hebrew inline errors, focus on the first error. The anti-bot message blames the user. Email is required in the quote form. |

The product is close. Desktop is already persuasive and honest. Most of the 28 deducted points come from **one mobile interaction bug** and from **places where the AI does not reflect what the customer gave it**: their text, their logo, their print file, their answers, and the advice it gave a moment earlier.

---

## 2. Issues (ordered by severity)

### 1. [critical] Mobile quick-reply chips swallow the first tap and hide the mobile tab bar for the rest of the session
- **Where:** Every journey, at every quick reply ("אין לי תמונה כרגע", "לשלוח בקשה להצעת מחיר", "1"/"2"/"2×1 מ׳", and so on). Mobile, Chromium touch. iOS Safari does not focus a button on tap, so the iPhone impact is likely smaller. This was verified in Chromium only.
- **Evidence:**
  - `m4-mobile-after-tap1.png`: first tap on "אין לי תמונה כרגע" gave messages 2 → 2 (nothing sent). The tab bar is gone and focus is on the chip.
  - `m4-mobile-after-tap2.png`: the second tap sends (2 → 4), but the tab bar is still hidden. It stays hidden even after tapping the chat area.
  - `m3-mobile-after-quote-quickreply.png` and `m2-iphone-02-after-quickreply.png`: "לשלוח בקשה להצעת מחיר" does nothing, and the שיחה/הדמיה/סיכום bar disappears.
- **Why it hurts:**
  - Quick replies are the main affordance on mobile. A dead first tap reads as "broken".
  - Losing the tab bar hides the visualization and the summary. These are the wow moment and the conversion surface for most mobile visitors.
- **Root cause:** `src/components/studio/Studio.tsx:266` wraps the whole `StudioComposer` (including the suggestion chips) in `onFocus/onBlur → setComposerFocus`. When a chip gets focus:
  1. Lines 341 and 344 remove the transparency line and the `<nav>`.
  2. The layout shifts between mousedown and mouseup, so the click lands outside the chip.
  3. The chip unmounts once `busy` is set, so `onBlur` never fires and `composerFocus` stays `true`.
- **Fix:**
  1. Track focus only on the `<textarea>` (pass `onFocus/onBlur` into `StudioComposer` for `taRef`), or check `e.target instanceof HTMLTextAreaElement`.
  2. Reset `composerFocus` on send and when `busy` changes.
  3. Add `onPointerDown={(e) => e.preventDefault()}` to the chips in `src/components/studio/StudioComposer.tsx:~170` so they never steal focus.
  4. Better still, detect the on-screen keyboard with `visualViewport` resize instead of focus.

### 2. [major] A professional recommendation is silently dropped when the user answers another live block first
- **Where:**
  - J1 (C8 core): the Alucobond recommendation is shown alongside the finishing and install blocks.
  - J2: the mesh recommendation is shown alongside the print-file upload.
  - Desktop and mobile.
- **Evidence:**
  - J4-C: I answered "התקנה → משלוח" first. Then `recommendation` live count was 0. The Alucobond advice is gone and the material stays "פח".
  - J2: I uploaded `banner-design.pdf` while "המלצה: רשת מאש לאזור חשוף לרוח" was live. The flow jumped to the summary with "חומר: טרם נקבע" and the recommendation was never answered (`j2-desktop-06-after-upload.png`).
- **Why it hurts:** The expert advice is the differentiator (S1 §13 "המלצת חומר"). Losing it means a worse product and an unanswered question in the lead. Customers answer blocks in any order, and on mobile they often answer the one nearest the composer.
- **Fix:** In `src/lib/agent/engine.ts`, `pickRecommendation` (line 898) filters by `ctx.shown`, so a recommendation that was shown once is never offered again even if unanswered. Fix it in one of these ways:
  - Track *answered* recommendations separately and keep an unanswered one live (do not supersede it), or
  - Re-offer it before the summary (line ~497), or
  - Ask the recommendation alone, before the other slots on that turn.

### 3. [major] The "חלופות להשוואה" variants in the chat show the word "מאגרית", not the customer's sign, and variants 1 and 3 are identical
- **Where:** J3 store sign, after the text is entered. This happened with every style tried (lightbox, 3D letters, halo).
- **Evidence:**
  - `j3-desktop-09-variants.png`: the customer typed "קפה לוטוס", and all three variant cards read "מאגרית". Variants 1 and 3 are pixel-identical (lit, lit); variant 2 is unlit.
  - Also seen in `j9-desktop-02-edited.png` and `j10-desktop-02-before-after-moved.png`.
  - By contrast, the workspace "3 חלופות להשוואה" panel renders "קפה לוטוס" correctly (`j3-desktop-08-alternatives.png`).
- **Why it hurts:**
  - It looks like a template bug at the exact moment the customer is asked to choose.
  - The company's own name on the customer's sign reads as careless.
  - Choosing between two identical options is meaningless.
- **Fix:** In `src/components/studio/blocks/ChoiceBlocks.tsx:234` (`VariantsBlock`), `ArtSlot visual={style} lit={i % 2 === 0}` passes no text and only toggles lit/unlit. Instead:
  - Render the same variant generator the workspace "חלופות" panel uses (`src/components/visualizer/SignVisualizer.tsx`), with `project.text` and the facade photo.
  - Label each card by what actually differs (for example "לבן חם · מסגרת שחורה").

### 4. [major] A logo attached on the home page (or in the composer) is ignored and then requested again
- **Where:** Home hero → attach `logo.png` → "זה הלוגו שלי, אני צריך שלט מואר לחזית של מספרה". Desktop.
- **Evidence:**
  - `j11-desktop-02-studio-with-logo.png`: there is no "קיבלתי את הלוגו", the visualization shows "שם העסק", and the spec lists the file as a generic "קובץ logo.png".
  - `j12-desktop-logo-reasked.png`: two turns later the assistant says "ואם יש לוגו, העלו אותו" and shows a "לוגו (לא חובה)" upload block.
- **Why it hurts:**
  - It violates "זוכר, לא חוזר" (C7) and D3 (use the customer's logo).
  - It is the first thing an engaged visitor does, and the AI looks like it did not see it.
- **Fix:**
  - In `src/lib/agent/engine.ts` §2 attachments (lines 250–272), only typed kinds are acknowledged. For an untyped upload from `HeroComposer.tsx` or `StudioComposer.tsx`, classify it as follows:
    - "לוגו" in the text or "logo" in the file name → `logo`.
    - A wide photo → `storefront-photo`.
    - Otherwise, reply "קיבלתי — זה לוגו, תמונת חזית או קובץ להדפסה?" with a one-tap choices block.
  - Skip the logo upload request when a logo is already attached.
  - Feed the logo to the visualizer.

### 5. [major] Customer assets do not show up in the visual: the banner with a ready print file shows "שם העסק", and the /project page shows a generic wall
- **Where:** J2 (שמשונית + `banner-design.pdf`) and J3 (`/project/[id]`).
- **Evidence:**
  - `j2-desktop-08-workspace.png` and `j2-iphone-08-tab-visual.png`: after the PDF is uploaded, the banner still reads "שם העסק". The spec shows "טקסט / צבעים: טרם נקבע", although both are defined by the file.
  - `j3-desktop-12-project-page.png`: the shareable summary shows the sign on a dark brick wall, not on the storefront photo the customer uploaded and saw in the Studio.
- **Why it hurts:** The visual is the persuasion asset that gets forwarded to a partner or landlord. A placeholder, or a scene that is not theirs, reduces belief that "this is my project".
- **Fix:**
  - When a `design-file` exists, show its first page or a thumbnail on the banner. Failing that, show a neutral placard: "העיצוב שלכם: banner-design.pdf".
  - Set the spec text and color rows to "לפי הקובץ המצורף" (`src/components/studio/labels.ts`, `SpecSheet.tsx`, `src/components/visualizer/SignArt.tsx`/`SignVisualizer.tsx`).
  - On the project page, use the facade snapshot. `onSnapshot` already exists in `VisualizerSlot.tsx`.

### 6. [major] The spec contradicts itself across surfaces, and "סיימנו לאפיין" sits next to 3–6 "טרם נקבע" rows
- **Where:** The summary in all three journeys and the printable `/project` page.
- **Evidence:**
  - J3 (`j3-desktop-10-summary.png`): after accepting "עוברים לארגז פלקס" there are three different material statements:
    - product: "ארגז אור עם חזית מתוחה (פלקס / פנפלקס)"
    - visualizer footer: "אקריליק (פרספקס)"
    - spec: "חומר: טרם נקבע"
    - The same summary also shows "כמות: טרם נקבע" for one storefront sign.
  - J1 (`j1-desktop-06-summary.png`): a parking sign shows "תאורה / צבעים / מקור עיצוב: טרם נקבע".
  - J2: the banner shows "חומר / טקסט / צבעים / התקנה: טרם נקבע", although the visualizer footer says "ויניל / שמשונית".
- **Why it hurts:**
  - It reads as unfinished or contradictory exactly when the AI claims it is done.
  - Sales receives an ambiguous spec and must call back.
- **Fix:**
  - `src/lib/agent/engine.ts:834`: the `rec-lightbox-flex` accept patch sets only `productId: 3`. Also set `material`.
  - Make the visualizer (`src/lib/visualizer/scene.ts:201`) derive the face material from the product.
  - `src/components/studio/SpecSheet.tsx:147` shows every `editable` row even when empty. Hide rows that do not apply to the journey (lighting and colors for parking; text and colors when a print file exists), or show "לא רלוונטי", "לפי הקובץ" or "1 (ברירת מחדל)".

### 7. [major] The summary-time upsell contradicts the size and the recommendation the user just accepted
- **Where:** J3, a 400×80 lightbox. The user had just accepted flex *because* the sign is over 3 m.
- **Evidence:** `j3-iphone-11-saved.png` shows "רעיון לשדרוג — במידה של עד 3 מטר אפשר לשקול ארגז פרספקס קשיח…" offered for a 4 m sign.
- **Why it hurts:** It contradicts advice given one turn earlier. That damages expert credibility, which is the brand promise.
- **Fix:** `src/lib/agent/engine.ts:875` excludes `[108, 64, 2, 17, 47]` from the generic upsell, but not product 3. Its `catalog.json` upsell is conditional ("עד 3 מטר"). Add 3 to the exclusion list, or apply the condition (`widthCm <= 300`).

### 8. [major] The primary CTA "לשלוח בקשה להצעת מחיר" does not take the user to the form
- **Where:** The summary turn in every journey.
- **Evidence:**
  - Desktop (`m3-desktop-after-quote-quickreply.png`): the click posts a user bubble, then the assistant prints a duplicate "סיימנו לאפיין — הנה סיכום הפרויקט…". The quote form stays below the fold (top 1010 px in a 900 px viewport).
  - Mobile: nothing happens (issue 1).
- **Why it hurts:**
  - This is the single conversion action. It produces noise instead of progress.
  - The form is about 1,000 px tall under a long summary.
- **Fix:**
  - Treat the chip as a client-side action: scroll the existing `quote-form` block into view and focus "שם מלא" (`Studio.tsx` `onSend`, `engine.ts:532` suggestions).
  - Do not re-render the summary.
  - Consider rendering the quote form *above* the long spec table on mobile, or collapsing the table to 4 key rows plus "הצגת המפרט המלא".

### 9. [major] The installation city/location is never captured, although pricing says it is required
- **Where:**
  - J3 store sign with installation: the AI says "כדי לתמחר צריך עוד: עיר ההתקנה, מדידה בשטח…".
  - J1 parking with "התקנה ע״י מאגרית": location is never asked at all.
- **Evidence:**
  - The only prompt is a parenthetical "(ואם תרצו — גם באיזו עיר.)" with no input (`slots.ts:404`).
  - The quote form has no location field, only a placeholder hint ("כתובת להתקנה").
- **Why it hurts:** Every install lead needs a callback just to learn where it is. That slows response and lowers lead quality.
- **Fix:**
  - Add an optional "עיר / יישוב ההתקנה" input to the install-details block (`src/lib/agent/slots.ts:~404`).
  - Show it as a conditional field in `src/components/forms/LeadForm.tsx` when `installation.needed`.
  - `src/lib/pricing/index.ts:98` already knows it is missing.

### 10. [major] In demo mode the Studio quote confirmation promises more than the contact form, and offers no fallback
- **Where:** J1, J2 and J3 confirmation.
- **Evidence:**
  - Studio (`j1-desktop-09-confirmation.png`):
    - A green check: "הבקשה נשמרה במערכת (מצב הדגמה — שליחת מייל אמיתית לא מחוברת עדיין)".
    - The AI: "תודה! הבקשה נקלטה… 1. מומחה מאגרית עובר על המפרט…".
    - A success notice: "בקשת הצעת המחיר נקלטה ותיבדק ע״י צוות מאגרית".
  - Contact page (`j7-desktop-04-contact-sent.png`): "נשמר במצב הדגמה — לא נשלח מייל בפועל… הצוות **לא** קיבל הודעה. לפנייה אמיתית התקשרו 050-5365460…".
- **Why it hurts:** In demo mode a real visitor would wait for a review that never happens. The two lead paths should tell the same truth. Neither confirmation sets a response-time expectation or gives a reference number.
- **Fix:**
  - `src/components/studio/QuoteSlot.tsx:36` (`deliveryMessage`) and `src/lib/agent/engine.ts:1032–1040`: when delivery is not `sent`, reuse the contact-form copy with warning tone and tel/WhatsApp buttons. Make the "מה קורה עכשיו" steps conditional.
  - In real mode, add "נחזור אליכם תוך X" and the project number.

### 11. [major] Mobile catalog to product pages have no reachable CTA
- **Where:** `/signage/[category]` and `/signage/p/[slug]` at 390 px.
- **Evidence:**
  - Measured CTA positions:
    - "התחילו עם פריט זה": at y≈2,062 px (parking product), 3966 px page.
    - Same CTA: at y≈2,426 px (flex lightbox).
    - Category page "התחילו ב־Magarit Studio": at y≈9,465 px.
  - The header "התחילו פרויקט" is hidden on mobile.
  - `m1-mobile-product-top.png` and `j6-mobile-03-product.png`.
- **Why it hurts:** The non-chat path (F1/F3) is where comparison shoppers land from search. On mobile they must scroll 2.5–11 screens to act.
- **Fix:** Add a sticky bottom CTA bar on mobile category and product pages ("קבלו הדמיה בצ׳אט" plus a phone icon), or move the dark CTA card directly under the hero image below `lg` (`src/app/(site)/signage/p/[slug]/page.tsx`, category page in `src/app/(site)/signage/[category]`).

### 12. [minor] First-turn overload, odd copy order, repeated questions, and a shifting progress count
- **Evidence:**
  - J1 first reply (`j1-mobile-03-studio-first.png`): intro, recap, then "יש לי המלצה מקצועית אחת:" followed immediately by two *unrelated* questions (finishing and install). Four blocks are live at once (recommendation, visualization, finishing, install).
  - J3: "רשמתי: יש נקודת חשמל. שני פרטים להתקנה: באיזה גובה **והאם יש נקודת חשמל קרובה**?" asks again for what was just answered.
  - The progress denominator changes mid-flow ("1 מתוך 5" → "5 מתוך 6").
- **Fix:**
  - `engine.ts:488`: place the recommendation sentence directly above its block, or drop it.
  - `slots.ts:404`: build the install-details text from the missing sub-slots only.
  - `engine.ts:546`: use a fixed denominator per journey, or a step bar without numbers.

### 13. [minor] The consent banner covers the AI's first reply in the Studio
- **Evidence:** In `j1-desktop-03-studio-first.png` and `j1-mobile-03-studio-first.png`, the banner sits at the top and hides "רשמתי: 4 שלטים · 1×1 מ׳ · יציאה…", the proof that the AI understood. On mobile it covers about a third of the screen.
- **Fix:** In the Studio, render consent as a compact strip above the composer, or after the first reply has been visible for a few seconds (`src/components/consent/*`).

### 14. [minor] Form friction: anti-bot error wording, and email required in the quote form
- **Evidence:**
  - Filling at autofill speed gives "הטופס נשלח מהר מדי. בדקו את הפרטים ונסו לשלוח שוב." (`j8-desktop-01-quote-too-fast.png`). This comes from `src/app/api/leads/route.ts:34` and `lead-rules.ts:52` (2.5 s from render).
  - The quote form requires email although phone is required. The contact form makes email optional.
- **Fix:**
  - In `LeadForm.tsx`, if under `MIN_FILL_MS`, wait out the remainder silently (spinner) and submit, keeping the honeypot as the main signal.
  - Make email optional in the quote form ("נשלח לכם עותק אם תמלאו").

### 15. [minor] Copy and detail glitches
- Product page: "המחיר נקבע לפי **לפי** יחידה ומידה" (`src/app/(site)/signage/p/[slug]/page.tsx:217–219`, because the label already contains "לפי").
- Quote note: "(לפי מ״ר (מינימום הזמנה))", nested parentheses from `pricingMethod` (`engine.ts` quote-form note).
- Product name with example text in the spec and quote line: "שלט לחניון פרטי / בניין מגורים ('חניה לדיירים בלבד – רכב זר ייגרר') · «חניה פרטית»". Strip the parenthetical example in the label.
- Dimensions inputs show gray placeholders "100" and "50" that look prefilled and contradict the 300×80 default in the visualizer (`j3-desktop-06-visual-day.png`, `InputBlocks.tsx`). Use "למשל 300" or the visualizer default.
- After a free-text answer ("אין לי עיצוב, יש לי לוגו ואתר…"), the collapsed design block says "עיצוב — לא נענה" (`j5-desktop-c-handoff.png`). Mark it as answered when the engine captured the slot from text.

---

## 3. What already works well (keep it)
- **Understanding one sentence.** "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה" is fully extracted on turn 1 (quantity, size, material, text, arrow direction). The visual shows a correct left arrow with dimension callouts. Free-text answers also work: "2 על 1 מטר, 3 יחידות", "עם טבעות מסביב, לגדר באתר בנייה".
- **Corrections feel natural.** "בעצם 3 שלטים", "ושהחץ יהיה ימינה" and "ובגודל 60 על 40" each produce "עדכנתי…", and the visual and spec update instantly (`j4-desktop-C2-correction2.png`).
- **Honest scope.** For "בילבורד דיגיטלי" and "מסך LED", the reply is "בכנות: … אינו בתחום של מאגרית מימד", followed by in-scope alternatives as one-tap cards (`j4-desktop-B1-billboard.png`).
- **The "not sure" path** goes goal, then a 3-way comparison table (look, at night, advantage, pricing method, route), then style. This is good consultative selling (`j4-desktop-A2-notsure-after.png`).
- **Truthfulness is consistent.**
  - No price anywhere, and the pricing *method* is stated.
  - "הדמיה רעיונית · אינה התחייבות" appears on every visual.
  - The stage ladder (הדמיה רעיונית → טיוטה → גרסה לאישור → קובץ ייצור) explains what is real.
  - AI is disclosed in the first message, and there is an "איך זה עובד" link.
  - Demo mode is stated.
  - A failed brand scan says "לא הצלחנו לקרוא את www.example.co.il — אפשר לצרף לוגו במקום".
  - Microphone denial says "אין הרשאת מיקרופון. אפשר להקליד במקום".
- **Visualizer quality.**
  - Overlay on the uploaded facade.
  - Day/night with a convincing glow.
  - Before/after slider (keyboard accessible).
  - Human figure for scale.
  - PNG download.
  - The inline editor syncs to the spec and persists across reloads (`j9`, `j10-*`).
- **Memory and continuity.**
  - Reload restores the conversation.
  - A new hero request starts a fresh project and keeps "שיחה קודמת — חזרה אליה".
  - The "פרויקט חדש" confirmation is clear.
- **Human handoff everywhere.** The header "דברו עם נציג" offers phone, a WhatsApp deep link prefilled with the project summary (number, product, size, quantity), and email. Complex projects get a handoff block automatically.
- **Project page.** It has a letterhead, project number, print/PDF, share link (verified copy), an owner-only delete (anonymous viewers do not see it), approval with name validation, a version hash, and an honest legal note about non-qualified e-signatures.
- **Forms.**
  - `type=tel`/`email`, `autocomplete`, `dir=ltr` on phone.
  - Clear Hebrew inline errors and Israeli-phone validation.
  - Focus moves to the first error.
  - The honeypot is hidden from assistive technology.
  - The contact-page demo confirmation is exemplary.
- **Catalog to Studio hand-off.** `/studio?product=108` opens with "אני מעוניין בשלט חניון סטנדרטי" and asks the right first question (text plus an arrow picker). Product pages pre-list "מה היועץ ישאל אתכם", which sets expectations well.

---

### Notes
- The leads I created all start with "סוקר" or "סוקר UX" (for example "סוקר UX חניון", "סוקר UX פנייה", "סוקר אוטופיל"), and there are several `/project/*` records. Delete them if you want a clean demo.
- I removed my two admin screenshots (`adm-01-leads.png`, `adm-02-lead-detail.png`) because they showed other agents' test data. An orchestrator commit had already tracked them, so the deletion shows as unstaged in `git status`.
