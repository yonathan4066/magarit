# Round 1 — Creative Direction Review

Reviewer: independent Creative Director · Build: production at `localhost:3100` · Date: 2026-12-03
Inputs: `docs/screenshots/final/*` plus my own live captures in `docs/screenshots/review-round-1/creative/` (scroll states for the home page, a Studio session with "אני צריך שלט לחנות" at 1440 and 390, mobile nav, rollout mid-animation).

> Note on the static full-page screenshots: the ~1,000px black void under "30+" on `home-*-full.png`, the empty dark demo box in "דרך חדשה להזמין שילוט", and the grey wireframe grid in the rollout section are **not bugs**. They come from scroll-driven animations captured at scroll 0. Live they work (see `home-1440-daybreak-*.png`, `home-1440-sec-newway-title.png`, `home-1440-rollout-mid.png`). I did not count them as defects.

---

## 1. Overall score: **74 / 100**

The concept is real and you can see it. "Night & Daylight" isn't a mood board: the lit hero headline, the Daybreak scroll where "30+" cools from LED amber to printed ink as the page turns to paper, the exploded channel letter, the CSS-only 3000/4000/6500K comparator, and the storefront visualizer with dimension lines and a human for scale are all original and specific to this industry. None of it looks like a purple-gradient SaaS template, and the Hebrew typography and most of the RTL handling are well above the local market. What keeps it from Apple-level is the **catalog and the Studio's first impression**. Every illustration across 126 products, 12 categories, the projects page and the Studio option cards is the same box saying "מאגרית". A 15-card category page on mobile is ~10,000px of one picture. On desktop the AI Studio opens as an empty wireframe dashboard (dashed "כאן תופיע ההדמיה", "— ס״מ", a column of "טרם נקבע" rows) instead of a single cinematic composer moment. Underneath that: a systemic number/unit bidi bug on the very motif the brand is built on (dimensions); a home header that stays "night" over all the daylight sections; an exploded view that comes to rest collapsed with overlapping callouts; and inner day pages (projects, about, guides, FAQ, contact) that read as well-typeset documents with no object, plus internal disclaimers leaking into the copy. Fix the two criticals and the bidi, header and exploded-view items, and this is an 85+ site.

---

## 2. Issues (ordered by impact)

### 1. [critical] One illustration, "מאגרית", everywhere in the catalog
**Where:** category pages at all widths (`signage_illuminated-lightboxes-1440-full.png`: 15 identical lightbox cards plus the identical category hero; `…-390-full.png` is 10,876px tall, mostly the same image), signage hub (`signage-1440-full.png`: 10 of 12 thumbnails say "מאגרית"; 06 and 09 reuse the 04 and 05 thumbnails), projects "מתוך הקטלוג לרשתות" cards (`projects-1440-full.png`), and Studio sign-type option cards (`studio-1440-08-next-bottom.png`).
**What's wrong:** Products that are physically different (blade sign, pylon/totem, canopy, rooftop, ultra-slim snap frame, SEG frameless, contour lightbox, menu board, display case) all render as the same rectangular box with the company's own name. Mapping lives in `src/components/content/sign-style.ts`, so all of category 1 becomes `"lightbox"`. The text is hard-coded in `src/components/visualizer/SignArt.tsx` (`SHOTS[...].text: "מאגרית"`, lines ~40–98).
**Why it matters:** This is the main thing that makes the site read as a template or placeholder. The catalog is where a buyer checks "do they make *my* thing?", and identical art says they don't know the difference. The self-referential "מאגרית" also reads as a mock-up and clashes with the visualizer and Studio, which correctly use "שם העסק".
**Fix:**
- Add a `text` prop to `SignArt`/`ProductArt`. Pass a short, generic, category-appropriate word (no invented brands), e.g. lightbox→"קפה", channel letters→"מאפייה", interior glass→"קבלה", wayfinding→"כניסה", engraving→"חדר 204", banner→"מבצע פתיחה", vehicle→"משלוחים". In Studio option cards use "שם העסק", or the user's own text once known.
- Add **shape variants** to SignArt and drive them from the product (`nameEn` keywords are already reliable): `blade` (projecting, double-sided), `pylon`, `canopy`, `rooftop`, `slim-frame`, `seg-frameless`, `contour`, `menu-board`, `display-case`, `vehicle`. Even 6–8 silhouettes break the repetition.
- Vary the scene per card: wall material (`wall` already exists), day vs night, camera crop.
- On mobile product lists, switch to a compact row (96px thumb + text) so a category isn't a 10k-px scroll of art.
- Studio "לא בטוחים — תמליצו" card: replace the empty dark thumbnail with "?" (it looks like a broken image) with a typographic tile.

### 2. [critical] The desktop Studio opens as an empty dashboard, not an AI-first moment
**Where:** `/studio` at 1024, 1440 and 1920 (`studio-1440-fold.png`, `studio-1920-fold.png`).
**What's wrong:** Before the user types anything, 60% of the screen is a dashed empty frame "כאן תופיע ההדמיה" with a dimension line reading "— ס״מ" (`Workspace.tsx` ~line 71), a six-step progress stepper, a spec card of "טרם נקבע" rows, and a price card. The composer and headline sit in a 40% side column. At 1920 the result is mostly black with small floating boxes.
**Why it matters:** The brief is an original AI-first, Ora-like experience. The first frame says "CRM form" instead of "tell me your idea". "— ס״מ" also looks broken.
**Fix:** In `src/components/studio/Studio.tsx`, give the desktop grid (`grid-cols-[minmax(400px,40%)_1fr]`, ~line 384) a pre-conversation state: one centred night stage with the lit headline, composer (amber hairline), chips and the AI-transparency line, and no workspace. On the first spec or visual event, animate into the split with Motion `layout` (the creative direction already allows lazy framer for exactly this). Drop the placeholder frame entirely. If something must show, use a dim "ghost" storefront silhouette from `scenes.tsx` with no numbers.

### 3. [major] First Studio reply is overloaded and contradicts itself
**Where:** `/studio` 1440 after "אני צריך שלט לחנות" (`studio-1440-05-top.png`, `studio-1440-06-bottom.png`) and 390 (`studio-390-04-reply.png`).
**What's wrong:**
- The reply is four paragraphs and 8–9 lines, filling the whole mobile screen.
- It is followed by an upload dropzone, a disabled "שליחה", "אין לי כרגע", a full "לדבר עם מומחה מאגרית" card (phone, WhatsApp, mail), and a quick-reply chip "אין לי תמונה כרגע" that duplicates the button.
- The workspace adds a second "כדאי שנציג יעבור על זה איתכם" card. With the header's "דברו עם נציג", "talk to a human" appears **three times in one viewport**.
- The visual shows decided values ("אותיות תלת־ממד מוארות · 280 × 60 · אקריליק · 3000K") while the spec beside it says "סוג השלט / מידות / חומר / תאורה: טרם נקבע".
**Why it matters:** Generative UI should feel like one calm next step per turn. The duplicated escalation reads as nervous, and the spec/visual contradiction undermines the "precise spec" promise.
**Fix:**
- Cap the first assistant turn at two short sentences. The AI disclosure already lives in the "יועץ השילוט · AI" label and footer.
- One action block per turn: upload, plus a skip chip, not both a button and a chip.
- Show the expert card only when the spec is substantially filled, or on request. Never in parallel in `Workspace`.
- In `SpecSheet.tsx`, show values the visual assumes as ghost values tagged "משוער", or show the visual with generic proportions and no numbers. Collapse undecided rows into the "מה עוד חסר" chips the price card already has, instead of nine "טרם נקבע" rows.
- Files: `src/lib/agent/engine.ts` (copy and block policy), `src/components/studio/Conversation.tsx`, `blocks/*`, `Workspace.tsx`, `SpecSheet.tsx`.

### 4. [major] On mobile the visual WOW is hidden, and the chrome eats a quarter of the screen
**Where:** `/studio` at 390 (`studio-390-04-reply.png`, `studio-390-07-next.png`).
**What's wrong:** The visualization exists only behind the "הדמיה" tab. Nothing in the chat says one was just created: no badge, no thumbnail. The chip row, composer and tab bar stack to ~210px of 844.
**Why it matters:** The best moment of the product, "I see my sign on a storefront", is invisible on the device most SMB owners will use.
**Fix:** When the first visual is generated, insert an inline preview card in the stream (16:9 thumbnail, "הדמיה רעיונית" label, tap opens the tab). Put a dot badge on the "הדמיה" tab whenever it updates. Merge the tab bar into the header (segmented control) or hide it while the keyboard is open. File: `src/components/studio/Studio.tsx` (mobile branch, `nav aria-label="תצוגות הסטודיו"`).

### 5. [major] Units sit on the wrong side of numbers (RTL bug in the dimension motif)
**Where:**
- Home "דרך חדשה להזמין שילוט" demo, row "מידה" (`home-1440-sec-newway-title.png`). Visually "100 × 100 ס״מ" with the unit on the right, so it reads "ס״מ 100 × 100".
- Visualizer size stepper "300 × 70 ס״מ" (`visualizer-1440-full.png`, below the canvas).
- Studio empty state "— ס״מ".
- Spec line under every visual: "ס״מ" is a separate flex item, so it floats away from the number like a separate fact ("280 × 60 · ס״מ ·").
**What's wrong:** The `.num` class (`direction: ltr; unicode-bidi: isolate`) wraps the Hebrew unit too:
- `src/components/home/IdeaToSpec.tsx` lines 14, 113, 128
- `src/components/visualizer/SignVisualizer.tsx` line ~780 (and 592–595 for the detached unit)
- `src/components/studio/Workspace.tsx` line 71

The SVG labels and Studio chat labels (`labels.ts` → `isoLtr()`) are correct, so the site is inconsistent with itself.
**Why it matters:** The brand promise is manufacturing precision and the signature motif is the dimension line. Dimensions must read perfectly in Hebrew.
**Fix:** Isolate only the numerals: `<span className="num">100 × 100</span>&nbsp;ס״מ`. Better, add one `<Dim w h unit="ס״מ" />` component that reuses the `labels.ts` formatter, and use it everywhere. In the spec line, wrap number and unit in one item.

### 6. [major] The home header stays "night" over every daylight section
**Where:** home at all widths (`home-1440-sec-rollout-title.png`, `home-1440-sec-newway-title.png`, `home-1440-sec-process-title.png`, `home-1440-daybreak-100.png`).
**What's wrong:** `SiteHeader tone="night"` is static. After Daybreak turns the page to paper, a black bar keeps riding over paper sections. Every inner page uses the paper header. The mobile menu has the opposite mismatch: paper header over a black menu sheet (`nav-390-open.png`).
**Why it matters:** The idea is "the sign switches from lit to daylight". The chrome not following is the one place the concept visibly breaks, and it makes home and inner pages look like two systems.
**Fix:** Make the header a small client island in `src/components/site/SiteHeader.tsx`. Use an IntersectionObserver on `[data-theme="night"]` sections (hero, materials, final CTA, footer) with `rootMargin` equal to the header height, toggle `data-theme`, and animate background and colour for 300–400ms. Make the menu sheet in `MobileNav.tsx` follow the same tone.

### 7. [major] The exploded channel letter comes to rest collapsed, with overlapping callouts
**Where:** home "מה יש בתוך אות מוארת אחת." at all widths. Resting state in `home-1440-full.png` (≈y 8,960) and `home-390-full_06`; the good mid-state is in `home-1440-sec-materials-title.png`.
**What's wrong:** `@keyframes explode` runs from exploded to assembled and finishes at `cover 55%`, before the reader is halfway through the five-item list. At rest, callouts "1" and "3" sit on top of each other and there is ~250px of empty SVG below the letter. Reduced-motion users only ever see the collapsed state.
**Why it matters:** It is one of the best illustrations on the site, and it settles into its least informative, slightly broken state.
**Fix:** In `src/components/home/Materials.module.css`, reverse the motion so it goes assembled to exploded and stays exploded (`from {translate:0} to {translate: calc(var(--k)*34px) calc(var(--k)*-20px)}`). Make exploded the static/reduced-motion default. Keep callout anchors at least 24px apart in `MaterialsLight.tsx`, and crop the `viewBox` to the content.

### 8. [major] Category product grid: uneven card bottoms and a second text axis
**Where:** every category page ≥640px (`signage_illuminated-lightboxes-1440-full.png`, first three rows).
**What's wrong:** The `<li>` stretches but the `<article>` doesn't, so bordered cards end at different heights. In row 1 the bottoms sit at about 1482, 1505, 1507 and 1530px. The English sub-name uses `dir="ltr" text-start`, so it is left-aligned under a right-aligned Hebrew title and description.
**Why it matters:** A hairline-bordered grid with ragged bottoms is the kind of detail that separates "premium" from "template".
**Fix:** In `src/app/(site)/signage/[category]/page.tsx`, use `<li className="flex">`, and add `w-full` to the article in `src/components/content/ProductCard.tsx` (tags already use `mt-auto`). Align the English line to the Hebrew axis (`dir="ltr" className="text-end"` with `inline-block w-full`), or show it only on the product page.

### 9. [major] Home pacing: the same four clients three times in the first three screens
**Where:** home (`home-1440-full_00`→`_02`, `home-390-full_01`→`_02`).
**What's wrong:**
- Hero: "בין לקוחותינו: דואר ישראל, בזק, משטרת ישראל".
- Daybreak roster: eight names, with four tagged "החלפת מיתוג ארצית".
- Immediately after, NationalRollout: a four-column strip of the same four names, three of them with the identical line "החלפת שילוט ומיתוג בפריסה ארצית".
**Why it matters:** Repetition reads as padding and dilutes the strongest proof. "One section = one idea" (creative direction) is broken here.
**Fix:**
- Keep the roster in `Daybreak.tsx` as the single client statement, and remove the "החלפת מיתוג ארצית" tags there.
- In `NationalRollout.tsx`, drop the four-column name strip. The headline already names דואר ישראל; let the rollout animation and the five steps carry the section.
- Optionally drop the client line from the hero.

### 10. [major] Inner daylight pages are text-only templates with an empty half
**Where:** projects, about, guides and FAQ at ≥1024 (`projects-1440-full_00`, `about-1440-full_00/01`, `guides-1440-full_00`, `faq-1440-full_00`).
**What's wrong:**
- Every page uses the same `PageHeader`: headline on the right and nothing in the left 50%.
- The projects page has no illustration at all. Three of four clients carry the identical sentence "החלפת שילוט ומיתוג בפריסה ארצית."
- About has no visual anchor, even though the home page's brushed-aluminium "גדי הלפרין" plaque (`People.tsx`) is one of the nicest objects on the site.
- About repeats the home "30+" as a plain serif number.
**Why it matters:** These are the trust pages, and they feel like a well-typeset Word document. The creative direction's "giant typography + single object" (direction 2) only half-lands without the object.
**Fix:**
- Use the existing `aside` slot in `src/components/content/PageHeader.tsx` for one object per page:
  - about: the aluminium plaque;
  - projects: the rollout grid animation (move or duplicate it from `NationalRollout.tsx`);
  - guides: a small dimensioned letter drawing;
  - FAQ: none, but a shorter header.
- On projects, differentiate each client row with the sector line you already have ("רשת סניפים ומרכזי שירות", "תקשורת", "סלולר"…) and drop the repeated sentence.
- No new facts are needed.

### 11. [major] Internal constraints leak into user-facing copy
**Where:**
- `projects-1440-full_00`: "בעמוד אין תמונות עבודה ואין מספרים: הוא מציג רק מה שאפשר לומר בביטחון. תיעוד מצולם יופיע לאחר שיתקבל אישור שימוש מכל לקוח."
- `projects-1440-full_01`: "השמות מוצגים כטקסט ולא כסמלילים, עד לקבלת אישור שימוש בסימנים המסחריים."
- Home rollout: "המחשה, ללא קנה מידה וללא מספר סניפים אמיתי".
- Home materials: "המפרט והתנאים בסקשן זה…" ("סקשן" is dev jargon).
**What's wrong:** These are project-management notes, not brand voice. They announce what's missing.
**Why it matters:** They undercut the confident, factual voice the creative direction asks for. The "המחשה" labels and the global footer disclaimer already cover honesty.
**Fix:** Delete the first two and shorten the third to "המחשה". Rewrite the fourth as "מתוך הצעת מחיר לדוגמה; כל הצעה מפרטת תנאים משלה." Move any legal nuance to `/ai-transparency` or terms. Files: `src/app/(site)/projects/page.tsx`, `src/components/home/NationalRollout.tsx`, `src/components/home/MaterialsLight.tsx`.

### 12. [major] The contact page is off-system
**Where:** contact at 1440 and 390 (`contact-1440-full_00`, `contact-390-full_00`).
**What's wrong:**
- Rounded-lg cards (`rounded-[var(--radius-lg)]`), circular icon chips for phone/mail/pin, and a rounded dark promo card.
- A hand-rolled breadcrumb "דף הבית / צור קשר" (everywhere else: "בית / …") and a different top offset.
- An eyebrow with a dimension glyph that no other page uses.
- On mobile the direct phone/WhatsApp only appears below the whole form.
**Why it matters:** It's the conversion page and the only one that looks like a generic template ("rounded-card soup" from the brief).
**Fix:** In `src/app/(site)/contact/page.tsx`:
- Use `PageHeader`.
- Render direct details as hairline rows like the spec tables (label/value, no icon circles), with radius ≤8px.
- Put a tap-to-call / WhatsApp row above the form at <768px.
- Keep the night "Magarit Studio" panel, but square it off to match the product-page CTA panel.

### 13. [minor] Widowed last words in display headings
**Where:** home at 1440 and 390 (`home-1440-full_04/05/06`), projects.
**What's wrong:** "מה יש בתוך אות מוארת / **אחת.**", "מרעיון ועד שלט על / **הקיר.**", "יש מי שעומד מאחורי כל / **מפרט.**", "מה כרוך בפרויקט הסבת / **מיתוג**", "דרך חדשה להזמין / **שילוט.**". No `text-wrap: balance` anywhere, plus tight `max-w-[16ch]`/`[18ch]` on the h2s.
**Fix:** In `src/app/globals.css`, add `h1,h2,h3{text-wrap:balance}` and `p{text-wrap:pretty}`. Re-check the `max-w-[…ch]` values in `MaterialsLight.tsx`, `NationalRollout.tsx`, `Process.tsx` and `SolutionsGallery.tsx`.

### 14. [minor] Colour discipline drifts on daylight surfaces
**Where:** home solutions gallery (`home-1440-full_04`), signage hub, product tags.
**What's wrong:**
- "זכוכית וספייסרים" and "מדבקות בפורמט רחב" cards sit on cool blue-grey grounds, and "חניונים" on a mid-grey gradient. Cool tones are reserved for 6500K comparisons.
- "שמשוניות" has its own darker text band, unlike its siblings.
- Bright LED amber `#FFB547` dots are used on paper (hub "● 15 פריטים בקטלוג" at `signage/page.tsx:149`, `ProductTags.tsx:14`). On light backgrounds the creative direction asks for `amber-deep`.
**Fix:**
- Unify card grounds to paper, chalk and graphite tokens in `SolutionsGallery.tsx` / `Gallery.module.css`.
- Remove the separate text band.
- Use `bg-amber-deep` for "lit" dots on daylight surfaces.

### 15. [minor] Polish batch
- **Daybreak length:** 210svh of sticky scroll (~1,770px on a phone) for one statement, and the caption is fully transparent around 60%. Shorten the track to ~150–160svh and keep the caption above ~40% opacity (`Daybreak.module.css`).
- **Hero chips on mobile:** the horizontal chip row is cut hard at the left edge (`home-390-fold.png`). Add a `mask-image` fade on the inline-end edge (`HeroComposer.tsx`).
- **Product page:** it ends in a dead end straight into the footer, and the hero illustration (432px) is small against a 90px title (`signage_p_standard-parking-sign-1440-full_00`). Add "פריטים נוספים בקטגוריה" (3 cards) and enlarge the art to the 5/12 column (`src/app/(site)/signage/p/[slug]/page.tsx`).
- **Hub stats at 768:** labels wrap ("פריטים / בקטלוג") and the columns get cramped (`signage-768-fold.png`). Use `whitespace-nowrap` and a smaller numeral at md.
- **Latin brand fragments:** "MAGARIT STUDIO" (all-caps Latin eyebrow), "Studio" in the Studio header, and "PHOTO TO SIGN" in the visualizer eyebrow. Use a Hebrew eyebrow and keep "Magarit Studio" only as the product name.

---

## 3. Top 5 already excellent (protect these while fixing)

1. **The hero** (`home-1440-fold.png`, `home-390-fold.png`). "הרעיון שלכם." in hairline weight over a lit, extruded "השלט שלנו." with the "המחשה" dimension line beneath, and the composer as the "power switch" with an amber hairline. Original, on-concept, works at 390. Don't add elements to it.
2. **Daybreak "30+"** (`home-1440-daybreak-0…100.png`, `home-390-daybreak-*.png`). The lit number literally cools to printed ink as the background goes night to paper. It is the concept made tangible, with a sensible static fallback. Keep it; only shorten it and fix the header tone around it.
3. **The visualizer** (`visualizer-1440-full.png`, `studio-1440-02-after-2500.png`). Storefront scene with dimension lines, a door height reference, a human figure, a day/night toggle, the version track (הדמיה רעיונית → קובץ לייצור) and honest labelling. It is the best use of the dimension motif and the product's differentiator. Keep its SVG labels as the reference for correct unit order.
4. **Materials & light** (`home-1440-sec-materials-title.png`). The exploded channel letter mid-scroll, the five-part build list with real specs (IP65, 0.8–1 מ״מ, 12V/IP67), and the CSS-only colour-temperature comparator. It shows expertise instead of claiming it. Only change the resting state of the animation.
5. **Typography, RTL and voice discipline.** Heebo 800 display with Frank Ruhl numerals, `.num` isolation that gets "3–5 מ״מ", "IP65" and "ב־Magarit Studio" right, correct RTL arrow directions everywhere, the client roster as an engineering title block, the idea-to-spec demo, the national-rollout field animation (`home-1440-rollout-mid.png`), and copy that states facts rather than clichés. When fixing issue 5, change only the unit placement, not the isolation approach.
