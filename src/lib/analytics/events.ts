/**
 * Event taxonomy (H1) — snake_case, object_action. Shared by the client tracker and /api/events validation.
 * Props are flat primitives; PII-like keys/values are stripped (see sanitizeProps).
 * Documented in docs/strategy (Measurement Plan, Agent G) — this list is the source of truth for code.
 */
export const ANALYTICS_EVENTS = [
  "page_view",
  "cta_clicked",
  "chat_started",
  "message_sent",
  "voice_used",
  "file_uploaded",
  "upload_failed",
  "block_answered",
  "suggestion_clicked",
  "visualization_generated",
  "visualization_viewed",
  "variant_selected",
  "day_night_toggled",
  "spec_completed",
  "summary_viewed",
  "project_saved",
  "project_shared",
  "project_deleted",
  "design_approved",
  "quote_form_viewed",
  "quote_requested",
  "lead_submitted",
  "lead_failed",
  "contact_form_viewed",
  "contact_submitted",
  "handoff_clicked",
  "phone_clicked",
  "email_clicked",
  "whatsapp_clicked",
  "catalog_viewed",
  "product_viewed",
  "guide_viewed",
  "faq_opened",
  "consent_updated",
  "chat_abandoned",
  "error_shown",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];
export type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

const EVENT_SET = new Set<string>(ANALYTICS_EVENTS);
export function isAnalyticsEvent(name: string): name is AnalyticsEventName {
  return EVENT_SET.has(name);
}

/** Keys that may carry personal data — never sent anywhere. */
const PII_KEY = /(name|phone|tel|mail|address|street|city|text|message|content|note|comment|query|search|transcript|ip|token|password|card|id_number|teudat|company)/i;
const ALLOWED_ID_KEYS = new Set(["project_id_hash", "block_id", "product_id", "category_id", "variant", "step"]);
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE_RE = /(?:\+?972|0)[-\s]?\d(?:[-\s]?\d){7,9}/;
const LONG_DIGITS = /\d{7,}/;

/** Strip PII-like keys and values; cap counts and lengths. Returns a new flat object. */
export function sanitizeProps(props?: AnalyticsProps): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!props) return out;
  let n = 0;
  for (const [rawKey, v] of Object.entries(props)) {
    if (n >= 15) break;
    const key = rawKey.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40);
    if (!key || (PII_KEY.test(key) && !ALLOWED_ID_KEYS.has(key))) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === "number") {
      if (Number.isFinite(v)) out[key] = Math.round(v * 1000) / 1000;
    } else if (typeof v === "boolean") out[key] = v;
    else {
      const s = String(v).slice(0, 80);
      if (EMAIL_RE.test(s) || PHONE_RE.test(s) || LONG_DIGITS.test(s)) continue;
      out[key] = s;
    }
    n++;
  }
  return out;
}
