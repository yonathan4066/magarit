# Platform / Backend (Agent F)

## Endpoints
| Endpoint | Purpose | Guard |
|---|---|---|
Limits are "per client / whole route" per window (see "Deployment security" for what a client is). JSON bodies are
streamed with a byte cap and answered `413` as soon as it is crossed.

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
| `/admin/**` | back-office | HMAC cookie, login 10/15 min per client + 30 failed logins / 15 min globally, noindex |

`RATE_LIMIT_SCALE` (default 1) multiplies every limit and ceiling (applied centrally in `rateLimit()`) — set only for local E2E.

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
value unchanged. So the default (`x-forwarded-for`, 1 hop) is safe only behind a proxy that appends or overwrites it;
an app reachable directly must use `CLIENT_IP_HEADER=none`. (Local E2E: Playwright talks to `localhost`, so every
request keys on the loopback address, exactly as before; `RATE_LIMIT_SCALE=50` covers it.)

| Host | Setting | Notes |
|---|---|---|
| Vercel | `CLIENT_IP_HEADER=x-vercel-forwarded-for` | Vercel overwrites it. The in-memory limiter is per function instance there — use Redis/Upstash behind `rateLimit()` (and a real DB: `.data` does not persist on Vercel). |
| nginx, single reverse proxy | `proxy_set_header X-Real-IP $remote_addr;` + `CLIENT_IP_HEADER=x-real-ip` | Simplest and spoof-proof as long as Node listens only on `127.0.0.1`/a private network, so clients cannot bypass nginx. |
| nginx appending XFF | `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` + `CLIENT_IP_HEADER=x-forwarded-for`, `TRUSTED_PROXY_HOPS=1` | The rightmost entry (added by nginx) is used; leftmost entries are client-written. Behind a CDN/LB as well → `TRUSTED_PROXY_HOPS=2`, or `set_real_ip_from` + `real_ip_header` in nginx and `x-real-ip`. |
| Cloudflare in front | `CLIENT_IP_HEADER=cf-connecting-ip` | Only if the origin accepts traffic from Cloudflare IPs only. |
| No proxy (exposed directly) | `CLIENT_IP_HEADER=none` | Not recommended. Every limit then works per browser cookie + global ceilings only. |

- Unset in production → the app assumes `x-forwarded-for` with one proxy and logs a one-time `[security]` warning.
- IPv6 clients are grouped per /64.
- **No trusted IP in production** (misconfigured proxy, direct access, local E2E): limits key on a signed, httpOnly,
  `SameSite=Lax` per-browser cookie `magarit_rl` (24 h; `RATE_LIMIT_SECRET` signs it). It is a strictly-necessary
  security cookie, set only in this fallback, and logged once as a warning. Clients that drop or forge it get a fresh
  key per request and are held by the **per-route global ceilings** (second number in the table above), which apply
  in every mode, so rotating keys (spoofed headers, dropped cookies) always hits a ceiling.
- **Admin login:** besides 10 attempts / 15 min per client, a global ceiling of **30 failed logins / 15 min** locks every
  login (even with the right password) until the window ends. The login route still shows "wrong password" while it is
  locked; `adminLoginLocked()` is exported for a route that wants to show the rate message instead.

### Leads and outbound email
- **Project link (S5):** a lead is linked to `projectId` (status → `quote-requested`, spec in the emails, project link)
  only when the request proves the project's share token: header `x-share-token`, or the httpOnly cookie
  `magarit_pl_<projectId>` (`Path=/api/leads`, `SameSite=Strict`, 2 h) that `POST /api/projects` hands to the owner's
  browser — the quote form always saves the project right before sending the lead. Otherwise the lead is stored
  unlinked with `unverifiedProjectId` and a note in its summary.
- **Customer confirmation (S3):** fixed greeting and body; only the catalog product name, numeric dimensions / quantity
  and the (verified) project link — never the name, message, notes, sign text or business type. Capped at 3 per
  recipient mailbox (`+tags` folded) and 3 per project per 24 h; over the cap the lead is still stored and the team still
  notified (`customerCopy: "skipped"`). The team notification may contain the customer's text, HTML-escaped.
- Subjects are stripped of CR/LF and bidi controls; lead names, companies, phones and emails must be single-line and free
  of control and bidi-override characters.

### Request bodies
The app streams every JSON body with a byte cap (see table) and every upload with a 15 MB cap, so a chunked body cannot
exhaust memory. Still set an upstream limit (nginx `client_max_body_size 13m;`; Vercel caps at 4.5 MB).

## Digital approval
"אישור דיגיטלי מקומי — לא חתימה אלקטרונית מאושרת לפי חוק חתימה אלקטרונית". It records the signer's name, ISO time, version, SHA-256 of the canonical spec and a hashed IP. A certified signature provider (DocuSign or Comsign) can be added later behind the same endpoint.
