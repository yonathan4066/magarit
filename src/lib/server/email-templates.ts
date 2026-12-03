/**
 * Branded, RTL, accessible transactional email templates (table layout + inline styles for email clients).
 * All dynamic values are HTML-escaped. Pure → testable.
 */
import { SITE_URL, business } from "@/lib/site";
import type { SummaryLine } from "./lead-rules";

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const C = { ink: "#0a0a0b", paper: "#f4f2ee", chalk: "#fbfaf8", line: "#e3e0da", steel: "#5c5f66", amber: "#ffb547", amberDeep: "#8a4b00", ok: "#1f7a4d", danger: "#b42318" };
const FONT = "Heebo, 'Segoe UI', Arial, Helvetica, sans-serif";

function layout(opts: { preheader: string; title: string; body: string; footerNote: string }): string {
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.paper};color:${C.ink};font-family:${FONT};direction:rtl;text-align:right;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:${C.chalk};border:1px solid ${C.line};border-radius:8px;">
<tr><td style="background:${C.ink};padding:22px 28px;border-radius:8px 8px 0 0;">
<div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#fbfaf8;">מאגרית <span style="color:${C.amber};">מימד</span></div>
<div style="height:1px;background:${C.amber};opacity:.6;margin:10px 0 6px;"></div>
<div style="font-size:12px;letter-spacing:1px;color:#b9bcc2;">${esc(business.tagline)} · ${esc(business.experienceLabel)}</div>
</td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:800;">${esc(opts.title)}</h1>
${opts.body}
</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid ${C.line};font-size:13px;line-height:1.6;color:${C.steel};">
${opts.footerNote}<br>
${esc(business.legalName)} · <a href="tel:${esc(business.phone.e164)}" style="color:${C.amberDeep};">${esc(business.phone.display)}</a> · <a href="mailto:${esc(business.leadsEmail)}" style="color:${C.amberDeep};">${esc(business.leadsEmail)}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function specTable(lines: SummaryLine[]): string {
  if (!lines.length) return "";
  const rows = lines
    .map(
      (l) =>
        `<tr><th scope="row" style="text-align:right;vertical-align:top;padding:8px 0 8px 16px;font-weight:600;color:${C.steel};white-space:nowrap;font-size:14px;border-bottom:1px solid ${C.line};">${esc(l.label)}</th><td style="padding:8px 0;font-size:15px;border-bottom:1px solid ${C.line};">${esc(l.value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:8px 0 20px;">${rows}</table>`;
}

function button(href: string, label: string): string {
  return `<a href="${esc(href)}" style="display:inline-block;background:${C.ink};color:#fbfaf8;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;font-size:15px;">${esc(label)}</a>`;
}

/**
 * Email subjects are header values: never let a line break (header injection if the transport is ever SMTP/sendmail)
 * or a bidi control (reversed text in the inbox list) through, whatever the upstream validation did.
 */
export function safeSubject(s: string): string {
  return (
    String(s ?? "")
      .replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim()
      .slice(0, 200)
  );
}

/**
 * The ONLY project facts allowed in the customer copy (S3): structured values, never customer-authored text.
 * productName comes from the catalog (by productId), not from the project's free-text productName.
 */
export interface CustomerFacts {
  productName?: string;
  widthCm?: number;
  heightCm?: number;
  quantity?: number;
}

export interface LeadEmailData {
  leadId: string;
  kind: "contact" | "quote";
  name: string;
  phoneDisplay: string;
  phoneE164: string;
  email?: string;
  company?: string;
  message?: string;
  score: number;
  tierLabel: string;
  tier: "hot" | "warm" | "cold";
  needsHuman: boolean;
  reasons: string[];
  specLines: SummaryLine[];
  /** structured, catalog-backed facts for the customer copy (only when the lead is linked to a verified project) */
  customerFacts?: CustomerFacts;
  /** set only when the lead was linked with a valid share token */
  projectId?: string;
  consentMarketing: boolean;
  utm?: Record<string, string>;
  createdAt: string;
}

/** Notification to the Magarit team. */
export function leadNotificationEmail(d: LeadEmailData): { subject: string; html: string; text: string } {
  const kindLabel = d.kind === "quote" ? "בקשת הצעת מחיר" : "פנייה חדשה";
  const subject = safeSubject(`${kindLabel}: ${d.name}${d.company ? ` (${d.company})` : ""} · ליד ${d.tierLabel}${d.needsHuman ? " · לחזור טלפונית" : ""}`);
  const tierColor = d.tier === "hot" ? C.danger : d.tier === "warm" ? C.amberDeep : C.steel;
  const contact = specTable([
    { label: "שם", value: d.name },
    ...(d.company ? [{ label: "חברה", value: d.company }] : []),
    { label: "טלפון", value: d.phoneDisplay },
    ...(d.email ? [{ label: "דוא״ל", value: d.email }] : []),
    { label: "הסכמה לדיוור", value: d.consentMarketing ? "כן" : "לא" },
  ]);
  const projectUrl = d.projectId ? `${SITE_URL}/project/${d.projectId}` : null;
  const body = `
<p style="margin:0 0 14px;"><span style="display:inline-block;border:1px solid ${tierColor};color:${tierColor};border-radius:999px;padding:2px 12px;font-weight:700;font-size:14px;">ליד ${esc(d.tierLabel)} · ציון ${d.score}/100</span>${d.needsHuman ? ` <span style="display:inline-block;background:${C.ink};color:#fff;border-radius:999px;padding:2px 12px;font-weight:700;font-size:14px;">דורש שיחת נציג</span>` : ""}</p>
<p style="margin:0 0 6px;"><a href="tel:${esc(d.phoneE164)}" style="color:${C.amberDeep};font-weight:700;">התקשרו: ${esc(d.phoneDisplay)}</a>${d.email ? ` · <a href="mailto:${esc(d.email)}" style="color:${C.amberDeep};font-weight:700;">השיבו במייל</a>` : ""}</p>
<h2 style="font-size:17px;margin:20px 0 4px;">פרטי קשר</h2>
${contact}
${d.message ? `<h2 style="font-size:17px;margin:20px 0 4px;">הודעת הלקוח</h2><p style="margin:0 0 16px;white-space:pre-wrap;background:${C.paper};padding:12px 14px;border-radius:4px;">${esc(d.message)}</p>` : ""}
<h2 style="font-size:17px;margin:20px 0 4px;">סיכום למכירות — בלי לקרוא את כל השיחה</h2>
${d.specLines.length ? specTable(d.specLines) : `<p style="margin:0 0 16px;color:${C.steel};">לא צורף מפרט מהסטודיו.</p>`}
${projectUrl ? `<p style="margin:0 0 20px;">${button(projectUrl, "פתיחת הפרויקט וההדמיה")}</p>` : ""}
<h2 style="font-size:15px;margin:20px 0 4px;color:${C.steel};">למה הציון הזה</h2>
<ul style="margin:0 0 12px;padding-inline-start:20px;color:${C.steel};font-size:14px;">${d.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
${d.utm && Object.keys(d.utm).length ? `<p style="font-size:13px;color:${C.steel};margin:0;">מקור: ${esc(Object.entries(d.utm).map(([k, v]) => `${k}=${v}`).join(" · "))}</p>` : ""}
`;
  const text = [
    subject,
    `ציון ${d.score}/100 (${d.tierLabel})${d.needsHuman ? " — דורש שיחת נציג" : ""}`,
    `שם: ${d.name}${d.company ? ` · ${d.company}` : ""}`,
    `טלפון: ${d.phoneDisplay}`,
    d.email ? `דוא״ל: ${d.email}` : "",
    d.message ? `הודעה: ${d.message}` : "",
    ...d.specLines.map((l) => `${l.label}: ${l.value}`),
    projectUrl ? `פרויקט: ${projectUrl}` : "",
    `מזהה ליד: ${d.leadId}`,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    subject,
    text,
    html: layout({ preheader: `${d.name} · ${d.phoneDisplay} · ציון ${d.score}`, title: kindLabel, body, footerNote: `מזהה ליד: ${esc(d.leadId)} · ${esc(new Date(d.createdAt).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" }))}` }),
  };
}

const num = (n: unknown, max: number, digits = 1): string | null => {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n > max) return null;
  return String(Math.round(n * 10 ** digits) / 10 ** digits);
};

/** Safe fact lines for the customer copy: catalog product name and numbers only. */
export function customerFactLines(f: CustomerFacts | undefined): SummaryLine[] {
  if (!f) return [];
  const lines: SummaryLine[] = [];
  if (f.productName) lines.push({ label: "מוצר", value: f.productName });
  const w = num(f.widthCm, 100_000);
  const h = num(f.heightCm, 100_000);
  if (w && h) lines.push({ label: "מידות", value: `${w} × ${h} ס״מ` });
  const q = num(f.quantity, 100_000, 0);
  if (q) lines.push({ label: "כמות", value: q });
  return lines;
}

/** Fixed text (no link): where the customer finds their project. */
const PROJECT_IN_BROWSER = "את הפרויקט וההדמיה אפשר לפתוח שוב מהדפדפן שבו יצרתם אותם.";

/**
 * Confirmation to the customer (transactional; no marketing content).
 * S3: this goes to an address the SUBMITTER typed, so it must not be usable as a relay for attacker-written text —
 * fixed greeting and body, no name / message / notes / sign text / business type, only catalog + numeric facts.
 * N9: and NO link to the project page — that page shows the submitter's own text under Magarit's letterhead, and the
 * submitter may not own the inbox. The customer already has the project in their browser; the team email keeps it.
 */
export function customerSummaryEmail(d: LeadEmailData): { subject: string; html: string; text: string } {
  const subject = safeSubject(d.kind === "quote" ? "קיבלנו את בקשת הצעת המחיר שלכם — מאגרית מימד" : "קיבלנו את הפנייה שלכם — מאגרית מימד");
  const facts = customerFactLines(d.customerFacts);
  const received = d.kind === "quote" ? "בקשת הצעת המחיר שלכם הגיעה לצוות מאגרית." : "הפנייה שלכם הגיעה לצוות מאגרית.";
  const body = `
<p style="margin:0 0 14px;">שלום,</p>
<p style="margin:0 0 14px;">תודה שפניתם אלינו. ${received} נחזור אליכם בהקדם בטלפון שהשארתם.</p>
${facts.length ? `<h2 style="font-size:17px;margin:20px 0 4px;">פרטי הבקשה</h2>${specTable(facts)}` : ""}
${d.projectId ? `<p style="margin:0 0 20px;">${esc(PROJECT_IN_BROWSER)}</p>` : ""}
<h2 style="font-size:17px;margin:20px 0 4px;">מה קורה עכשיו</h2>
<ol style="margin:0 0 16px;padding-inline-start:20px;">
<li>איש צוות בודק את הבקשה${d.kind === "quote" ? ", המידות והקבצים" : ""}.</li>
<li>אם חסר מידע — נתקשר לברר${d.kind === "quote" ? "; לפעמים נציע מדידה במקום" : ""}.</li>
<li>${d.kind === "quote" ? "תקבלו הצעת מחיר מסודרת. לפני ייצור תישלח סקיצה לאישורכם." : "נחזור אליכם עם תשובה או הצעה להמשך."}</li>
</ol>
<p style="margin:0 0 8px;font-size:14px;color:${C.steel};">ההדמיה היא המחשה רעיונית בלבד. מחיר, זמני ייצור והתאמה הנדסית נקבעים רק בהצעת המחיר הרשמית.</p>
`;
  const text = [
    subject,
    `שלום, תודה שפניתם אלינו. ${received} נחזור אליכם בהקדם בטלפון שהשארתם.`,
    ...facts.map((l) => `${l.label}: ${l.value}`),
    d.projectId ? PROJECT_IN_BROWSER : "",
    "ההדמיה היא המחשה רעיונית בלבד. מחיר וזמני ייצור נקבעים בהצעת המחיר הרשמית.",
    "לא פניתם אלינו? אפשר להתעלם מהודעה זו.",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    subject,
    text,
    html: layout({
      preheader: "הפנייה התקבלה — נחזור אליכם בהקדם",
      title: d.kind === "quote" ? "בקשת הצעת המחיר התקבלה" : "הפנייה התקבלה",
      body,
      footerNote: "קיבלתם מייל זה כי מישהו השאיר את כתובתכם באתר מאגרית מימד. זהו מייל שירות חד-פעמי; לא פניתם אלינו? אפשר להתעלם מהודעה זו.",
    }),
  };
}
