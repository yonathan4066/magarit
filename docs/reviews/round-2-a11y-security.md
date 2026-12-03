# Review round 2: accessibility (WCAG 2.2 AA, IS 5568) and web security

**Reviewer:** independent a11y and security review, round 2 (Claude)
**Date:** 2026-12-03
**Target:** production build at `http://localhost:3100`: `next-server v16.5.0`, `BUILD_ID 83xwmAuJwjZpbztnW3gaZ`, started 22:08 UTC from commit `05f4b64` or later. The server was not restarted, rebuilt or stopped.
**Environment:**
- `DATA_DIR=.data-e2e`, `NODE_ENV=production`, `RATE_LIMIT_SCALE=50`, `ADMIN_PASSWORD` set to the e2e value.
- `CLIENT_IP_HEADER` and `TRUSTED_PROXY_HOPS` are unset, so the default applies: the rightmost `X-Forwarded-For` entry, 1 hop.
- Email, CRM and WhatsApp are MOCK.
- Every limit seen at runtime is 50 times the code value. **This review judges the code values.**

**Method:**
- Playwright (Chromium, headless) with `@axe-core/playwright` at:
  - 1440×900 and 390×844;
  - 320 px for reflow;
  - 720×450 and 960×600 without touch, which match a desktop at 200 % and 150 % zoom.
- Keyboard-only flows; both `prefers-reduced-motion` settings.
- `curl` and Node scripts against the live server, with RSS read from `/proc/<pid>/status`.
- Code review of the round-1 fix commits: `9e9deab` (security) and `6a4fd93` plus the site, consent and studio diffs.

**Scripts:** `scripts/review-tmp-r2as/`, deleted after the run.
**Screenshots:** `docs/screenshots/review-round-2/a11y-sec/`.

> **The admin global-lockout test was run LAST**, at 22:44:08–22:44:11 UTC, after every other live test. It locks **all** admin logins, including with the right password, until about **22:59:08 UTC**. That is a fixed window of 15 minutes from the first counted failure. The e2e admin-login test will fail until then. Admin sessions that already exist are not affected.

---

## 1. Scores

### Accessibility: **86 / 100** (round 1: 74)

| Area | Weight | Score | Rationale |
|---|---|---|---|
| Automated baseline: semantics, landmarks, names | 15 | 13 | Axe is clean on `/`, `/signage`, `/contact`, `/about`, `/projects`, `/accessibility`, `/visualizer` (demo and photo modes) and `/studio` (before the first reply, after it, mid-flow, the variants block and the quote form), at both widths. **One new serious failure:** `/project/<id>` at both widths (N5). |
| Keyboard operability and focus management | 20 | 15 | A1, A2, A9 and A10 are fixed properly: native `showModal()`, focus moved to the collapsed summary, a disclosure in place of a menu, and focus returned to triggers. Four focus-loss paths remain or are new: a send below 1024 px (N4), the mobile preview card (N6), consent decisions and closing the settings dialog from the footer (A6 residual), and an off-screen summary after picking a variant (N7). |
| Focus visible and not obscured | 15 | 13 | A3, A7 and A12 are fixed. The composer now has a solid 2 px amber edge, and the header focus ring is amber in both tones. While the cookie banner is shown, the last row of footer links is still **100 % covered** when focused at the end of the page (A6 residual). |
| Pointer alternatives and target size | 10 | 10 | A4 is fixed. Tap-to-place works in the studio and the visualizer and is announced. Tapping the before/after divider moves it (50 → 20). |
| Contrast, including states | 10 | 8 | A5 is fixed (5.75:1). Header tones measure at least 12.7:1 once settled. A new 2.45:1 failure on the project page (N5). |
| Screen reader semantics | 15 | 14 | A9 and A13 are fixed. The live region now names the next control, and it is not silenced on the mobile visual tab. The variants use `aria-pressed` and labelled thumbnails. One `role="radiogroup"` without arrow keys remains (A8 residual). |
| Reflow, zoom, motion | 10 | 9 | 390 px is clean everywhere. At 320 px there is a 1 px rounding overflow (`scrollWidth` 321) on seven routes, with no content clipped; it is not counted. `showVisual` still runs a WAAPI pulse with no reduced-motion check (round-1 hardening item 2, still open). |
| Accessibility statement | 5 | 4 | It is now accurate: SVG, a known-limitations section, and the keyboard claim scoped. The coordinator is still unnamed and premises accessibility is "טרם נבדק" (A14 residual). Both are business actions. |

Almost all of the round-1 focus work landed, and landed correctly. Native dialogs, real focus targets after each block, visible rings and pointer alternatives are all in place. What remains is a pattern: **focus is dropped whenever the UI removes or hides the element that had it.** Examples are sending on narrow viewports, opening the preview card, consent decisions and closing a dialog from the footer. One shared helper would close all of these: if focus would land on `<body>`, move it to a defined next target.

### Security: **82 / 100** (round 1: 76)

| Area | Weight | Score | Rationale |
|---|---|---|---|
| Transport and response headers | 10 | 10 | The page headers are unchanged and good. `/api/uploads/*` now adds `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Cross-Origin-Resource-Policy: same-origin` and `max-age=3600`. PDF and SVG are still served as `attachment` with a `sandbox` CSP. |
| CSP strength | 5 | 3 | Unchanged: `script-src 'unsafe-inline'`. |
| Output encoding and injection | 15 | 14 | S4 and S7 are fixed at the API (422) and at render time (`safeColor`). Zero-width and ALM characters are still accepted in names (a note only). |
| Uploads | 10 | 9 | Only the headers were re-tested. Round-1 hardening items 2 and 3 (entity-encoded SVG `href`, and GIF metadata) were not re-tested. |
| SSRF | 10 | 10 | Not re-run. The only code change in `brand-scan` is the guard. |
| Authentication and authorization | 15 | 11 | S5 is fixed, and payments now need the share token. **New:** anyone can lock the real admin out with 30 failed logins per 15 minutes, a fixed window that can be re-armed forever (N3). The session is still a stateless HMAC with no 2FA (round-1 hardening item 5). |
| Abuse resistance: DoS, rate limits | 15 | 6 | S1 is fixed for every JSON route and for uploads (413 within milliseconds, flat RSS). **But `/admin/api/login` still buffers an unbounded body:** one unauthenticated request added about 800 MB of RSS (N1, high). The global ceilings work as a backstop against rotation, but they count invalid requests, so they become a cheap off-switch for every user of a route (N2). The per-recipient caps can be evicted (N8). |
| Outbound email abuse | 10 | 9 | S3 is fixed. The customer copy is fixed text with caps folded by `+tag` and case, and `startedAt` is required. One residual: the email links to a project page the attacker wrote (N9). |
| Robustness and information leakage | 10 | 10 | S6 is fixed, and `/api/health` returns `{ok, status}` only. |

The round-1 fixes are well engineered. The streamed byte cap, configurable client-IP source, null-prototype stores, token-verified lead linking, fixed-text email and hex-only colours were all verified against the running server. The score is held back by:
- **one route that was missed** by the body cap (admin login);
- the **availability cost of the new global ceilings and the admin lockout**. Both were built as rotation backstops, and both can be triggered by anyone at very low cost.

---

## 2. Retest of round-1 findings

### Security

| # | Finding (round 1) | Status | Evidence |
|---|---|---|---|
| S1 | `parseJson` buffers unbounded chunked bodies | **PARTIAL** | **Fixed on all JSON routes and uploads.** A 300 MB chunked body to `/api/events` got `413` in 7 ms, with RSS 267,748 → 267,756 kB. 50 MB chunked to `/api/chat`, `/api/leads`, `/api/projects`, `/api/brand-scan`, `/api/approvals`, `/api/payments` and `/api/uploads` all got `413` in 4–28 ms; RSS fell and the peak did not rise. **Not fixed on `/admin/api/login`:** see **N1**. |
| S2 | Rate-limit key comes from a client-sent header | **PARTIAL** | See the S2 detail below. |
| S3 | Customer confirmation is a phishing relay | **FIXED** | See the S3 detail below. The residuals are N8 and N9 (low). |
| S4 | CSS declaration injection through `colors.*` | **FIXED** | `POST /api/projects` returned `422` for a CSS declaration, a named colour and `url()`. A chat action `patch.colors` with a CSS declaration also returned `422`. **Render time:** a stored studio session was tampered to `foreground:"#b00;position:fixed;inset:0;z-index:99"`, `background:"red;position:fixed;inset:0"` and `accent:"url(/x)"`. After reload, 0 inline styles contain the injected declarations and there are 0 full-viewport fixed elements (`r2-s4-studio-injected-colours-1440.png`). |
| S5 | A lead can change another project's status | **FIXED** | The victim project `revR2Vic…` was created (`201`, cookie `magarit_pl_<id>; Path=/api/leads; Max-Age=7200; Secure; HttpOnly; SameSite=strict`). Leads naming it with no token, with a wrong token, or with another project's cookie each returned `201`, but the victim stayed `draft` and the leads were stored unlinked. |
| S6 | Prototype-property ids cause 500s | **FIXED** | `constructor`, `hasOwnProperty`, `__defineGetter__` and `toString` returned `404` on GET and DELETE `/api/projects/:id`, `/project/:id`, `/api/uploads/:id`, payments and approvals. `/admin/login?e=constructor` returned `200`. No 500s. |
| S7 | CR/LF and bidi controls accepted | **FIXED** | See the S7 detail below. |

**S2 detail.** All of the following were observed in the default configuration.

What now works:
- The rightmost `X-Forwarded-For` entry is the key. Spoofing a left entry (`B, A`) still got `429`.
- `X-Real-IP` is ignored.
- IPv6 is grouped per /64: `::1` and `::2` share one bucket, and another /64 got `422`.
- A per-route global ceiling holds against rotation. On brand-scan, 14 rotated keys sent 5,600 requests in 7.4 s: 3,996 got `422` and 1,604 got `429`. After that, a brand-new key got `429`, a client without XFF got `429`, and the unrelated `/api/events` still returned `204`.

What remains:
- **Rotation still works when the app is reached without a proxy.** Appending an entry (`A, C`) gives a fresh bucket (`422`), so the per-client limit is decorative. `PLATFORM.md` documents `CLIENT_IP_HEADER=none` for direct exposure, but an unset value in production only logs a warning (low).
- The global ceilings become a DoS lever (**N2**).
- The admin lockout becomes an admin DoS (**N3**). Tested last; see below.

**S3 detail.**
- **Content:** the customer copy for a lead carrying attacker text in the name, company, message, notes, sign text and business type (`Gkn7jLhHtYETVrUuIW0Xh.html`) contains none of those strings. The 9 probe strings, among them "Your account", "locked", "URGENT", "deposit", "Evil Co" and `03-0000000`, are all absent. The contact confirmation (`oxcCvmZn_QZNPWkr-fmM9.html`) is fixed text.
- **Missing `startedAt`:** `422`.
- **Per-recipient cap** (3 in code, 150 here): 150 leads to `Cap-R2+N@Example.INVALID` / `cap-r2+N@example.invalid` were all mocked, with `+tag` and case folded. The 151st and 152nd were `skipped`.
- **Per-project cap:** 150 mocked, then 2 `skipped`.

**S7 detail.**
- **Rejected with `422`:**
  - CR/LF in `name` ("השם צריך להיות בשורה אחת");
  - LF in `company`;
  - NEL and U+2028 in `name`;
  - RLO and isolates in `name`;
  - RLO in `message` ("תווים לא חוקיים").
- **Stripped:** a project `businessType` with RLO is stored as plain `exe.gpj`.
- **Collapsed:** CR/LF in `text` is stored as `line1 line2`.
- **Kept:** `notes` keeps its newlines, which is correct for a multi-line field.
- **Note:** ZWSP and U+061C (ALM) in a name are still accepted (`WI3J1RusVlZmJ0j2tEW6a`). Not counted.

**S2, admin lockout (run LAST, 22:44 UTC).**

| Step | Result |
|---|---|
| Control: the correct password from `198.51.100.200` | `303 → /admin` |
| 1,500 wrong passwords: form-urlencoded, **no `Origin` header**, XFF rotated over `203.0.113.101–104` (480 per key) | all `303 → /admin/login?e=1`; finished in **2.9 s** |
| Attempt 1,501 | `→ /admin/login?e=rate` |
| The correct password from a fresh IP (`198.51.100.201`) | **`→ /admin/login?e=rate`**: locked out |
| The correct password with no XFF (loopback) | **`→ /admin/login?e=rate`**: locked out |

In production, the code values are 10 per key and 30 globally, so **30 requests from 3 addresses** lock the real admin out. See **N3**.

### Accessibility

| # | Finding (round 1) | Status | Evidence |
|---|---|---|---|
| A1 | Focus drops to `<body>` after answering a choice card or chip | **FIXED** | Answered by keyboard at 1440 and 390: upload skip ×2, choices ×6 (style, lighting, install, electricity, install-height, and more), dimensions and text-content. Each time, focus moved **immediately** to the collapsed summary (`role="group"`, named after the block title, with a visible amber ring), and the next Tab reached "שינוי" in that summary. Chip "לשנות פרט" → composer textarea. See `r2-a1-*-focused/after-{1440,390}.png`. |
| A2 | "פרויקט חדש" confirmation: no trap, no Escape, no focus return | **FIXED** | Native `showModal()`, `role="alertdialog"`, labelled and described. Initial focus is on "ביטול". Tab cycles within the dialog (plus the browser chrome, which is native behaviour). The aria snapshot exposes only the dialog. Escape and "ביטול" both return focus to "פרויקט חדש" with focus-visible (`r2-a2-dialog-open-1440.png`). |
| A3 | Visualizer sign has no visible focus | **FIXED** | Studio and `/visualizer`: on focus the sign shows a frame. 10,847 pixels changed between the focused and blurred screenshots at 1440, and 1,585 at 390. It has `aria-roledescription="שלט ניתן להזזה"`, a label, and an `aria-describedby` hint. Arrow keys move it (`translate(800)` → 784 → 768 → 752), Shift+Arrow moves 50 units, and `+` scales it from 2.67 to 2.8 (`r2-a3-*`). |
| A4 | Drag-only sign placement and divider | **FIXED** | Tap-to-place works in the studio (1440 and 390) and in `/visualizer`, and announces "השלט הוזז למקום שנבחר" (390). Tapping the divider moves `aria-valuenow` from 50 to 20, with `aria-valuetext` "80% לפני" (`r2-a4-*`). |
| A5 | "לא נענה" at 1.67:1 | **FIXED** | `rgb(139,142,149)` on `rgb(17,17,19)` = **5.75:1** at 14 px (`r2-a5-unanswered-1440.png`). |
| A6 | Banner covers focused CTAs; closing the settings dialog drops focus | **PARTIAL** | **Fixed:** `scroll-padding-bottom` now equals the banner height (181 px at 1440, 196 px at 390), so the hero CTAs are no longer covered. Opening "הגדרות" from the banner and pressing Escape returns focus to "הגדרות". In `/studio` the strip sits right before the composer (Tab 3–6). **Still failing** on `/` while the banner is shown:<br>- At maximum scroll the page cannot scroll further, so the footer links "צור קשר" and "הגדרות עוגיות" are **100 % covered** when focused, and "מדריכים" and "שקיפות AI" are 35 % covered (1440). At 390, "לטופס יצירת קשר" is 46 % covered (`r2-a6-footer-link-hidden-by-banner-1440.png`).<br>- Footer "הגדרות עוגיות" → Escape, "סגירה" or "שמירת הבחירה" → focus goes to **BODY**.<br>- "אישור הכול", "דחייה" and "שמירת הבחירה" in the banner or strip → **BODY**, on `/` and `/studio`.<br>See the fix under §3. |
| A7 | Hidden 1×1 file input takes focus | **FIXED** | Both file inputs have `tabIndex=-1` and `aria-hidden="true"`. Shift+Tab from "בחרו…" goes straight to the header buttons; there are no invisible stops. |
| A8 | `role="radio"` and `toolbar` without arrow keys | **PARTIAL** | Visualizer style and toolbar, upload kind and variants are now `role="group"` with `aria-pressed`, and the page has 0 radios. **Still present:** `src/components/studio/SpecSheet.tsx:565-595`, the sign-text editor's `role="radiogroup" aria-label="חץ"`. It has 7 `role="radio"` buttons, all at `tabIndex=0`, and ArrowLeft does nothing (focus stays on "שמאלה"; Tab → "למטה"). Fix: use the same `aria-pressed` group pattern. Low. |
| A9 | Header "דברו עם נציג" uses `role="menu"` | **FIXED** | It is a disclosure with `aria-expanded`, and there are 0 menu roles. Tab reaches the 3 links, and Escape closes it and returns focus to the trigger. |
| A10 | Project delete confirmation loses focus | **FIXED** | "מחיקת הפרויקט" → focus moves to "ביטול", inside a group labelled "אישור מחיקה". "ביטול" → focus returns to "מחיקת הפרויקט" (1440 and 390, `r2-a10-*`). The error is `role="alert"` (code). |
| A11 | Hero autofocus on desktop | **FIXED** | `document.activeElement` is BODY on load on `/` at 1440 and 390. `/studio` also has no autofocus: the first Tab goes to the logo. |
| A12 | Weak composer focus indicator | **FIXED** | Focused, it shows a **solid 2 px amber edge** (border plus a 1 px ring): 10.74:1 against the surface at 1440 and 11.32:1 at 390. The change from unfocused is 3.51:1 and 7.53:1 (`r2-a12-composer-*`). |
| A13 | Live region misses controls; silenced on mobile tabs | **FIXED** | `aria-live="polite" aria-atomic`. Example announcements: "…· ההודעה המלאה בשיחה. אפשר לצרף קובץ למטה" and "…שדות מידות ממתינים למטה". It is **not hidden** while the mobile "הדמיה" tab is active. |
| A14 | Accessibility statement inaccurate | **PARTIAL** | "Canvas" is now "SVG". A known-limitations section covers the visual, placement (with keyboard and tap alternatives), uploads and voice. The keyboard claim is scoped, and the date is 03.12.2026. **Still open:** no named coordinator ("יפורסם כאן לאחר מינוי"), and premises accessibility "טרם נבדק". Both are business actions. If N4 is not fixed before release, add it to the known limitations. Low. |

---

## 3. New findings

Severity counts for open items, round-1 residuals included:

| Severity | Count | Items |
|---|---|---|
| High | 1 | N1 |
| Medium | 5 | N2, N3, N4, N5, and the A6 residual |
| Low | 7 | N6, N7, N8, N9, and the residuals of A8, A14 and S2 |

### N1. [high] `/admin/api/login` buffers an unbounded request body (S1 residual)
- **Where:** `src/app/admin/api/login/route.ts:25`, `const fd = await req.formData();`. This is the only unauthenticated body read that does not go through `readBodyCapped`. `/admin/api/leads/[id]/status` also uses `formData()`, but only after `isAdmin()`.
- **Repro:**
  ```
  head -c 300000000 /dev/zero | tr '\0' 'A' | curl -s -o /dev/null -D - -X POST \
    -H 'Content-Type: application/x-www-form-urlencoded' -H 'Transfer-Encoding: chunked' \
    --data-binary @- http://localhost:3100/admin/api/login
  ```
- **Evidence:**
  - The response was `303 → /admin/login?e=1` after 1.67 s.
  - Server RSS went from 267,772 kB to **1,069,352 kB** one second later, and stayed about 1,036 MB for 6 s.
  - `VmHWM` reached **1,279,680 kB**.
  - The same body on any JSON route gets `413` in milliseconds.
- **Impact:**
  - The request is unauthenticated and needs no `Origin` header (a missing Origin is allowed).
  - The per-client limit (10 per 15 min) is consumed *before* the body is read, so it does not stop parallel requests. A handful of concurrent requests (and any number when the XFF key is rotated) exhausts memory and kills the process.
  - The global failure counter is not incremented either, because the body never parses.
- **Fix:** in `src/app/admin/api/login/route.ts`:
  - Accept `application/x-www-form-urlencoded` only.
  - Read the body with `readBodyCapped(req, 4096)` and parse it with `new URLSearchParams(new TextDecoder().decode(bytes))`.
  - On `null`, redirect to `e=1`.
  - Optionally route the endpoint through `guard()`, so per-client bucket creation is capped by a global ceiling.

### N2. [medium] Per-route global ceilings count invalid requests, so anyone can switch a route off for every user
- **Where:**
  - `src/lib/server/request.ts:57-73`: `guard()` charges the global ceiling before the body is read or validated.
  - `src/app/api/leads/route.ts:25` (`globalLimit: 100` per 10 min);
  - chat (600 per min); uploads (300 per min); brand-scan (100 per min).
- **Repro (code values):** about 100 `POST /api/leads` requests with body `{}`, spread over 20 addresses (5 each, so no per-client limit is hit). Any IPv6 /56 gives 256 distinct /64 keys. In the default config, rotating `X-Forwarded-For` works too. Every real quote or contact submission in the next 10 minutes then gets `429`.
- **Evidence (×50 scale, brand-scan):**
  - 5,600 requests from 14 keys in 7.4 s, all with invalid bodies: 3,996 got `422` and 1,604 got `429`.
  - Afterwards, **a brand-new key got `429`, and a normal client (no XFF) got `429`**, while `/api/events` was unaffected (`204`).
- **Impact:** the quote and contact forms, which are the site's conversion path, can be held shut indefinitely at about one request every 6 seconds. The chat can be held shut at about 10 requests per second. The attack needs no valid data and no botnet. This trade-off was introduced as the S2 backstop.
- **Fix:**
  - **`src/lib/server/request.ts`:**
    - Split `guard()` into a pre-check (peek) and a `commitGlobal()` that routes call **after** `parseJson` and schema or spam checks pass, so `422`, `413` and honeypot hits never consume the shared budget.
    - Group IPv6 per /48 as an extra per-client tier.
  - **`src/app/api/leads/route.ts`:** never hard-reject a valid lead because of the global ceiling. Store it, return `201`, and throttle only the outbound mail and notifications (queue them).
  - Alert when a ceiling is reached, and consider a challenge (for example Turnstile) near the ceiling.
  - Set `CLIENT_IP_HEADER` explicitly in every deployment.

### N3. [medium] The global admin-login failure ceiling lets anyone lock out the real admin
- **Where:** `src/lib/server/admin-auth.ts:44-70` (`ADMIN_LOGIN_FAILURES = {limit: 30, windowMs: 15 min}`, global), and `src/app/admin/api/login/route.ts:20`.
- **Repro and evidence:** see the "S2, admin lockout" table in §2. 1,500 failures (= 30 × 50) in 2.9 s, after which the **correct password** is refused from any address until the window ends.
- **Impact:**
  - In production, 30 requests from 3 addresses deny back-office access for 15 minutes.
  - The window is fixed and keyless, so it can be re-armed every 15 minutes indefinitely.
  - Admin sessions that already exist keep working. Only new logins are blocked, which typically hits exactly when the owner needs to log in.
- **Fix:** in `src/lib/server/admin-auth.ts`:
  - Replace the hard global lock with per-client exponential backoff.
  - Let the global signal only *slow down* attempts, or require a second factor (TOTP), rather than refuse them.
  - Exempt a device that holds a signed "trusted device" cookie from an earlier successful login, or an allow-listed IP.
  - Use a sliding window and alert the owner when it trips.
- **Documentation:** `docs/PLATFORM.md:64-66` says the route "still shows wrong password while it is locked". The route actually shows `e=rate`. Update the text.

### N4. [medium] Sending from the composer below 1024 px drops focus to `<body>`, including on desktops zoomed to 150–200 %
- **Where:** `src/components/studio/StudioComposer.tsx:139` (`if (isMobile) taRef.current?.blur()`) and `:144`, where Enter sends only when `!isMobile`. `isMobile` is `(max-width: 1023px)` (`src/components/studio/Studio.tsx:42`), which is a **width** test, not a touch test.
- **Repro:**
  1. At 390×844, or at 720×450 or 960×600 with no touch (a 1440-wide laptop at 200 % or 150 % zoom), type in the composer.
  2. Press Enter. A newline is inserted and nothing is sent.
  3. Tab to "שליחה" and press Enter.
- **Evidence:**
  - `document.activeElement` is BODY immediately and after the reply, at 390, 720×450 and 960×600 (`r2-new-zoom-send-focus-lost-720x450.png`, `…-960x600.png`).
  - In Chromium the next Tab happens to reach "צילום עכשיו" in the new block. Other browsers and screen readers reset to the top of the document.
- **Impact:**
  - Keyboard and low-vision users who zoom lose their focus point on every message. This is the same 2.4.3 failure as round-1 A1, on the primary action.
  - Enter-to-send silently stops working, so it behaves differently from the same page at 100 %.
  - The blur exists only to close the on-screen keyboard on phones.
- **Fix:** in `src/components/studio/StudioComposer.tsx`:
  - Base both behaviours on the input modality: `matchMedia("(pointer: coarse)")`, or the `pointerType` of the last `pointerdown`.
  - Blur only when the send came from a touch tap.
  - Let Enter send unless the pointer is coarse.
  - If focus is still on `<body>` after the reply, focus the textarea or the first control of the new live block.

### N5. [medium] `/project/<id>`: the disabled "תשלום" step has 2.45:1 text contrast (axe serious)
- **Where:** `src/app/project/[id]/page.tsx:246`, which adds `opacity-60` on `s.disabled`. The step is defined at line 65: `{ label: "תשלום", note: "למוצרים במשלוח — לא פעיל עדיין", disabled: true }`.
- **Evidence:**
  - Axe `color-contrast` (serious), 2 nodes, at 1440 and 390: the step number and the note.
  - `#9b9c9e` on `#f4f2ee` = **2.45:1** at 12 px.
  - This is plain text, not an inactive UI component, so the 1.4.3 exemption does not apply.
  - It is the only axe violation found on any route this round.
- **Impact:** low-vision users cannot read the payment-stage note. The page also breaks the "axe clean" release gate.
- **Fix:** in `src/app/project/[id]/page.tsx:246`:
  - Drop `opacity-60`.
  - Show the disabled state with `text-steel` (5.4:1 on paper), a dashed `border-line` top border and the existing "לא פעיל עדיין" wording.

### N6. [low] Mobile: the inline preview card sends focus to `<body>`
- **Where:** `src/components/studio/Studio.tsx:248-251` (`showVisual`: `setTab("visual")` and nothing else). The card is `VisualPreviewCard` in `InfoBlocks.tsx`.
- **Repro:** at 390, Tab to the "הדמיה רעיונית: …" card and press Enter.
- **Evidence:** the tabs change to `tab-visual:true`, and focus goes to **BODY** (`r2-mobile-preview-card-focus-390.png`, `r2-mobile-after-preview-card-390.png`).
- **Fix:** after `setTab("visual")`, focus the visual region in a `requestAnimationFrame`, for example `#studio-visual` with `tabIndex=-1` and its label, or the "הדמיה" tab button.

### N7. [low] After choosing a variant, focus lands on a summary that is scrolled out of view
- **Where:** `src/components/studio/blocks/BlockRenderer.tsx:83`, `summaryRef.current?.focus({ preventScroll: true })`.
- **Evidence:** after Enter on "חלופה 1", the focused summary "חלופות להשוואה" has `rect.y = -148` at 1440 and `-172` at 390, above the visible chat. Focus-visible is true, but no indicator is on screen.
- **Fix:** after focusing, call `scrollIntoView({ block: "nearest" })` on the summary when it is outside the scroller viewport. Alternatively, for the variants block, focus the next live block.

### N8. [low] The customer-copy caps live in the evictable per-client store
- **Where:** `src/lib/server/leads.ts:78-79` (`CUSTOMER_COPY_CAP`), which uses `rateLimit()` without `global: true`. Per-client buckets are evicted oldest-first above 50,000 (`src/lib/server/rate-limit.ts`).
- **Evidence:**
  - `cap-r2+pre@example.invalid` → `skipped` (capped).
  - 56,000 `POST /api/events` requests with distinct XFF keys, in 56.6 s.
  - `cap-r2+post@example.invalid` → **`mocked`** (sent again).
- **Impact:** an attacker who floods keys first can lift the 3-per-24-hour cap. At production limits the flood takes a few minutes and also saturates the events ceiling.
- **Fix:** in `src/lib/server/leads.ts`, keep the caps in the global (never-evicted) store, or derive them from persisted leads (count `leads.all()` per `mailboxKey` and `projectId` in 24 hours; the list is already scanned on every lead).

### N9. [low] The customer confirmation links to a project page the attacker wrote
- **Where:**
  - `src/lib/server/email-templates.ts` (`customerSummaryEmail`), which links "צפייה בפרויקט ובהדמיה";
  - `src/app/project/[id]/page.tsx`.
- **Repro:**
  1. Create a project with `text` set to "Your account is locked visit evil-example.com · call 03-0000000 now". You own it, so you hold its token.
  2. Submit a quote lead with the victim's email and that token.
- **Evidence:**
  - The victim receives Magarit's fixed-text email (`Gkn7jLhHtYETVrUuIW0Xh.html`), whose project link opens `/project/revR2Attmx847i3q07ahzc`.
  - That page shows the attacker's text as the heading quote, inside the visual, and in the spec, under the Magarit letterhead (`r2-s3-attacker-project-page-1440.png`).
  - It is capped at 3 per recipient per 24 hours.
- **Fix:** do either of the following, or both:
  - In `email-templates.ts`, drop the project link from the customer copy (the customer already has the project in their browser), or include it only after the recipient confirms the address.
  - In `project/[id]/page.tsx`, frame customer-entered strings as "הטקסט שהוזן בסטודיו" rather than as Magarit's own copy.

### Residual fixes for round-1 items (details in §2)
- **A6 [medium]:** fix in `src/components/consent/ConsentBanner.tsx`.
  - `restoreFocus()` runs inside `closeSettings` and `decide` (lines 101–117) while the native modal is still open. Focusing the inert footer trigger is therefore ignored, and the dialog then unmounts to `<body>`. Restore focus in a `useEffect` that runs after `settingsOpen` becomes `false`.
  - When there is no `returnTo` (a decision made in the banner), focus the composer in `/studio`, or `#main` (`tabIndex=-1`) elsewhere.
  - In the `useLayoutEffect` at lines 140–152, also give `body` (or the footer) a `padding-bottom` equal to the banner height, so the last footer row can scroll above the banner.
- **A8 [low]:** `src/components/studio/SpecSheet.tsx:565-595`. Use an `aria-pressed` group.
- **A14 [low]:** `src/app/(site)/accessibility/page.tsx`. Name the coordinator and check the premises; both are business actions.
- **S2 [low]:** `src/lib/server/http.ts` (`clientIdentity`). When nothing is configured in production, fail safe: treat it as `none` (cookie plus ceilings), or refuse to start. Today it trusts client XFF and only logs a warning.

---

## 4. Regression pass (requested areas)

| Area | Result |
|---|---|
| Consent strip in `/studio` | **Pass**, apart from the A6 residual. It sits in `main`, right before the composer. Its buttons are 40 px high. Text is chalk or `rgb(217,215,210)` on `rgb(27,27,30)`, at least 11.9:1. Tab order at 1440: logo → "דברו עם נציג" → "פרטיות" → "אישור הכול" → "דחייה" → "הגדרות" → composer. At 390, the six example chips come first. Axe is clean at both widths. After "דחייה", focus goes to **BODY**, and the next Tab reaches the composer (A6 residual). See `r2-studio-pre-{1440,390}-strip.png` and `r2-studio-strip-focus-*`. |
| "פרויקט חדש" native dialog | **Pass**: see A2. |
| Variants block | **Pass** for semantics: a region "חלופות להשוואה" containing a list of 3 `aria-pressed` buttons. Each has an `img` labelled "הדמיה רעיונית: <text>" and a caption at 5.24:1. Targets are 158×166 at 1440 and 358×83 at 390, and axe is clean. Focus after choosing: N7. |
| Mobile inline preview card | It is a real `button` with a full name, 358×282 px. Focus after activation: N6. |
| Quote form optional fields | **Pass.** There are no hidden disclosures. Submitting empty moves focus to the first invalid field, and errors are linked through `aria-describedby` ("נא להזין שם (לפחות 2 תווים)", "נא להזין מספר טלפון"). The honeypot is `aria-hidden`, off-screen and `tabIndex=-1`. Axe is clean at both widths (`r2-quote-form-*`). |
| Contact layout | **Pass.** One `h1`; `h2` headings for "קו ישיר", "השאירו פרטים", "פרטי החברה", "פרויקט רב־סניפי?" and "Magarit Studio". The tab order is logical: breadcrumb → phone, WhatsApp ("(נפתח בחלון חדש)") and email cards (at least 57 px high) → form → privacy link → submit → secondary links → footer. Axe is clean (`r2-contact-{1440,390}.png`). |
| Header tone contrast | **Pass.** Pixel-sampled every 150 px down `/` with both motion settings, the worst wordmark contrast is 12.7:1. Text is at least 12.59:1 in the day tone and 16.11:1 in the night tone, even assuming black or white content under the 85–92 % header. The focus ring is amber-deep on day (4.33:1 against the header, worst case) and amber on night. Tones are correct 50 ms after scroll jumps (`r2-header-jump-*`, `r2-header-tone-*`). `r2-header-cta-focus-day-{1440,390}.png` caught the 350 ms tone transition mid-way, so the wordmark looks dark on dark there. That is a transitional frame, not a defect; the settled day tone is shown in `r2-header-jump-1400.png`. |

---

## 5. Checks that passed (beyond the retest table)
- **Body caps:**
  - A 100 MB urlencoded POST to a page (`/contact`) gave `200`, with no growth in RSS.
  - A bogus `Next-Action` gave `400`.
  - Every `413` arrived within 30 ms.
- **Cookies:** the lead-link cookie is `HttpOnly; Secure; SameSite=Strict; Path=/api/leads`, valid for 2 hours.
- **Payments:** the share token is now required.
- **Health:** `/api/health` returns `{ok, status}` only. Integration modes are behind admin.
- **Axe:**
  - Clean on 12 page and width combinations: `/`, `/signage`, `/contact`, `/about`, `/projects` and `/accessibility` at 1440 and 390, and on `/` with the banner shown.
  - Clean on 4 `/visualizer` states.
  - Clean on 8 `/studio` states: before the reply, after it, mid-flow, the variants block and the quote form, at both widths.
  - The exceptions are N5, and one transient `target-size` hit on the header logo while the banner animated in, which did not reproduce on rerun.
- **Reflow:** no overflow at 390 on 8 routes. At 320 there is a 1 px rounding overflow and no element extends past the viewport.
- **Reduced motion:** the global rule plus the header tone transition become instant.

---

## 6. Test data left on the e2e server (`.data-e2e/`)

Nothing was deleted. Every address is under `example.invalid` (reserved). No external host was contacted, and all delivery was MOCK.

| Type | Ids or count |
|---|---|
| Projects (API) | `revR2Vicmx847i3fx8st0w` (S5 victim), `revR2Attmx847i3q07ahzc` (S3 attacker text, `quote-requested`), `revR2Bidmx847i96le1wwe` (S7 bidi and CR/LF), `revR2Capmx848igw` (per-project cap), `revR2Ownmx84smf9xxxxxx`, `revR2Ownmx84soqdxxxxxx`, `revR2Ownmx84t0yaxxxxxx`, `revR2Ownmx84t36pxxxxxx` (A10 owner pages). `revR2Cssmx847i1oazv44s` was rejected (`422`) and not stored. |
| Projects (Studio keyboard flows; attributed by timestamp) | `VeOd5fVxElrnIQvJz-ZkE`, `nwbIh6zqbn1uH7WdSkadA`, `SuAaWrkIVaUhpOjipeK7F`, `NIwUeDCL6cBttxyQzd0qt` (drafts) |
| Uploads (the `storefront.jpg` fixture from Studio and `/visualizer`; attributed by timestamp) | `aev74KdEzu7R6w7BFHax6`, `vA_PyO9cSSqGxPQ0GRTUi`, `ogNyLVjzRrZIacAPjya_j`, `AHlCx_Vl3CPvKj09LqK49`, `5v4SKW4xG6pD5z1Z7nCDS`, `SxOI2ubDDGRyohH7M3nXO`, `DNftmKVOjpdMr11zzELt-` |
| Leads (314) | **S5:** `SBN2en_297cgJLuRLvoE0`, `h3nMBwosPzfpzCALc5_XY`, `rzuZxA3L52jqGxdpF267r` (`s5-attacker@example.invalid`).<br>**S3:** `7RVkzgAuovsD2hSLlfGNz` (quote, linked to the attacker project), `u1b04dSToU_oObDadu9Tq` (contact), both to `victim-r2@example.invalid`.<br>**S7:** `WI3J1RusVlZmJ0j2tEW6a` (ZWSP/ALM name), `WZ6mlV0wIaFt3MprL60EE` (utm).<br>**Cap tests:** 307 leads named "Cap Test" (`cap-r2…@example.invalid` variants; 152 linked to `revR2Capmx848igw`). |
| Mock outbox | About 1,100 entries for those leads: 307 customer copies to `.invalid` addresses (154 `customer-summary`, 153 `contact-confirmation`), about 314 staff notifications, about 314 CRM entries and 3 WhatsApp alerts. |
| Audit log | 1,501 `admin.login_failed` (1,500 from the lockout test, 1 from the S1 test), 1 `admin.login` (the lockout control), plus the matching `lead.created`, `project.created` and `upload.created` entries. |
| In-memory state (cleared by a restart or when its window ends) | **The admin login is locked until about 22:59:08 UTC.**<br>The per-client admin-login buckets for `203.0.113.101–104` are full for 15 minutes.<br>The per-recipient and per-project customer-copy buckets for `cap-r2` and `revR2Capmx848igw` last 24 hours, but the N8 flood already evicted some of them.<br>The per-client buckets for TEST-NET and `100.64.0.0/10` addresses are short-lived. |

Other leads and projects created in the same period (for example "סוקר R2 …", "קפה לוטוס" and "מספרת דנה") belong to the parallel UX reviewer, not to this review.

**Repository:**
- `scripts/review-tmp-r2as/` was deleted.
- Nothing under `src/`, `tests/` or config was edited, and this review made no commits.
- The screenshots in `docs/screenshots/review-round-2/a11y-sec/` were already committed by another process, in `e9e682c`.
- When this report was written (22:53 UTC), another process had uncommitted edits in 9 files under `src/components/**` and `src/lib/visualizer/**`. Among them are `StudioComposer.tsx`, `Studio.tsx` and `BlockRenderer.tsx`. Those edits are **not** in the running build and were not reviewed. Every finding above refers to the running build. The N4 `blur()` line is still present in the working tree.

---

## 7. Fix priority
1. **N1:** cap the admin login body (about 5 lines).
2. **N3 and N2:** make the rotation backstops fail soft. Remove the hard admin lock, charge global ceilings only for valid requests, and never reject a valid lead.
3. **N4, N6 and the A6 residual:** one "don't drop focus to body" pass in the Studio composer, the preview card and the consent component.
4. **N5:** the disabled-step contrast on the project page (one class).
5. **N8, N9, N7, A8, A14 and the S2 fail-safe default.**
