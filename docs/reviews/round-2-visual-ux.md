# Review round 2: visual, UX and CRO (Magarit Studio)

Reviewer: independent creative director + UX/CRO lead · Build: production at `localhost:3100` (data dir `.data-e2e`, not restarted) · Date: 2026-12-03
Evidence: real Playwright/Chromium screenshots in `docs/screenshots/review-round-2/visual-ux/` (253 files). Locale he-IL. Desktop 1440×900. Mobile 390×844 with `isMobile`, `hasTouch`, DPR 2 and `page.tap`. Consent preset via `addInitScript`, except for the dedicated `consent-*` captures.

How it was tested:
- **Home:** real scroll-step captures at 390, 768, 1440 and 1920 (`home-<w>-sNN.png`), plus the IdeaToSpec demo after it played (`home-<w>-newway-played.png`).
- **Pages:** fold and full captures at 1440 and 390 of `/signage`, two categories (`cat-lightboxes`, `cat-letters`), two products (`prod-parking`, `prod-blade`), `/about`, `/projects`, `/contact`, `/guides` and `/faq`.
- **Three core journeys** at 1440 and 390, each through summary, quote form and confirmation:
  - A, store sign with storefront photo: `jA-*`.
  - B, שמשונית for a construction fence with `banner-design.pdf`: `jB-*`.
  - C, the parking sentence: `jC-*`.
- **Project pages:** `/project/<id>` for each journey (`project-*`).
- **Targeted probes** (`probe-*`, `consent-*`, `nav-*`): hero logo, recommendation persistence and upsell, the comparison chip, mobile one-tap chips, consent, contact fast-fill, and a DOM bidi audit of "A × B" order.

---

## 1. Score: **85 / 100** (round 1: 72)

Same rubric and weights as round 1 (UX).

| Area | Weight | R1 | R2 | Notes |
|---|---|---|---|---|
| Core chat to quote flow completes (desktop) | 20 | 18 | 18 | All 3 journeys reach summary, quote and an honest confirmation. AI-first stage. One recommendation per turn. Lost points: the Studio's own suggestion chip "מה ההבדל בין ארגז אור לאותיות?" is recorded as a choice (M2). |
| Mobile studio | 15 | 7 | 13 | One tap sends a chip and the tab bar stays. Inline "הדמיה ראשונית" card and amber dot on "הדמיה". Compact consent strip. Residual: "לא נענה" stubs (m3). |
| Visualization truthfulness and personalization | 15 | 9 | 12 | Variants use the customer's text. The storefront photo appears on the project page. The PDF shows as "העיצוב שלכם". The logo-only flow still shows "שם העסק" with a thumbnail-size logo (M3). |
| Spec integrity (what sales receives) | 15 | 9 | 12 | The recommendation can no longer be dropped. No upsell contradiction. City captured. Dimension order flips between surfaces (M5). Banner "סיימנו לאפיין" next to "מה עוד חסר" (m2). |
| Trust and truthfulness | 15 | 13 | 13 | Studio and contact demo confirmations are exemplary. No prices anywhere. Clients and 30+ are supported. But `/project/<id>` tells a demo user "בטיפול הצוות" (M1). |
| Non-chat path | 10 | 8 | 9 | Varied catalog art. Mobile CTA in the first screen. Related items at the end of product pages. |
| Forms and lead capture | 10 | 8 | 8 | Fast autofill now waits silently ("שולח…") and email is optional. On desktop the quote chip opens the form with a red error and focus stuck in the composer (M4). |
| **Total** | **100** | **72** | **85** | |

Creative sub-score (round 1: 74 → round 2: **86**):
- Fixed: both creative criticals (catalog art, Studio first impression), header tone, exploded letter, client repetition, inner-page objects and the contact page.
- What holds it below 90:
  - number order in dimension strings (M5);
  - the logo-only sign face (M3);
  - catalog names with English or internal parentheticals used as display titles (m5).

---

## 2. Round-1 verification

### 2a. Creative (round-1-creative.md)

| # | Item (R1 severity) | Status | Evidence |
|---|---|---|---|
| 1 | One "מאגרית" illustration everywhere in the catalog (critical) | **FIXED** | `signage-1440-full.png`, `cat-lightboxes-1440-full.png`, `cat-letters-390-full.png` and `prod-blade-1440-full.png` show distinct silhouettes and words per product (blade, lightbox, letters, parking). |
| 2 | Desktop Studio opens as an empty dashboard (critical) | **FIXED** | `jC-1440-00-pre.png`, `consent-1440-studio-pre.png`: one cinematic composer ("איזה שלט תרצו ליצור היום?") with intent chips. The workspace appears only after the first reply. |
| 3 | First reply overloaded and self-contradicting | **FIXED** | `jC-1440-01-first-reply.png`, `jA-1440-01-first-reply.png`: echo line, one recommendation, preview card. The visual is labelled "הדמיה רעיונית". |
| 4 | Mobile WOW hidden, chrome too heavy | **FIXED** | `jC-390-01-first-reply.png`, `consent-390-studio-first-reply.png`: inline preview card and amber dot on "הדמיה". Chips are no longer stacked above the composer. |
| 5 | Units on the wrong side of numbers | **PARTIAL** | Units are fixed everywhere checked: `home-1440-newway-played.png`, the SVG dim labels in `probe-1440-hero-logo-later.png`, `project-store-1440-fold.png` (DOM audit: 0 reversed). Several un-isolated "W×H" strings still flip the number order. See M5. |
| 6 | Header stays "night" over daylight | **FIXED** | `home-1440-s00`…`s15`: `data-theme` switches night/day per section. The mobile sheet over a day section is clean (`nav-390-open-over-day.png`). |
| 7 | Exploded channel letter rests collapsed | **FIXED** | `home-1440-s10.png`: layers separated, callouts legible. |
| 8 | Uneven card bottoms, English text axis | **FIXED** | `cat-lightboxes-1440-full.png`: aligned card bottoms, Hebrew-only meta row. |
| 9 | Same clients three times | **FIXED** | `home-1440-s01`…`s04`: hero client line removed; one roster. |
| 10 | Inner daylight pages text-only | **FIXED** | `about-1440-fold.png` (plaque), `projects-1440-fold.png`, `guides-1440-fold.png` and `faq-1440-fold.png` each carry an object. |
| 11 | Internal constraints leak into copy | **FIXED** | `projects-1440-full.png`, `home-1440-s11.png` ("מתוך הצעת מחיר לדוגמה…" is honest framing, not a leak). |
| 12 | Contact page off-system | **FIXED** | `contact-1440-full.png`, `contact-390-full.png`. |
| 13–15 | Widows, colour drift, polish batch (minor) | **FIXED (spot-checked)** | `text-wrap: balance/pretty` in `globals.css:157–160`. Daybreak track 160svh. "פריטים נוספים בקטגוריה" on product pages. |

### 2b. UX (round-1-ux.md)

| # | Item (R1 severity) | Status | Evidence |
|---|---|---|---|
| 1 | Mobile chips swallow the first tap and hide the tab bar (critical) | **FIXED** | `jA-390-chip-probe-after-one-tap.png`: one `tap()` sent the message (assistant 2→3) and the tab bar stayed visible. The same holds across every mobile journey (`jA/jB/jC-390-*`). |
| 2 | Recommendation silently dropped | **FIXED** | The recommendation is now the only actionable block in its turn, so it cannot be bypassed (`probe-1440-rec-still-live.png`, `jC-1440-04-recommendation-still-live.png`). |
| 3 | Variants show "מאגרית" and duplicate | **FIXED** | `jA-1440-variants-block.png`: customer text "קפה לוטוס", three genuinely different variants. |
| 4 | Hero logo ignored and re-requested | **PARTIAL** | Now acknowledged ("קיבלתי את הלוגו") and never re-requested (`probe-1440-hero-logo-studio.png`). But the sign text is never asked and the visual keeps "שם העסק" through to the summary (`probe-1440-hero-logo-later.png`). See M3. |
| 5 | Customer assets missing from the visual | **FIXED** | `jB-1440-06-after-designUpload.png` ("העיצוב שלכם · banner-design.pdf"), `project-store-1440-full.png` (customer facade). |
| 6 | Spec contradicts itself; "סיימנו" next to "טרם נקבע" | **PARTIAL** | Parking and store specs are clean (`jC-1440-05b-summary-full.png`). Residuals: the banner chat says "סיימנו לאפיין" while the workspace lists "מה עוד חסר: התקנה" (`jB-1440-22-workspace-spec.png`), and dimension order differs between surfaces (M5). |
| 7 | Upsell contradicts the accepted advice | **FIXED** | Recommendation probe: after "עוברים לארגז פלקס" no upsell text appears in any assistant message. `jA-1440v1-20-summary.png`. |
| 8 | Quote CTA does not reach the form | **PARTIAL** | Mobile: scrolls and focuses "שם מלא" (`jC-390-06-after-quote-chip.png`). Desktop: scrolls, but shows "נא להזין שם (לפחות 2 תווים)" before any typing, and focus ends in the composer (`jC-1440-06-after-quote-chip.png`). See M4. |
| 9 | Install city never captured | **FIXED** | City question in the install step (`jA-1440-10-after-electricity.png`) and "עיר / יישוב ההתקנה (רשות)" in the form (`jC-1440-06-after-quote-chip.png`). |
| 10 | Demo-mode Studio confirmation over-promises | **FIXED in Studio** | `jC-1440-08-confirmation.png`, `jA-390-25-confirmation.png`, `jB-1440-24-confirmation.png`: "נשמר במצב הדגמה — לא נשלח מייל בפועל", with phone and WhatsApp. The project page regressed (M1). |
| 11 | Mobile catalog: no reachable CTA | **FIXED** | `prod-parking-390-fold.png`, `cat-lightboxes-390-fold.png`. |
| 12 | First-turn overload, shifting progress count (minor) | **FIXED** | Labelled stepper without counts (`jC-1440-01-first-reply.png`). |
| 13 | Consent banner covers the first AI reply (minor) | **FIXED** | Studio uses a compact inline strip above the composer (`consent-1440-studio-pre.png`, `consent-390-studio-first-reply.png`). Home uses a bottom card with equal-weight accept/decline (`consent-1440-home-banner.png`, `consent-390-home-banner.png`). |
| 14 | Anti-bot wording, email required (minor) | **FIXED** | Fast fill shows "שולח…" and then the honest demo confirmation after ~2.1 s, with no error (`probe-1440-contact-fastfill-waiting.png`, `probe-1440-contact-fastfill-result.png`). Email is "(רשות)". |
| 15 | Copy and detail glitches (minor) | **MOSTLY FIXED** | "לפי לפי" gone. Dims placeholders read "למשל …". Remaining: the "לא נענה" stubs (m3). |

---

## 3. New and remaining issues

**Totals: critical 0 · major 5 · minor 5.**

### M1. [major] In demo mode the project page says "בקשת הצעת מחיר התקבלה — בטיפול הצוות"
- **Where:** `/project/<id>` after a quote request, desktop and mobile. The price column header reads "בקשת הצעת מחיר התקבלה — בטיפול הצוות", and the stage ladder marks the quote step as current.
- **Evidence:** `project-store-1440-fold.png` and `project-store-1440-full.png` (desktop), `project-banner-390-demo-claim.png` (mobile).
- **Why it matters:**
  - The Studio and the contact form both tell the user no one was notified. The page the user is sent to ("לסיכום המלא", or a shared link) says the opposite.
  - It breaks the "delivery is MOCK and must be stated honestly" rule on the page most likely to be bookmarked or forwarded.
- **Fix:**
  - `src/app/project/[id]/page.tsx:47` and `:189`: derive `demo` the same way the Studio does. `Workspace.tsx:101–121` already has a `demo` prop: "never say 'received'".
  - In demo mode, render "הבקשה נשמרה במצב הדגמה — הצוות לא קיבל הודעה", with the phone and WhatsApp links that `QuoteSlot.tsx` `DeliveryNotice` uses.

### M2. [major] The Studio's own suggestion "מה ההבדל בין ארגז אור לאותיות?" is recorded as an answer
- **Where:** Store journey, style step, desktop and mobile. Tapping the suggested chip produces "רשמתי: ארגז אור", and the question is never answered.
- **Evidence:** `probe-1440-comparison-chip-recorded-as-choice.png` (user bubble "מה ההבדל…" followed by "רשמתי: ארגז אור. מה ייכתב על השלט?"), `jA-390-chip-probe-after-one-tap.png`.
- **Why it matters:**
  - A user who asks for help choosing is silently committed to one option.
  - The UI invited the question itself, so the AI looks like it isn't listening at exactly the moment of advice.
- **Fix:**
  - In `src/lib/agent/nlu.ts`, the style extraction should not fire on question or comparison intent (`/מה ההבדל|מה עדיף|איזה עדיף|\?$/`).
  - Route that intent in `src/lib/agent/engine.ts` to the existing comparison block. A `comparison` block type is already rendered.
  - Keep the style choices block live afterwards.
  - The suggestion is defined in `src/lib/agent/slots.ts:202`.

### M3. [major] A logo attached on the home page fills the "text" slot: the sign face stays "שם העסק" to the end
- **Where:** Home hero, attach `logo.png` with "זה הלוגו שלי, אני צריך שלט מואר לחזית של מספרה". The flow runs style → material → dimensions → lighting → install → "סיימנו לאפיין" without asking what the sign should say.
- **Evidence:** `probe-1440-hero-logo-studio.png`, `probe-1440-hero-logo-later.png`. The final visual reads "שם העסק" in large letters with the logo as a ~30 px badge, and the summary has no text row.
- **Why it matters:**
  - The customer did the most engaged thing possible: they brought their brand. The visual shows a placeholder.
  - Sales receives a spec without the sign's wording.
  - This is the remaining half of round-1 UX #4.
- **Fix:**
  - In `src/lib/agent/slots.ts:61`, a logo should not mark `text` as filled. Keep asking "מה ייכתב על השלט?" with a one-tap "רק הלוגו" option. `slots.ts:219–226` already drops the logo upload when a logo exists.
  - In `src/lib/visualizer/scene.ts` (layout, ~lines 380–424, and the placeholder at :290–291), when there is a logo and no text, scale the logo to the sign face instead of drawing the "שם העסק" placeholder.

### M4. [major, desktop] The "לשלוח בקשה להצעת מחיר" chip opens the form with an error and steals focus
- **Where:** Studio summary at 1440, quick-reply chip "לשלוח בקשה להצעת מחיר".
- **Evidence:** `jC-1440-06-after-quote-chip.png`. "נא להזין שם (לפחות 2 תווים)" is shown in red before the user typed anything, and the amber focus ring is on the chat composer. Mobile behaves correctly (`jC-390-06-after-quote-chip.png`).
- **Why it matters:**
  - This is the single most important click on the site.
  - The first thing the user sees is a scolding.
  - If they start typing their name, it goes into the chat box, not the form.
- **Fix:**
  - In `src/components/studio/StudioComposer.tsx` (~line 170), the chip's `onClick` re-focuses the textarea in `requestAnimationFrame` on desktop. Skip it when the chip triggered a client action: return a flag from `onSend`, or special-case `QUOTE_CHIP`.
  - In `src/components/studio/Studio.tsx:276–288`, `focusQuoteForm()` focuses "name" in its own rAF, so the two race. The textarea wins and the name field blurs, which triggers validation.
  - In `src/components/forms/LeadForm.tsx:63–85`, don't mark a field `touched` on a blur when the value was never edited.

### M5. [major] Width and height swap places depending on the surface
- **Where:** Un-isolated "W×H" strings render in RTL order, so the customer's 400×80 shows as "80×400". This happens in:
  - the AI echo in the first reply ("רשמתי: 400×80 ס״מ"), `nlu.ts:508–510`;
  - the quote-form facts box "המפרט שבניתם יצורף לבקשה", `LeadForm.tsx:442`, and similarly `:124`;
  - the scene note "מידות משוערות (280 × 60 ס״מ)", `src/lib/visualizer/scene.ts:670`;
  - collapsed dims answers, `src/components/studio/blocks/BlockRenderer.tsx:50`.

  The summary, spec, workspace strip and project page render "400 × 80" (isolated) correctly. A DOM range audit confirms it: 0 reversed on `/project/<id>`, and reversed in the strings above.
- **Evidence:** `probe-1440-dims-order-first-reply.png`, `probe-1440-dims-order-quote-facts.png`, `jA-1440-01-first-reply.png` (scene note), `jB-390-03-after-dims.png` (collapsed answer next to the AI echo).
- **Why it matters:**
  - Dimensions are the brand's signature motif and the core spec fact.
  - On desktop the quote form shows one order while the workspace beside it shows the other. That is the moment a customer double-checks before sending.
  - This is the remaining half of round-1 creative #5.
- **Fix:** Route every dimension string through `dimText()` / `isoLtr()` in `src/components/studio/labels.ts:78–84`, which is the correct reference. Apply this in `nlu.ts`, `LeadForm.tsx`, `scene.ts` and `BlockRenderer.tsx`. A plain-text ⁦…⁩ isolate works in the engine's string output too.

### m1. [minor] The demo-mode message is said 3–4 times in one screen
- **Where:** Studio after quote submit.
- **Evidence:** `jC-1440-08-confirmation.png`. The same wording appears in four places:
  - the warning card;
  - the AI text ("הבקשה נשמרה במצב הדגמה — לא נשלח מייל בפועל…");
  - an inline notice repeating it again;
  - the workspace price card "הבקשה נשמרה במצב הדגמה".
- **Why it matters:** It is honest but reads as an alarm and buries the next step (phone or WhatsApp).
- **Fix:** Keep the warning card with its actions. Make the AI reply a short next-step line (`src/lib/agent/engine.ts:1495`). Drop the extra inline notice block for this turn (`InfoBlocks.tsx` `NoticeBlock` emission).

### m2. [minor] "סיימנו לאפיין" while the workspace lists what is still missing (banner)
- **Where:** Journey B, desktop.
- **Evidence:** `jB-1440-20-summary.png`, `jB-1440-22-workspace-spec.png`, `project-banner-390-demo-claim.png` ("מה עוד חסר: התקנה" on the saved project). The chat says "סיימנו לאפיין", the workspace says "מה עוד חסר: התקנה", and install was never asked.
- **Fix:**
  - In `src/lib/agent/engine.ts:649–654`, compute `missing` from the same list the workspace uses.
  - For banners, ask the install/delivery choice: `slots.ts:108` includes `install`, but it is not asked in this path.

### m3. [minor] "לא נענה" stubs for questions that were re-asked or answered elsewhere
- **Evidence:**
  - `jB-390-03-after-dims.png`: dims and quantity are asked together; after answering dims, "כמות — לא נענה" sits directly above a fresh quantity block.
  - `jC-1440-08-confirmation.png`: "עיר / יישוב ההתקנה — לא נענה" appears after the quote was sent.
- **Fix:** In `src/components/studio/blocks/BlockRenderer.tsx`, hide the collapsed stub when the same block id is re-issued later, and render skipped optional slots as "דילגתם" rather than "לא נענה". Alternatively, don't co-issue blocks that will be re-asked (`engine.ts`).

### m4. [minor] The banner visual editor offers text and colour edits over the customer's print file
- **Evidence:** `jB-390-21-tab-visual.png`. The placard correctly says "העיצוב שלכם · banner-design.pdf", but the editor still offers text and colour controls that do nothing to a PDF.
- **Fix:** In `src/components/visualizer/SignVisualizer.tsx` (edit panel), hide text and colour controls when `artwork` (design file) is present. Offer "החלפת קובץ" instead.

### m5. [minor] Catalog names are used verbatim as display titles
- **Evidence:**
  - `project-banner-1440-fold.png`: "רשת שמשונית מחוררת נגד רוח (מאש / Mesh Banner)" breaks across lines with mixed scripts.
  - `cat-letters-1440-full.png`: "(Front-Lit)".
  - `jA-1440-01-first-reply.png`: the workspace title "שלט ראשי לחנות רחוב (התאמה מלאה לחזית ולתקציב)" before any choice is made. It reads like an internal SKU description.
- **Fix:** Add a short Hebrew `displayName` in `src/data/catalog.json` (lines 553, 1553, 2133 and siblings), or strip parentheticals with a `shortName()`. `engine.ts` already has one. Use it in the H1/title positions in `src/app/(site)/signage/p/[slug]/page.tsx`, `src/app/project/[id]/page.tsx` and `Workspace.tsx`.

Checked and **not** issues:
- The address without a city (`src/lib/site.ts:22`) is deliberate.
- The IdeaToSpec dark box before it plays is a scroll-driven state.
- The hero caret is intentional.
- 768 and 1920 home layouts are clean.
- Pricing never appears; only the method ("לפי מ״ר + התקנה") is shown.
- Named clients (דואר ישראל, בזק, פלאפון, שקם אלקטריק) match `docs/strategy/01_BUSINESS_PRODUCT_STRATEGY.md:14`.

---

## 4. What is now excellent (protect it)

1. **The Studio's first moment.** One composer and six intents on black (`jC-1440-00-pre.png`). Then one sentence becomes an echo, one expert recommendation and a scene with dimension lines and a human for scale (`jC-1440-01-first-reply.png`). This is the product's best idea, now staged properly.
2. **The catalog has a face per product.** Different silhouettes and words across hub, category and product pages, at both sizes. The 10,000 px wall of "מאגרית" is gone.
3. **Mobile Studio.** One tap per chip, a persistent tab bar, the inline "הדמיה ראשונית" card and the amber dot on "הדמיה". On a phone it now feels native, not like a squeezed desktop.
4. **Honest demo mode in the Studio and on /contact.** "נשמר במצב הדגמה — לא נשלח מייל בפועל", the phone and WhatsApp fallbacks, and the silent anti-bot wait with "שולח…". This is a model for the industry.
5. **The customer's assets come back to them.** Their facade on the project page, "העיצוב שלכם · banner-design.pdf" for print files, and their own text in the variants.
6. **The home narrative.** Night-to-day header tone, the exploded channel letter at rest, a single client roster, and the IdeaToSpec demo that types the parking sentence and fills a spec card. Coherent and specific to signage, with no template feel.
7. **Inner pages and contact are on-system.** The about plaque, the projects grid and the guides letterform each give the daylight pages an object. The contact page matches the system.
8. **Consent done right.** Equal-weight "אישור הכול"/"דחייה" on home, and a compact inline strip in the Studio that no longer hides the AI's first reply.

---

### Notes
- **Test data created:**
  - Projects:
    - parking: `ULneZwwDVi1JNKrQ7ncM9`
    - store: `39Fi-7tyPkIBVYRq_meKD`, `YU7A-RLPAODIOVzm73Dal`, `feof7_H_77GLONEES2IgG`
    - banner: `8Z4n__yY_hyV743bt6i4U`, `DnujgLE6AK6PatAIv1v48`
    - plus probe sessions
  - Leads named "סוקר R2 …" in `.data-e2e`.
- **Scripts:** temporary scripts in `scripts/review-tmp-r2v/` were deleted after the run. Nothing under `src/`, `tests/` or config was edited.
