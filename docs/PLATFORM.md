# Platform / Backend (Agent F)

## Endpoints
Limits are "per client / whole route" per window (see "Deployment security" for what a client is). The per-client
limit counts **every** request; the whole-route ceiling counts only requests that passed validation and the anti-bot
checks and are about to do real work (N2), so a flood of invalid requests cannot switch a route off for everyone.
Every body — JSON, multipart and urlencoded forms — is streamed with a byte cap and answered `413` as soon as the cap
is crossed; `req.formData()` / `req.json()` / `req.text()` are never called on an unbounded body.

| Endpoint | Purpose | Guard |
|---|---|---|
| `POST /api/uploads` | multipart `file`, `kind`, `projectId?` → `{ok, attachment}` | same-origin, 20 / 300 per min, 15 MB (voice 10 MB, SVG 3 MB), magic-byte allowlist per kind |
| `GET /api/uploads/:id` | serve by unguessable id | `nosniff`, detected MIME, `inline` only for raster/audio, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `private, max-age=3600` |
| `POST /api/projects` | upsert `{project, transcript?}` → `{id, url, shareToken, specHash}` | create open; update needs `x-share-token`; 60 / 1 200 per min; 12 MB; sets the lead-link cookie |
| `GET /api/projects/:id` | share-link view (no transcript unless token) | 120 / 2 400 per min |
| `DELETE /api/projects/:id` | delete project + its uploads (cascade) | `x-share-token`, 10 / 200 per min |
| `POST /api/approvals` | `{projectId, signerName, agree:true, version, specHash?}` → `{approvalId, signedAt, hash}` | token, 10 / 200 per min, 8 KB |
| `POST /api/leads` | contact/quote → `201 {ok, leadId, delivery:'sent'\|'mocked', customerCopy}` or `502 {ok:false, saved:true, delivery:'failed'}` | 5 / 100 per 10 min, 32 KB, honeypot, `startedAt` required + min fill 2.5 s, idempotent `requestId`; project linked only with its share token; customer copy capped |
| `POST /api/chat` | one Studio turn | same-origin, 30 / 600 per min, 400 KB |
| `POST /api/events` | consented analytics sink | 120 / 6 000 per min, 4 KB, taxonomy enum, PII stripped |
| `POST /api/brand-scan` | `{url}` → brand signals (never raw HTML) | SSRF-hardened, 10 / 100 per min, 2 KB |
| `POST /api/payments` | MOCK — never charges | `x-share-token`, 10 / 200 per min, 1 KB |
| `GET /api/health` | `{ok, status}` only (integration modes are on `/admin/integrations`) | — |
| `POST /admin/api/login` | form `password` → `303 /admin` or `/admin/login?e=…` | urlencoded only, 4 KB (`413` above), 10 attempts / 15 min per client, "under attack" mode after 30 failed logins / 15 min (see below) |
| `POST /admin/api/leads/:id/status` | form `status` | admin session, urlencoded only, 1 KB |
| `/admin/**` | back-office | HMAC cookie, `ADMIN_PASSWORD` of 12+ characters in production, noindex |

`RATE_LIMIT_SCALE` (default 1) multiplies every limit and ceiling (applied centrally in `rateLimit()`) — set only for local E2E.

What counts toward a whole-route ceiling (`guard(…, { charge: "on-commit" })` + `chargeGlobal(req)`):
leads — schema-valid, not honeypot, not too fast; chat / events / approvals / projects — schema-valid; brand-scan — a
URL that passed the static SSRF check; uploads — a file that passed the type sniff, per-kind policy, size and
dimension checks; payments — an authorised request (project + share token); `GET`/`DELETE /api/projects/:id` — a
well-formed id. A saturated route still answers `429` before reading any body.

## Access model for files and projects
Uploaded files and projects are **capability URLs**: reachable only by a random nanoid (~126 bits); there is no public listing. Write/delete/approve need the project `shareToken`, kept only in the creator's browser (`localStorage["magarit:project-token:<id>"]`). Raster uploads (JPEG/PNG/WEBP) are re-encoded with sharp, which strips EXIF/GPS metadata.

## Retention (G8) — proposal, to be approved by the business
- Projects without a lead: delete after 90 days of inactivity.
- Leads + linked projects: keep 24 months after the last contact, then delete or anonymise.
- Analytics events: 14 months. Audit log: 24 months. Outbox (MOCK): 30 days.
- A customer can delete their project and its files at any time (`DELETE /api/projects/:id`). Other deletion requests go by email to the leads inbox and are handled manually in `.data/`.
- Production: move `.data` to a managed database and private object storage, and run retention as a scheduled job.

## Deployment security

### Client IP for rate limits (`CLIENT_IP_HEADER`, `TRUSTED_PROXY_HOPS`)
Next.js 16 has no client-IP API (`NextRequest.ip` was removed in v15) and route handlers never see the socket address,
so the IP can only come from a header that **your** proxy or platform sets. Which header is trusted is chosen by
configuration; nothing else is consulted (X-Real-IP is ignored unless it is the configured header).

`next start` fills `X-Forwarded-For` with the socket address only when the client sent none and keeps a client-sent
value unchanged. So `x-forwarded-for` is safe only behind a proxy that appends or overwrites it, and it must be chosen
explicitly.

**Production with nothing configured fails safe** (neither `CLIENT_IP_HEADER` nor `TRUSTED_PROXY_HOPS` set): no header
is trusted, exactly as with `CLIENT_IP_HEADER=none` — limits key on the signed per-browser cookie plus the per-route
global ceilings (below), and one `[security]` warning is logged at the first request. Configure the header for your
host to get per-IP limits. Development and unit tests (`NODE_ENV` ≠ `production`) keep the old default,
`x-forwarded-for` with 1 hop (`next dev` fills it with the socket address).

| Host | Setting | Notes |
|---|---|---|
| Vercel | `CLIENT_IP_HEADER=x-vercel-forwarded-for` | Vercel overwrites it. The in-memory limiter is per function instance there — use Redis/Upstash behind `rateLimit()` (and a real DB: `.data` does not persist on Vercel). |
| nginx, single reverse proxy | `proxy_set_header X-Real-IP $remote_addr;` + `CLIENT_IP_HEADER=x-real-ip` | Simplest and spoof-proof as long as Node listens only on `127.0.0.1`/a private network, so clients cannot bypass nginx. |
| nginx appending XFF | `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` + `CLIENT_IP_HEADER=x-forwarded-for`, `TRUSTED_PROXY_HOPS=1` | The rightmost entry (added by nginx) is used; leftmost entries are client-written. Behind a CDN/LB as well → `TRUSTED_PROXY_HOPS=2`, or `set_real_ip_from` + `real_ip_header` in nginx and `x-real-ip`. |
| Cloudflare in front | `CLIENT_IP_HEADER=cf-connecting-ip` | Only if the origin accepts traffic from Cloudflare IPs only. |
| No proxy (exposed directly) | `CLIENT_IP_HEADER=none` | Not recommended. Every limit then works per browser cookie + global ceilings only. |

- Setting only `TRUSTED_PROXY_HOPS` implies `CLIENT_IP_HEADER=x-forwarded-for`.
- IPv6 clients are grouped per /64.
- **No trusted IP in production** (nothing configured, `none`, a configured header missing from the request, local
  E2E): limits key on a signed, httpOnly, `SameSite=Lax` per-browser cookie `magarit_rl` (24 h; `RATE_LIMIT_SECRET`
  signs it). It is a strictly-necessary security cookie, set only in this fallback. Clients that drop or forge it get a
  fresh key per request and are held by the **per-route global ceilings** (second number in the table above), which
  apply in every mode, so rotating keys with *valid* requests always hits a ceiling. A configured header that is
  missing from a request is logged once as a warning (proxy bypassed or misconfigured).
- **Local E2E** (`next start`, `NODE_ENV=production`, no `CLIENT_IP_HEADER`, all from `localhost`): the fail-safe
  applies, so each Playwright browser context gets its own `magarit_rl` key and cookieless API calls get a fresh key
  each. With `RATE_LIMIT_SCALE=50` the whole-route ceilings (leads 5 000 / 10 min, chat 30 000 / min) are far above the
  suite's ~30 leads and ~200 chat turns.

### Admin login (`/admin/api/login`)
- **Password:** in production `ADMIN_PASSWORD` must be set and at least **12 characters**; otherwise `/admin` is
  disabled (the login page shows the "disabled" message) and a one-time `[security]` warning says why. Development
  without it uses `magarit-admin`.
- **Body:** `application/x-www-form-urlencoded` only, at most 4 KB, streamed (`413` as soon as it is crossed). Other
  content types redirect to `e=1` without reading the body; neither counts as a failed login.
- **Per client:** 10 attempts (right or wrong) per 15 min → `e=rate`.
- **Under attack:** after **30 failed logins / 15 min** across all clients (fixed window), the login is *not* locked.
  While the signal holds, an attempt is refused with `e=rate` only when it comes from
  - a client that has itself failed in the window (IPv6: anywhere in the same /48), or
  - a cookie-fallback identity (no trusted client IP), because those are free to mint,

  unless the browser holds the **trusted-device cookie** `magarit_admin_device` (httpOnly, `SameSite=Strict`, Secure,
  `Path=/admin/api/login`, 30 days), set on every successful login and signed with the admin secret bound to the
  current password (changing `ADMIN_PASSWORD` revokes it). So the real admin can always log in from a browser that
  logged in before, and — when a client-IP header is configured — from any clean IP; a brute force gets one guess per
  fresh IP (or /48) per window once the ceiling is reached. Failure markers are kept in the never-evicted store.
  With the cookie fallback (no trusted IP), a *new* browser cannot log in while under attack: configure
  `CLIENT_IP_HEADER`.
- The login page shows `e=rate` as "too many attempts, try again in 15 minutes" for both the per-client limit and the
  under-attack refusal. Every failure is in the audit log (`admin.login_failed`, hashed client key).

### Leads and outbound email
- **Project link (S5):** a lead is linked to `projectId` (status → `quote-requested`, spec in the emails, project link)
  only when the request proves the project's share token: header `x-share-token`, or the httpOnly cookie
  `magarit_pl_<projectId>` (`Path=/api/leads`, `SameSite=Strict`, 2 h) that `POST /api/projects` hands to the owner's
  browser — the quote form always saves the project right before sending the lead. Otherwise the lead is stored
  unlinked with `unverifiedProjectId` and a note in its summary.
- **Customer confirmation (S3):** fixed greeting and body; only the catalog product name and numeric dimensions /
  quantity — never the name, message, notes, sign text or business type, and **no link to the project page** (N9: that
  page shows the submitter's text, and the submitter may not own the inbox; a fixed line says the project can be
  reopened from the browser that created it). Capped at 3 per recipient mailbox (`+tags` folded) and 3 per project per
  24 h, counted in the never-evicted global store (N8: a flood of other rate-limit keys cannot reset them; they reset on
  a process restart). Over the cap the lead is still stored and the team still notified (`customerCopy: "skipped"`).
  The team notification may contain the customer's text, HTML-escaped, and links to the project.
- Subjects are stripped of CR/LF and bidi controls; lead names, companies, phones and emails must be single-line and free
  of control and bidi-override characters.

### Request bodies
The app streams every JSON body with a byte cap (see table), every upload with a 15 MB cap and the admin forms with a
4 KB / 1 KB cap (`readFormCapped`, urlencoded only), so a chunked body cannot exhaust memory. Still set an upstream
limit (nginx `client_max_body_size 13m;`; Vercel caps at 4.5 MB) and an upstream request-rate limit: invalid requests
are held only by the per-client limits (and the byte caps), not by the whole-route ceilings.

## Digital approval
"אישור דיגיטלי מקומי — לא חתימה אלקטרונית מאושרת לפי חוק חתימה אלקטרונית". It records the signer's name, ISO time, version, SHA-256 of the canonical spec and a hashed IP. A certified signature provider (DocuSign or Comsign) can be added later behind the same endpoint.
