# Round-2 closure verification (independent QA)

**Date:** 2026-12-04 · **Target:** production build at `localhost:3100`. `BUILD_ID lBhh8j21zdmkZsdlJgBsL` was built at 23:44 UTC from `bf0a42e`. Server pid 10087 started at 23:46:50 UTC and was not restarted. Commit `65aee24` (an NLU change made later) is **not** in this build.
**Environment:** `DATA_DIR=.data-e2e`, `RATE_LIMIT_SCALE=50`, email MOCK.
**Method:**
- Playwright Chromium at 1440×900, and at 390×844 with `isMobile`, `hasTouch` and `tap()`. Zoomed-desktop equivalents at 960×600 and 720×450, without touch.
- Axe via `@axe-core/playwright` with tags `wcag2a`, `wcag2aa`, `wcag21aa` and `wcag22aa`.
- Dimension order was checked with DOM `Range` bounding boxes. A negative control confirmed the method: an un-isolated `400 × 80` in RTL was correctly reported as visual `80 × 400`. In the `M5-*-marked-*` screenshots, a red box marks the width and a cyan box marks the height.

**Screenshots:** `docs/screenshots/review-round-2/closure/`.

## Verdicts

### UX (round-2-visual-ux.md)

| ID | Verdict | Evidence |
|---|---|---|
| M1 project page in demo mode | **PASS** | Checked on five quoted projects at 1440 and 390 (store, banner and parking).<br>- "בטיפול הצוות" is absent.<br>- The price card reads "הבקשה נשמרה במצב הדגמה — הצוות לא קיבל הודעה", with `tel:` and `wa.me` links.<br>- The first step reads "טרם הועבר לצוות".<br>`M1-1440-project-fold.png`, `M1-1440-project-full.png`, `M1-390-banner-project-demo-card.png` |
| M2 comparison question | **PASS** | Each of these produced "ההבדל בקצרה…" and a `comparison:style-compare` table, and the style choices stayed live. Nothing was recorded as a choice ("רשמתי: ארגז אור" absent), at 1440 and 390:<br>- the chip "מה ההבדל בין ארגז אור לאותיות?";<br>- the typed first message "אני רוצה שלט לחנות, מה ההבדל…?";<br>- a typed mid-flow "מה עדיף, ארגז אור או אותיות?".<br>See new issue N-A for the 390 table.<br>`M2-1440-chip-answer.png`, `M2-390-chip-answer.png` |
| M3 logo without text | **PASS** | I generated my own 240 px PNG and attached it in two places: in the home hero with "זה הלוגו שלי, אני צריך שלט מואר לחזית של מספרה", and in a Studio store journey at 390.<br>- The text question is still asked, with a "רק הלוגו" chip.<br>- After choosing it, the sign shows the logo, with 0 "שם העסק" text nodes in the SVG.<br>- The summary reads "טקסט: רק הלוגו, ללא טקסט".<br>Residual: N-E.<br>`M3-1440-hero-text-asked.png`, `M3-1440-hero-final.png`, `M3-390-visual-logo-only.png` |
| M4 quote chip focus | **PASS** | Checked at 1440 on store and parking. After clicking "לשלוח בקשה להצעת מחיר":<br>- `activeElement` is `INPUT name`, with `:focus-visible`;<br>- there are 0 `aria-invalid` fields and no "נא להזין" text;<br>- typing "דנה" went into the name field, and the composer stayed empty.<br>The same holds at 390.<br>`M4-1440-after-quote-chip.png` |
| M5 width-first W×H | **PASS** | Every "W × H" numeric string renders with the width visually LEFT, at 1440 and 390. Checked surfaces:<br>- the chat echo "רשמתי: 400 × 80";<br>- the collapsed dimensions answer and the user bubble;<br>- the summary;<br>- the quote-form facts;<br>- the workspace spec sheet;<br>- the visual caption and scene note ("מידות משוערות (280 × 60)");<br>- the project hero and spec row.<br>Note: the boxes at the top right of the first image mark the visually hidden live region. The dimension chips are a separate note (not counted).<br>`M5-1440-marked-echo-collapsed-caption.png`, `M5-1440-marked-summary-specsheet.png`, `M5-1440-marked-quote-facts.png`, `M5-390-marked-project-spec.png` |
| m1 single demo notice | **PASS** | After submit, "מצב הדגמה" appears only in the warning card, in the user's own bubble ("(מצב הדגמה)"), and at 1440 in the workspace price status. The AI reply is one next-step line: "המפרט שמור כאן — … 050-5365460 או וואטסאפ." No extra notice block appears.<br>`m1-1440-after-submit.png`, `J-390-store-confirmation.png` |
| Journeys at 390 touch | **Completed ×3** | Store, שמשונית and parking each reached summary, quote, the demo confirmation and the project page. There were 0 console errors, and axe found 0 issues at the summary and on each project page. Problems found are listed under new issues N-A to N-F.<br>`J-390-*-summary/confirmation/project-*.png` |

### Accessibility (round-2-a11y-security.md)

| ID | Verdict | Evidence |
|---|---|---|
| N4 send below 1024 px | **PARTIAL → FIXED** (Lead follow-up below: focus stays in `textarea#studio-input` at 1440 and 720) | **Fixed:** at 960×600 and 720×450 with no touch, Enter now sends and focus stays in `#studio-input`. At 390, a tap on send keeps focus in the textarea.<br>**Still open:** Tab to "שליחה" and press Enter, and focus goes to **BODY** at 1440, 960, 720 and 390. The button disables itself once the text is cleared, and nothing re-targets focus. A mouse click keeps the textarea. |
| N6 preview card (390) | **PASS** | Tap or Enter on "הדמיה ראשונית" switches to the visual tab and focuses `SECTION#studio-visual` ("הדמיה"), in view and focus-visible.<br>`N6-390-parking-after-preview-card.png` |
| N7 variant focus off-screen | **PASS** | Enter on "חלופה 1" moves focus to the new assistant message. It sits at y=72 inside the scroller (56–750 at 1440, 56–665 at 390), with a visible ring. In the three 390 journeys, focus was in the viewport after every answered block.<br>`N7-390-after-variant.png` |
| N5 disabled payment step | **PASS** | Axe finds 0 violations on `/project/<id>` at 1440 and 390. "04" and "תשלום (לא פעיל)" are `rgb(95,98,105)` on `#f4f2ee`, 5.46:1. The note is 10.1:1. Opacity is 1.<br>`N5-390-payment-step.png` |
| A6 cookie banner | **PARTIAL → FIXED** (Lead follow-up below: focus lands on the composer `form` at 390 touch) | **What passes:**<br>- The first visit shows it on `/` and `/studio` at both widths.<br>- "דחייה" hides it and stores `analytics:false, marketing:false`, and it stays hidden after a reload.<br>- Tab reaches "אישור הכול", "דחייה" and "הגדרות": Tab 4–6 in `/studio` at 1440 and 10–12 at 390. On `/` the banner comes last, at Tab 65–67.<br>- "הגדרות" → Escape or "סגירה" returns focus to "הגדרות". The footer "הגדרות עוגיות" → Escape, "סגירה" or "שמירת הבחירה" returns focus to the footer button.<br>- Footer links are no longer covered: 0 % for every footer focusable once the scroll settles, with `body` `padding-bottom` at 181 px.<br>- After a decision on `/`, focus goes to `#main`. In `/studio` at 1440, 960 and 720 it goes to the composer.<br>**Still open:** at 390 touch in `/studio`, "אישור הכול" or "דחייה" (keyboard or tap) leaves focus on **BODY**. The next Tab reaches the composer.<br>`A6-1440-home-first-visit.png`, `A6-390-studio-first-visit.png`, `A6-1440-footer-link-above-banner.png` |
| A8 arrow editor | **PASS** | Parking spec sheet → "שינוי טקסט": a `role="group" aria-label="חץ"` with 7 `aria-pressed` buttons, each 40×40 and **100 % visible** at 1440 and 390. There are 0 radios on the page. Tab walks all 7 with a visible ring, and Space or Enter toggles `aria-pressed`.<br>`A8-1440-arrow-editor.png`, `A8-390-arrow-editor-keyboard.png` |

**Axe (serious and critical nodes):**

| Page and state | 1440 | 390 |
|---|---|---|
| `/studio` before the first message | 0 | 0 |
| `/studio` comparison and style | 0 | **1** (`scrollable-region-focusable`, see N-A) |
| `/studio` variants and dimensions | 0 | **1** (the same comparison table is still in the thread) |
| `/studio` visual and summary tabs | n/a | 0 |
| `/studio` summary state (3 journeys) | 0 | 0 |
| `/project/<id>` | 0 | 0 |

### Security

| ID | Verdict | Evidence |
|---|---|---|
| N1 admin login body cap | **PASS** | A POST of 5,000,009 bytes urlencoded to `/admin/api/login` returned **413 in 6 ms**. The same body sent chunked also returned 413 in 6 ms. Server RSS went from 376,380 to 376,424 kB. No failed logins were attempted. |

**Round-2 material findings fixed: 11/13.** M1, M2, M3, M4, M5, m1, N1, N5, N6, N7 and A8 pass. N4 and A6 are partial.

## New issues

| # | Sev. | Issue | Repro and evidence |
|---|---|---|---|
| N-A | major | **The comparison table at 390 is clipped and not keyboard-scrollable.** This regression came from the M2 fix. The table (`min-w-[420px]`) sits in an `overflow-x-auto` wrapper 366 px wide. Its third column is cut mid-word ("אותיות בנויות ו…") with no scroll cue. The wrapper has no `tabIndex` or name, so axe reports `scrollable-region-focusable` (serious). | 390 touch → `/studio` → "אני רוצה שלט לחנות, מה ההבדל בין ארגז אור לאותיות?". `M2-390-freeform-comparison.png` |
| N-B | major | **Skipping the logo also skips the sign text.** Text and logo are asked together. Tapping "אין לי כרגע" in the logo block marks the text question "דילגתם לענות" and jumps to dimensions. The visual, the summary and the saved project then show the **"שם העסק" placeholder**. The AI does say "כמעט סיימנו — חסר עוד: כיתוב / לוגו", but the user only declined the logo. This is the same outcome M3 was rated major for, reached in one natural tap. | `/studio` → "אני צריך שלט לחנות" → photo "אין לי כרגע" → "ארגז אור" → logo "אין לי כרגע". `NEW-1440-skip-logo-drops-text.png`, `NEW-1440-skip-logo-summary.png`, `J-390-store-project-fold.png` |
| N-C | minor | **Answering the still-open recommendation after the summary duplicates the summary and the quote form.** The recommendation is issued alongside the next question, and the summary invites the user to answer it ("נשארה פתוחה ההמלצה…"). Answering it appends a second summary and a second quote form. The first pair stays live (`data-answered="false"`) and can still be submitted. | Store journey with the "ארגז פלקס" recommendation left open → at the summary, click "נשארים עם פרספקס". `NEW-1440-duplicate-summary-and-quote-forms.png` |
| N-D | minor (a11y) | **Focus drops to BODY after a successful quote submit.** This happens on keyboard Enter on submit at 1440 and on tap at 390. The form is replaced by the confirmation, and the next Tab lands on the "להוסיף קובץ" chip. The confirmation is `role="status"`, so it is still announced. | Any journey → quote form → submit. |
| N-E | minor | **Logo-only channel letters: the visual caption shows "גובה אות ~0 ס״מ".** | Store → "אותיות בנויות מוארות" → upload a logo → "רק הלוגו" → 400×80. `M3-1440-letters-logo-only-400x80.png` |
| N-F | minor (m2 residual) | **"סיימנו לאפיין" while the spec lists "מה עוד חסר".** For the store, "מקור עיצוב" is listed even after the text was given or a logo was attached. For the banner, "חומר" is listed when the mesh recommendation is left open. | `M1-1440-project-full.png`, `M1-390-banner-project-demo-card.png` |

**Notes (not counted):**
- The dimension quick-chips ("3 מ׳ × 80 ס״מ") carry a unit on each number. They read correctly right to left and match the RTL inputs (רוחב on the right), so the width sits visually right of the height, unlike the isolated "400 × 80". After tapping one, the echo shows "300 × 80" with the width on the left (`M5-1440-dims-chips.png`).
- The project link in the WhatsApp text uses `http://localhost:3000`, which is the `SITE_URL` default because `NEXT_PUBLIC_SITE_URL` is unset on this server. This is a configuration issue.

**Test data:**
- Leads "בודק סגירה R2 store/banner/parking", "בודק סגירה R2" (`closure-r2@example.invalid`) and "בודק מקלדת R2".
- Projects `8w80p2utz9bOy6HDQv-Fq`, `KWkoNvl-ghcuMFcIiv97-`, `lC1HPF6ttYv132YYdjvCZ`, `VilMlFioGaEgX3_sYNG51` and `rJavyJG_zEf3YHUcWMILh`, plus unsubmitted drafts.
- Two N1 requests got 413; neither counted as a login attempt.
- Scripts in `scripts/tmp-closure/` were deleted.
- Nothing under `src/`, `tests/`, `scripts/` or config was edited.
- An exploratory screenshot (`explore-parking-1.png`) that another process had committed in `d11d746` was deleted from the working tree. It is not evidence.

---

## Lead follow-up — fixes and re-verification (build after `65aee24`)

Every open item above was fixed and re-checked in a real browser on a fresh production build (`next start`, :3100),
plus assertions added to the E2E store journey so they stay covered.

| ID | Fix | Re-check |
|---|---|---|
| N4 (partial) | The form submit returns focus to the composer when the send button (which disables itself) had it | Tab → "שליחה" → Enter: focus on `textarea#studio-input` at 1440 and 720 |
| A6 (partial) | On touch, the consent decision focuses the composer box (the `main` in /studio is `display: contents`); no on-screen keyboard | 390 touch /studio, "דחייה" and "אישור הכול": focus on the composer `form` |
| N-A (major) | Comparison table: fixed layout with wrapping cells, no hidden horizontal scroll region | 390: table 358px in a 358px column, 0 overflowing cells; axe serious/critical 0 |
| N-B (major) | Skipping the logo upload defers only the upload (and clears "רק הלוגו"); the sign text is still asked, alone | After "אין לי כרגע" on the logo, the next turn is `text-content#text` only: "בלי לוגו כרגע — … מה ייכתב על השלט?" · 3 unit tests (fail before, pass after) |
| N-C (minor) | A summary or quote form that is re-issued later renders as a pointer to the current one (no second live form) | Code path covered by the store journey (recommendation open at the summary) |
| N-D (minor) | The delivery card takes focus after a submit made now (not on restore) | E2E store journey asserts focus is on the `status` card (desktop + mobile) |
| N-E (minor) | No letter-height caption when there is no text (logo-only letters) | Caption is hidden when the rounded letter height is below 1 cm |
| N-F (minor) | The spec card's "מה עוד חסר" lists a row only when the engine's `project.missing` lists it | E2E store journey asserts 0 "מה עוד חסר" when the chat says "סיימנו לאפיין" |

Re-run on the final build: ESLint 0 · tsc 0 · vitest 452/452 · E2E 57 passed / 0 failed / 0 flaky · axe 0 violations in
34 page×width checks · Lighthouse mobile 95–100, desktop 100 · links 0/352 broken · SEO 157/157.

**Round-2 material findings fixed: 13/13; closure issues fixed: 6/6.**

