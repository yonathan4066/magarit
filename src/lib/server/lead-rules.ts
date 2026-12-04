/**
 * Lead validation, qualification/scoring and the Hebrew sales summary (H5).
 * Pure (no I/O) → unit tested in tests/unit/platform-leads.test.ts.
 */
import { z } from "zod";
import type { ProjectSpec } from "@/lib/agent/types";
import { displayIsraeliPhone, normalizeIsraeliPhone } from "@/components/forms/phone";

/* ─────────────── Phone / email ─────────────── */

export { normalizeIsraeliPhone, displayIsraeliPhone };

/**
 * Control characters, plus the bidi embedding/override/isolate controls (U+202A–U+202E, U+2066–U+2069) that can
 * reverse text in admin and email ("Trojan Source"-style spoofing). LRM/RLM (U+200E/U+200F) stay allowed — Hebrew
 * text legitimately uses them. CR/LF are allowed only in multi-line fields (see singleLine).
 */
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const noControl = (s: string) => !CONTROL_RE.test(s);
/** Single-line fields (name, company, phone, email) end up in email subjects / headers: no line breaks at all. */
const singleLine = (s: string) => !/[\r\n\u0085\u2028\u2029]/.test(s);
const stripControls = (s: string) => s.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, "");
const BAD_CHARS = "תווים לא חוקיים";

/* ─────────────── Input schema ─────────────── */

export const leadInputSchema = z
  .object({
    kind: z.enum(["contact", "quote"]),
    name: z.string().trim().min(2, "נא להזין שם (לפחות 2 תווים)").max(80, "השם ארוך מדי").refine(noControl, BAD_CHARS).refine(singleLine, "השם צריך להיות בשורה אחת").refine((s) => !/[<>]/.test(s), "תווים לא חוקיים בשם"),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((s) => singleLine(s) && noControl(s) && normalizeIsraeliPhone(s) !== null, "מספר טלפון ישראלי לא תקין (לדוגמה 050-1234567)"),
    email: z.union([z.literal(""), z.email("כתובת דוא״ל לא תקינה").max(254).refine((s) => singleLine(s) && noControl(s), "כתובת דוא״ל לא תקינה")]).optional(),
    company: z.string().trim().max(120, "שם החברה ארוך מדי").refine(noControl, BAD_CHARS).refine(singleLine, "שם החברה צריך להיות בשורה אחת").optional(),
    message: z.string().trim().max(2000, "ההודעה ארוכה מדי (עד 2000 תווים)").refine(noControl, "תווים לא חוקיים בהודעה").optional(),
    projectId: z.string().regex(/^[A-Za-z0-9_-]{10,40}$/).optional(),
    consentMarketing: z.boolean().optional().default(false),
    utm: z
      .record(z.string().regex(/^[a-z0-9_]{1,40}$/), z.string().max(200).transform(stripControls))
      .optional()
      .refine((r) => !r || Object.keys(r).length <= 12, "יותר מדי פרמטרי מעקב"),
    /** honeypot — must stay empty */
    website: z.string().max(200).optional(),
    /** ms epoch when the form was first rendered (min fill time). REQUIRED: LeadForm always sends it (S3). */
    startedAt: z.number({ error: "הטופס לא נטען כראוי — רעננו את הדף ונסו שוב." }).int().nonnegative(),
    /** client idempotency key — a retry after a failed delivery reuses the same lead */
    requestId: z.string().regex(/^[A-Za-z0-9_-]{10,40}$/).optional(),
    /** page the form was submitted from (path only) */
    page: z.string().max(200).regex(/^\/[^\s]*$/).optional(),
  })
  .superRefine((v, ctx) => {
    // email is optional for quotes too (UX #14): the phone is the contact; an email only adds a copy of the summary
    if (v.kind === "contact" && !v.message && !v.projectId) ctx.addIssue({ code: "custom", path: ["message"], message: "ספרו לנו בקצרה במה נוכל לעזור" });
  });

export type LeadInput = z.infer<typeof leadInputSchema>;

/** Anti-spam verdict: honeypot filled or submitted faster than a human could. */
export const MIN_FILL_MS = 2500;
export function spamVerdict(input: { website?: string; startedAt?: number }, now = Date.now()): "ok" | "honeypot" | "too-fast" {
  if (input.website && input.website.trim() !== "") return "honeypot";
  if (typeof input.startedAt === "number" && input.startedAt <= now && now - input.startedAt < 24 * 3600_000 && now - input.startedAt < MIN_FILL_MS) return "too-fast";
  return "ok";
}

/* ─────────────── Scoring ─────────────── */

export type LeadTier = "hot" | "warm" | "cold";
export interface LeadScore {
  score: number;
  tier: LeadTier;
  needsHuman: boolean;
  reasons: string[];
}

export function scoreLead(input: Pick<LeadInput, "kind" | "company" | "message">, project?: ProjectSpec | null): LeadScore {
  let score = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => {
    score += n;
    reasons.push(`${n > 0 ? "+" : ""}${n} ${why}`);
  };
  if (input.kind === "quote") add(10, "בקשת הצעת מחיר");
  if (input.company) add(5, "פנייה עסקית (שם חברה)");
  if ((input.message?.length ?? 0) > 40) add(5, "תיאור מפורט בהודעה");

  let needsHuman = false;
  const humanWhy: string[] = [];
  if (project) {
    add(20, "קיים מפרט פרויקט מהסטודיו");
    const filled = [project.text, project.widthCm && project.heightCm, project.style || project.productId, project.quantity].filter(Boolean).length;
    if (filled) add(filled * 5, `שלמות מפרט (${filled}/4)`);
    const q = project.quantity ?? 0;
    if (q >= 20) add(15, `כמות גדולה (${q})`);
    else if (q >= 5) add(10, `כמות (${q})`);
    const b = project.branches ?? 0;
    if (b >= 10) add(25, `רשת — ${b} סניפים`);
    else if (b >= 2) add(15, `${b} סניפים`);
    if (project.orderRoute === "measure") add(10, "מסלול מדידה והתקנה");
    if (project.installation?.needed) add(5, "נדרשת התקנה");
    const att = project.attachments?.length ?? 0;
    if (att) add(Math.min(att, 3) * 5, `${att} קבצים מצורפים`);
    if (project.urgency === "urgent") add(10, "דחוף");
    if (project.needsHuman) humanWhy.push(project.humanReason || "המנוע סימן צורך בבדיקת מומחה");
    if (b >= 2) humanWhy.push("פרויקט רב-סניפי");
    if (project.orderRoute === "measure") humanWhy.push("נדרשת מדידה באתר");
    if (q >= 20) humanWhy.push("כמות גדולה");
    if (project.urgency === "urgent") humanWhy.push("דחוף");
    if ((project.missing?.length ?? 0) > 3) humanWhy.push("מפרט חסר — נדרשת שיחת בירור");
  } else if (input.kind === "quote") {
    humanWhy.push("בקשת הצעה ללא מפרט — נדרשת שיחת אפיון");
  }
  needsHuman = humanWhy.length > 0;
  score = Math.max(0, Math.min(100, score));
  const tier: LeadTier = score >= 60 ? "hot" : score >= 35 ? "warm" : "cold";
  if (needsHuman) reasons.push(`נציג: ${humanWhy.join(" · ")}`);
  return { score, tier, needsHuman, reasons };
}

export const TIER_LABEL: Record<LeadTier, string> = { hot: "חם", warm: "פושר", cold: "קר" };

/* ─────────────── Sales summary ─────────────── */

const JOURNEY: Record<string, string> = { "store-sign": "שלט לחנות / לעסק", banner: "שמשונית (באנר)", parking: "שילוט חניון / הכוונה", "window-decal": "מדבקות לחלון ראווה / ויטרינה", general: "כללי" };
const STYLE: Record<string, string> = {
  "channel-letters": "אותיות תלת־ממד מוארות חזית",
  "halo-letters": "אותיות תלת־ממד עם תאורה אחורית (Halo)",
  "flat-letters": "אותיות תלת־ממד לא מוארות / CNC",
  lightbox: "ארגז מואר",
  panel: "לוח פח / אלוקובונד מודפס",
  banner: "שמשונית",
  "glass-spacers": "שלט זכוכית/פרספקס עם ספייסרים",
  "neon-flex": "ניאון LED גמיש",
  "parking-sign": "שלט חניון / הכוונה",
  "window-decal": "מדבקה לחלון ראווה",
};
const DECAL_TYPE: Record<string, string> = {
  "cut-vinyl": "חיתוך ויניל",
  "full-print": "הדפסה מלאה",
  frosted: "ויניל חלבי (אמרקי)",
  perforated: "ויניל מחורר (One Way Vision)",
};
const DECAL_SIDE: Record<string, string> = { inside: "מבפנים (מצד פנים של הזכוכית)", outside: "מבחוץ (מצד הרחוב)" };
const LIGHTING: Record<string, string> = { none: "ללא תאורה", front: "תאורה חזיתית", halo: "תאורה אחורית (Halo)", internal: "תאורה פנימית" };
const ROUTE: Record<string, string> = { online: "אונליין + משלוח", hybrid: "היברידי (קבצים + התקנה)", measure: "מדידה והתקנה ע״י מאגרית" };
const KIND_LABEL: Record<string, string> = { "storefront-photo": "תמונת חזית", "site-photo": "תמונת אתר", logo: "לוגו", "brand-book": "ספר מותג", "design-file": "קובץ עיצוב", "voice-note": "הקלטה קולית", other: "קובץ" };

export interface SummaryLine {
  label: string;
  value: string;
}

/** Spec lines for the salesperson / customer ("no need to read the whole chat"). Only facts present in the spec. */
export function projectSummaryLines(p: ProjectSpec): SummaryLine[] {
  const L: SummaryLine[] = [];
  const push = (label: string, value: unknown) => {
    if (value === undefined || value === null || value === "" || value === false) return;
    L.push({ label, value: String(value) });
  };
  push("סוג פרויקט", JOURNEY[p.journey] ?? p.journey);
  push("מוצר", p.productName);
  const decal = p.journey === "window-decal" || p.style === "window-decal";
  if (decal) {
    // a window film: the film, the pane size × number of panes and the side — no lighting, no environment
    const t = p.decal?.type;
    push("סוג המדבקה", t ? DECAL_TYPE[t] + (t === "frosted" && p.decal?.plain ? " · חלק, בלי כיתוב" : "") : undefined);
    push("כיתוב על המדבקה", p.text ? `«${p.text}»` : undefined);
    push("מידות הזגוגית", p.widthCm && p.heightCm ? `${p.widthCm} × ${p.heightCm} ס״מ` : undefined);
    push("מספר זגוגיות", p.quantity);
    push("צד ההדבקה", p.decal?.side ? DECAL_SIDE[p.decal.side] : undefined);
    push("צבע הוויניל", t === "cut-vinyl" && p.colors?.foreground ? p.colors.foreground : undefined);
  } else {
    push("סגנון", p.style ? STYLE[p.style] : undefined);
    push("טקסט על השלט", p.text ? `«${p.text}»${p.subtext ? ` / «${p.subtext}»` : ""}` : undefined);
    push("מידות", p.widthCm && p.heightCm ? `${p.widthCm} × ${p.heightCm} ס״מ` : undefined);
    push("כמות", p.quantity);
    push("חומר", p.material);
    push("תאורה", p.lighting ? LIGHTING[p.lighting] + (p.colorTemperatureK ? ` · ${p.colorTemperatureK}K` : "") : undefined);
    push("צבעים", p.colors ? `רקע ${p.colors.background} · טקסט ${p.colors.foreground}${p.colors.accent ? ` · הדגשה ${p.colors.accent}` : ""}` : undefined);
    push("סביבה", p.environment === "outdoor" ? "חוץ" : p.environment === "indoor" ? "פנים" : undefined);
  }
  if (p.arrow && p.arrow !== "none") push("חץ", p.arrow);
  const fin = p.finishing;
  if (fin) {
    const f = [fin.grommets && "טבעות", fin.hem && "תפירת שוליים", fin.reflective && "מחזיר אור", fin.mountingHoles && "חורי תלייה", fin.doubleSided && "דו-צדדי"].filter(Boolean);
    if (f.length) push("גימור", f.join(", "));
  }
  const inst = p.installation;
  if (inst) {
    if (decal) {
      if (inst.needed === false) push("הדבקה", "הדבקה עצמית / משלוח");
      else if (inst.needed)
        push("הדבקה", ["הדבקה ע״י מאגרית", inst.heightM !== undefined && (inst.heightM > 2.5 ? "קומה ראשונה ומעלה" : "קומת קרקע"), inst.city && `עיר: ${inst.city}`].filter(Boolean).join(" · "));
    } else if (inst.needed === false) push("התקנה", "התקנה עצמית / משלוח");
    else if (inst.needed) {
      const parts = ["נדרשת התקנה", inst.surface && `משטח: ${inst.surface}`, inst.heightM && `גובה: ${inst.heightM} מ׳`, inst.city && `עיר: ${inst.city}`, inst.electricityPoint !== undefined && (inst.electricityPoint ? "יש נקודת חשמל" : "אין נקודת חשמל")].filter(Boolean);
      push("התקנה", parts.join(" · "));
    }
  }
  const d = p.design;
  if (d) {
    const parts = [d.hasPrintReadyFile && "יש קובץ מוכן לדפוס", d.needsDesign && "צריך עיצוב", d.hasBrandBook && "יש ספר מותג", d.websiteUrl && `אתר: ${d.websiteUrl}`, d.notes].filter(Boolean);
    if (parts.length) push("עיצוב", parts.join(" · "));
  }
  push("מסלול הזמנה", p.orderRoute ? ROUTE[p.orderRoute] : undefined);
  push("תחום העסק", p.businessType);
  push("סניפים", p.branches);
  push("דחיפות", p.urgency === "urgent" ? "דחוף" : undefined);
  if (p.attachments?.length) {
    push("קבצים מצורפים", p.attachments.map((a) => `${KIND_LABEL[a.kind] ?? "קובץ"}${a.warnings?.length ? " ⚠" : ""}`).join(", "));
  }
  push("הערות", p.notes);
  if (p.missing?.length) push("חסר להצעה", p.missing.join(", "));
  if (p.needsHuman) push("דורש מומחה", p.humanReason || "כן");
  return L;
}

export function salesSummary(input: Pick<LeadInput, "kind" | "name" | "company" | "message">, phoneE164: string, email: string | undefined, project: ProjectSpec | null | undefined, sc: LeadScore): string {
  const lines: string[] = [];
  lines.push(`${input.kind === "quote" ? "בקשת הצעת מחיר" : "פנייה מטופס צור קשר"} · ציון ${sc.score} (${TIER_LABEL[sc.tier]})${sc.needsHuman ? " · דורש שיחת נציג" : ""}`);
  lines.push(`לקוח: ${input.name}${input.company ? ` · ${input.company}` : ""} · ${displayIsraeliPhone(phoneE164)}${email ? ` · ${email}` : ""}`);
  if (project) for (const l of projectSummaryLines(project)) lines.push(`${l.label}: ${l.value}`);
  else lines.push("אין מפרט פרויקט מהסטודיו.");
  if (input.message) lines.push(`הודעת הלקוח: ${input.message}`);
  return lines.join("\n");
}
