/**
 * ════════════════════════════════════════════════════════════════════
 *  MAGARIT STUDIO — CHAT PROTOCOL CONTRACT  (shared by engine / UI / visualizer / backend)
 *  שינוי בקובץ זה מחייב תיאום (ראו PROGRESS.md › Ownership). הרחבה בטוחה = הוספת שדות אופציונליים.
 * ════════════════════════════════════════════════════════════════════
 */

export type Journey = "store-sign" | "banner" | "parking" | "window-decal" | "general";
export type OrderRoute = "online" | "hybrid" | "measure";
export type Stage =
  | "discover" // הבנת הצורך
  | "spec" // שאלות מפרט
  | "design" // קבצים ועיצוב
  | "visualize" // הדמיה ושינויים
  | "summary" // סיכום פרויקט
  | "quote-requested"; // בקשת הצעת מחיר נשלחה

export type AttachmentKind = "storefront-photo" | "site-photo" | "logo" | "brand-book" | "design-file" | "voice-note" | "other";

export interface Attachment {
  id: string;
  kind: AttachmentKind;
  name: string;
  mime: string;
  size: number;
  /** same-origin URL served by /api/uploads/[id] */
  url: string;
  /** pixel size for images, when known */
  width?: number;
  height?: number;
  /** warnings from server-side checks, e.g. "רזולוציה נמוכה להדפסה" */
  warnings?: string[];
  /** transcript for voice notes */
  transcript?: string;
}

export type SignStyle =
  | "channel-letters" // אותיות תלת-ממד מוארות חזית
  | "halo-letters" // אותיות עם תאורה אחורית (Halo)
  | "flat-letters" // אותיות תלת-ממד לא מוארות / CNC
  | "lightbox" // ארגז מואר
  | "panel" // לוח פח / אלוקובונד מודפס
  | "banner" // שמשונית
  | "glass-spacers" // שלט זכוכית/פרספקס עם ספייסרים
  | "neon-flex" // ניאון LED גמיש
  | "parking-sign" // שלט חניון / הכוונה
  | "window-decal"; // מדבקות לחלון ראווה / ויטרינה

/** Window / storefront glass decal kinds (מדבקות לחלון ראווה) */
export type DecalType =
  | "cut-vinyl" // חיתוך ויניל — אותיות וצורות בלי רקע
  | "full-print" // הדפסה מלאה — גרפיקה צבעונית על כל השטח
  | "frosted" // ויניל חלבי (אמרקי / דמוי חול)
  | "perforated"; // ויניל מחורר (One Way Vision)
/** which face of the glass the decal is applied to */
export type DecalSide = "inside" | "outside";

export type LightingMode = "none" | "front" | "halo" | "internal";
export type Arrow = "none" | "left" | "right" | "up" | "down" | "up-left" | "up-right";

export interface ProjectSpec {
  id: string; // client-generated nanoid, stable for the session
  createdAt: string; // ISO
  updatedAt: string; // ISO
  journey: Journey;
  stage: Stage;
  productId?: number; // catalog product id
  productName?: string;
  categoryId?: number;
  orderRoute?: OrderRoute;
  style?: SignStyle;
  /** what is written on the sign */
  text?: string;
  subtext?: string;
  arrow?: Arrow;
  widthCm?: number;
  heightCm?: number;
  quantity?: number;
  material?: string; // e.g. "אלוקובונד 3 מ״מ"
  lighting?: LightingMode;
  colorTemperatureK?: 3000 | 4000 | 6500;
  colors?: { foreground: string; background: string; accent?: string };
  /**
   * Window decal details (journey "window-decal"). widthCm × heightCm = the decal area on ONE pane, quantity = number of
   * panes / windows with the same decal. plain = frosted film with no clear-cut lettering (a privacy field only).
   */
  decal?: { type?: DecalType; side?: DecalSide; plain?: boolean };
  environment?: "indoor" | "outdoor";
  finishing?: { grommets?: boolean; hem?: boolean; reflective?: boolean; mountingHoles?: boolean; doubleSided?: boolean };
  installation?: {
    needed?: boolean; // true = מתקין של מאגרית, false = התקנה עצמית / משלוח
    surface?: string; // גבס/בלוק/זכוכית/אבן/גדר/עמוד
    heightM?: number;
    city?: string;
    electricityPoint?: boolean;
  };
  design?: {
    hasPrintReadyFile?: boolean;
    needsDesign?: boolean;
    hasBrandBook?: boolean;
    websiteUrl?: string;
    notes?: string;
    /**
     * The sign face is the customer's logo only, no text ("רק הלוגו" in the text question). UI: render the logo scaled to
     * the sign face instead of a text placeholder. Cleared (false) as soon as the customer gives sign text.
     */
    logoOnly?: boolean;
  };
  businessType?: string; // תחום העסק
  branches?: number; // מספר סניפים (רשתות)
  urgency?: "regular" | "urgent";
  attachments: Attachment[];
  /** chosen visual variant index (0..n) from the visualizer */
  variant?: number;
  /** last rendered visualization snapshot (PNG data URL or /api/uploads url) */
  visualizationUrl?: string;
  notes?: string;
  /** fields still required before a quote request, computed by the engine (Hebrew labels) */
  missing?: string[];
  /** true when engine decided a human expert must review (complex / out of scope / conflicting) */
  needsHuman?: boolean;
  humanReason?: string;
  /**
   * Opaque conversation memory of the stateless engine (Agent A). UI: round-trip untouched, do not render.
   * lastAsked = slot keys asked in the previous turn; shown = one-time blocks already shown (recommendations, visualization…);
   * deferred = slots the user skipped; answered = recommendations accepted/declined; segment = detected customer segment (NG §10).
   */
  engineState?: {
    lastAsked?: string[];
    shown?: string[];
    deferred?: string[];
    /** recommendations the user actually answered ("<rec-id>:accepted" | "<rec-id>:declined") — `shown` only means offered */
    answered?: string[];
    segment?: "small-business" | "chain" | "procurement" | "designer";
    turns?: number;
  };
}

/* ─────────────────────────────  GENERATIVE UI BLOCKS  ───────────────────────────── */

export interface ChoiceOption {
  id: string;
  label: string;
  description?: string;
  /** visual hint for the card illustration (rendered by UI, no external images) */
  visual?: SignStyle | "material" | "color" | "install" | "upload" | "unknown";
  /** value applied to the project when selected (merged by the engine on the next turn) */
  patch?: Partial<ProjectSpec>;
  /** recommended badge */
  recommended?: boolean;
  /** swatch for colors/materials */
  swatch?: string;
}

export type UIBlock =
  | { type: "choices"; id: string; title: string; options: ChoiceOption[]; multi?: boolean; layout?: "cards" | "chips" }
  | { type: "material-picker"; id: string; title: string; options: (ChoiceOption & { pros?: string[]; cons?: string[] })[] }
  | {
      type: "dimensions";
      id: string;
      title: string;
      widthCm?: number;
      heightCm?: number;
      minCm?: number;
      maxCm?: number;
      presets?: { label: string; widthCm: number; heightCm: number }[];
      hint?: string;
    }
  | {
      type: "quantity";
      id: string;
      title: string;
      value?: number;
      presets?: number[];
      /** what is counted, e.g. { one: "זגוגית אחת", many: "זגוגיות" } — default יחידה אחת / יחידות */
      unit?: { one: string; many: string };
    }
  | { type: "text-content"; id: string; title: string; text?: string; allowArrow?: boolean; arrow?: Arrow; placeholder?: string }
  | { type: "color-picker"; id: string; title: string; palette: { name: string; value: string }[]; foreground?: string; background?: string }
  | { type: "upload-request"; id: string; title: string; kinds: AttachmentKind[]; hint?: string; optional?: boolean }
  | { type: "visualization"; id: string; title?: string; caption?: string }
  | { type: "variants"; id: string; title: string; count: number }
  | {
      type: "recommendation";
      id: string;
      title: string;
      body: string;
      accept: { label: string; patch: Partial<ProjectSpec> };
      decline?: { label: string };
    }
  | { type: "comparison"; id: string; title: string; columns: string[]; rows: { label: string; values: string[] }[] }
  | { type: "summary"; id: string; title: string }
  | { type: "quote-form"; id: string; title: string; note?: string }
  | { type: "handoff"; id: string; title: string; reason?: string }
  | { type: "notice"; id: string; tone: "info" | "warning" | "success"; text: string };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  ui?: UIBlock[];
  /** attachments sent with a user message */
  attachments?: Attachment[];
  createdAt: string;
}

/** A structured action the UI sends instead of free text (choice click, dimension submit…) */
export interface UserAction {
  blockId: string;
  type: "choose" | "submit" | "skip" | "decline";
  optionId?: string;
  patch?: Partial<ProjectSpec>;
  /** human-readable echo shown in the transcript, e.g. "100 × 100 ס״מ" */
  label?: string;
}

export interface ChatRequest {
  sessionId: string;
  project: ProjectSpec;
  /** full visible history (engine is stateless; server may truncate) */
  history: ChatMessage[];
  /** the new user turn: free text and/or a structured action */
  message?: { text?: string; attachments?: Attachment[] };
  action?: UserAction;
}

export interface ChatResponse {
  messages: ChatMessage[]; // new assistant message(s)
  project: ProjectSpec; // updated project
  suggestions?: string[]; // quick replies shown under the composer
  engine: { mode: "local-rules" | "llm"; model?: string; latencyMs: number; fallbackReason?: string };
}

export function emptyProject(id: string, now = new Date().toISOString()): ProjectSpec {
  return { id, createdAt: now, updatedAt: now, journey: "general", stage: "discover", attachments: [] };
}

/** Starter prompts under the hero composer (brief §8) */
export const STARTER_PROMPTS = [
  "אני צריך שלט לחנות",
  "אני רוצה להזמין שמשונית",
  "אני צריך שלטים לחניון",
  "אני רוצה לראות הדמיה",
  "אני רוצה לקבל הצעת מחיר",
  "אני לא יודע איזה שלט מתאים לי",
] as const;
