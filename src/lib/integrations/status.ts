import "server-only";
import { envMode, type IntegrationMode } from "./types";

export interface IntegrationStatus {
  id: string;
  name: string;
  mode: IntegrationMode;
  /** env vars that switch it to LIVE (names only — never values) */
  env: string[];
  description: string;
  note?: string;
}

/** Single source for /admin/integrations and /api/health. Exposes NO secret values. */
export function integrationsStatus(): IntegrationStatus[] {
  return [
    { id: "llm", name: "יועץ AI (Anthropic Claude)", mode: envMode("ANTHROPIC_API_KEY"), env: ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"], description: "מתאם LLM לשיחה. ללא מפתח — מנוע כללים מקומי (תמיד זמין)." },
    { id: "email", name: "דוא״ל (Resend)", mode: envMode("RESEND_API_KEY"), env: ["RESEND_API_KEY", "EMAIL_FROM", "LEADS_EMAIL_TO"], description: "התראת ליד לצוות + סיכום ללקוח. MOCK: נשמר ב-outbox ולא נשלח." },
    { id: "whatsapp", name: "WhatsApp Business Cloud API", mode: envMode("WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"), env: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_NOTIFY_TO"], description: "התראת ליד חם לצוות בתבנית מאושרת. MOCK: outbox." },
    { id: "crm", name: "CRM Webhook", mode: envMode("CRM_WEBHOOK_URL"), env: ["CRM_WEBHOOK_URL", "CRM_WEBHOOK_SECRET"], description: "העברת ליד + ציון + סיכום מכירה ל-Make/Zapier/HubSpot. MOCK: outbox." },
    { id: "payments", name: "סליקה / תשלום אונליין", mode: "mock", env: [], description: "MOCK בלבד — אינו מחייב לעולם. דורש חוזה עם ספק סליקה וסקירת PCI.", note: "לא ניתן להפעלה ע״י משתנה סביבה בלבד (E10)" },
    { id: "esign", name: "חתימה אלקטרונית מאושרת", mode: "mock", env: [], description: "אישור עיצוב דיגיטלי מקומי (שם, זמן, גרסה, hash). חיבור DocuSign/Comsign — עתידי." },
    { id: "image-gen", name: "יצירת תמונות גנרטיבית", mode: envMode("IMAGE_API_KEY"), env: ["IMAGE_API_KEY"], description: "ממשק עתידי. ההדמיות מופקות במנוע מקומי מדויק-מידות." },
    { id: "transcription", name: "תמלול שרת (Whisper)", mode: envMode("TRANSCRIPTION_API_KEY"), env: ["TRANSCRIPTION_API_KEY"], description: "ממשק עתידי. כיום: תמלול חי בדפדפן (Web Speech API)." },
    { id: "ga4", name: "Google Analytics 4", mode: envMode("NEXT_PUBLIC_GA4_ID"), env: ["NEXT_PUBLIC_GA4_ID"], description: "נטען רק לאחר הסכמה לעוגיות אנליטיקה." },
    { id: "meta-pixel", name: "Meta Pixel", mode: envMode("NEXT_PUBLIC_META_PIXEL_ID"), env: ["NEXT_PUBLIC_META_PIXEL_ID"], description: "נטען רק לאחר הסכמה לעוגיות שיווק. ללא PII." },
    { id: "storage", name: "אחסון נתונים", mode: "mock", env: ["DATA_DIR"], description: "קובצי JSON מקומיים ב-.data (D-015). בייצור: DB מנוהל + אחסון אובייקטים פרטי." },
    { id: "rate-limit", name: "Rate limiting", mode: "mock", env: [], description: "בזיכרון התהליך. בייצור מרובה-מופעים: Redis/Upstash." },
  ];
}
