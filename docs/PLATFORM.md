# Platform / Backend (Agent F)

## Endpoints
| Endpoint | Purpose | Guard |
|---|---|---|
| `POST /api/uploads` | multipart `file`, `kind`, `projectId?` → `{ok, attachment}` | same-origin, 20/min, 15 MB (voice 10 MB, SVG 3 MB), magic-byte allowlist per kind |
| `GET /api/uploads/:id` | serve by unguessable id | `nosniff`, detected MIME, `inline` only for raster/audio, `private, immutable` |
| `POST /api/projects` | upsert `{project, transcript?}` → `{id, url, shareToken, specHash}` | create open; update needs `x-share-token`; 60/min |
| `GET /api/projects/:id` | share-link view (no transcript unless token) | 120/min |
| `DELETE /api/projects/:id` | delete project + its uploads (cascade) | `x-share-token`, 10/min |
| `POST /api/approvals` | `{projectId, signerName, agree:true, version, specHash?}` → `{approvalId, signedAt, hash}` | token, 10/min |
| `POST /api/leads` | contact/quote → `201 {ok, leadId, delivery:'sent'|'mocked'}` or `502 {ok:false, saved:true, delivery:'failed'}` | 5/10 min, honeypot, min fill 2.5 s, idempotent `requestId` |
| `POST /api/events` | consented analytics sink | 120/min, taxonomy enum, PII stripped |
| `POST /api/brand-scan` | `{url}` → brand signals (never raw HTML) | SSRF-hardened, 10/min |
| `POST /api/payments` | MOCK — never charges | 10/min |
| `GET /api/health` | storage + integration modes (no secrets) | — |
| `/admin/**` | back-office | HMAC cookie, login 10/15 min, noindex |

`RATE_LIMIT_SCALE` (default 1) multiplies all `guard()` limits — set only for local E2E.

## Access model for files and projects
Uploaded files and projects are **capability URLs**: reachable only by a random nanoid (~126 bits); there is no public listing. Write/delete/approve need the project `shareToken`, kept only in the creator's browser (`localStorage["magarit:project-token:<id>"]`). Raster uploads (JPEG/PNG/WEBP) are re-encoded with sharp, which strips EXIF/GPS metadata.

## Retention (G8) — proposal, to be approved by the business
- Projects without a lead: delete after 90 days of inactivity.
- Leads + linked projects: keep 24 months after the last contact, then delete or anonymise.
- Analytics events: 14 months. Audit log: 24 months. Outbox (MOCK): 30 days.
- A customer can delete their project and its files at any time (`DELETE /api/projects/:id`). Other deletion requests go by email to the leads inbox and are handled manually in `.data/`.
- Production: move `.data` to a managed database and private object storage, and run retention as a scheduled job.

## Digital approval
"אישור דיגיטלי מקומי — לא חתימה אלקטרונית מאושרת לפי חוק חתימה אלקטרונית". It records the signer's name, ISO time, version, SHA-256 of the canonical spec and a hashed IP. A certified signature provider (DocuSign or Comsign) can be added later behind the same endpoint.
