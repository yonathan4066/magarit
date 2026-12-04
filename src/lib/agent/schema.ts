/**
 * zod schemas mirroring the chat contract in ./types.ts.
 * Used by: /api/chat request validation, LLM tool-input validation (update_project / show_ui).
 * Server-safe and dependency-light (zod only).
 */
import { z } from "zod";
import { NUMERIC_ISOLATE_SRC } from "./bidi";

/**
 * Unsafe characters stripped from every string field (security review S7):
 * C0 controls (except TAB/LF/CR, handled below), DEL, C1 controls, and the bidi embedding/override/isolate controls
 * U+202A–U+202E and U+2066–U+2069 ("Trojan Source"-style spoofing). LRM/RLM (U+200E/U+200F) are kept — legit in Hebrew.
 */
const UNSAFE_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

/** the engine's own numeric LTR isolate ("400 × 80" wrapped in LRI…PDI, review round 2 M5) — or one unsafe character */
const UNSAFE_OR_NUMERIC_ISOLATE = new RegExp(`${NUMERIC_ISOLATE_SRC}|${UNSAFE_CHARS.source}`, "g");

/**
 * Strip control and bidi-override characters. Single-line (default): CR/LF/TAB become spaces. Multi-line: CRLF → LF.
 * `keepNumericIsolates` (chat message text only — history and saved transcripts): a balanced LRI…PDI pair around digits
 * and separators survives, so the engine's width-first "W × H" keeps its order. It cannot reorder letters. Spec fields never
 * keep it (they reach the lead API, which rejects any bidi control).
 */
export function stripUnsafeChars(s: string, multiline = false, keepNumericIsolates = false): string {
  const n = s.replace(/\r\n?/g, "\n");
  const t = keepNumericIsolates ? n.replace(UNSAFE_OR_NUMERIC_ISOLATE, (m) => (m.length > 1 ? m : "")) : n.replace(UNSAFE_CHARS, "");
  return multiline ? t : t.replace(/[\n\t]/g, " ");
}

/** single-line string field: unsafe characters stripped (friendlier than rejecting chat input), then length-capped */
const str = (max: number) => z.string().overwrite((v) => stripUnsafeChars(v)).max(max);
/** multi-line string field (chat text, notes, transcripts): keeps line breaks, strips everything else unsafe */
const text = (max: number) => z.string().overwrite((v) => stripUnsafeChars(v, true)).max(max);
/** chat message text (history / transcript): multi-line, and the engine's numeric LTR isolates survive */
const chatText = (max: number) => z.string().overwrite((v) => stripUnsafeChars(v, true, true)).max(max);

/** Colours are rendered into inline CSS — hex only (security review S4: "#b00;position:fixed" must never validate). */
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const hex = z.string().regex(HEX_COLOR_RE);

/** Named colours the engine / LLM may use → hex (same palette as the colour-picker block). */
export const NAMED_COLORS: Record<string, string> = {
  לבן: "#FFFFFF", white: "#FFFFFF",
  שחור: "#111111", black: "#111111",
  אדום: "#D62828", red: "#D62828",
  כחול: "#1D4ED8", blue: "#1D4ED8",
  צהוב: "#FACC15", yellow: "#FACC15",
  ירוק: "#15803D", green: "#15803D",
  כתום: "#EA580C", orange: "#EA580C",
  אפור: "#6B7280", gray: "#6B7280", grey: "#6B7280",
};

/** Map a colour value to hex when it is a known name; returns undefined for anything that is not hex after mapping. */
export function toHexColor(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (HEX_COLOR_RE.test(t)) return t;
  return NAMED_COLORS[t.toLowerCase()];
}

/**
 * Before validating an untrusted spec patch (client action / LLM tool input): map named colours to hex and drop a
 * `colors` object that still is not hex-only, so one bad colour does not discard the rest of an otherwise valid patch.
 */
export function coerceColors<T>(raw: T): T {
  if (!raw || typeof raw !== "object" || !("colors" in raw)) return raw;
  const { colors, ...rest } = raw as Record<string, unknown>;
  if (!colors || typeof colors !== "object") return rest as T;
  const c = colors as Record<string, unknown>;
  const foreground = toHexColor(c.foreground);
  const background = toHexColor(c.background);
  const accent = c.accent === undefined ? undefined : toHexColor(c.accent);
  if (!foreground || !background || (c.accent !== undefined && !accent)) return rest as T;
  return { ...rest, colors: { foreground, background, ...(accent ? { accent } : {}) } } as T;
}

export const journeySchema = z.enum(["store-sign", "banner", "parking", "window-decal", "general"]);
export const stageSchema = z.enum(["discover", "spec", "design", "visualize", "summary", "quote-requested"]);
export const orderRouteSchema = z.enum(["online", "hybrid", "measure"]);
export const signStyleSchema = z.enum([
  "channel-letters",
  "halo-letters",
  "flat-letters",
  "lightbox",
  "panel",
  "banner",
  "glass-spacers",
  "neon-flex",
  "parking-sign",
  "window-decal",
]);
export const decalTypeSchema = z.enum(["cut-vinyl", "full-print", "frosted", "perforated"]);
export const decalSideSchema = z.enum(["inside", "outside"]);
export const lightingSchema = z.enum(["none", "front", "halo", "internal"]);
export const arrowSchema = z.enum(["none", "left", "right", "up", "down", "up-left", "up-right"]);
export const attachmentKindSchema = z.enum(["storefront-photo", "site-photo", "logo", "brand-book", "design-file", "voice-note", "other"]);

export const attachmentSchema = z.object({
  id: str(80),
  kind: attachmentKindSchema,
  name: str(300),
  mime: str(120),
  size: z.number().int().nonnegative().max(200_000_000),
  url: str(500),
  width: z.number().int().positive().max(100_000).optional(),
  height: z.number().int().positive().max(100_000).optional(),
  warnings: z.array(str(300)).max(10).optional(),
  transcript: text(5000).optional(),
});

const cm = z.number().positive().max(100_000);

/** Editable spec fields — shared by request validation and the LLM `update_project` tool. No price fields exist. */
export const specPatchSchema = z.object({
  journey: journeySchema.optional(),
  productId: z.number().int().positive().max(10_000).optional(),
  style: signStyleSchema.optional(),
  text: str(300).optional(),
  subtext: str(300).optional(),
  arrow: arrowSchema.optional(),
  widthCm: cm.optional(),
  heightCm: cm.optional(),
  quantity: z.number().int().positive().max(100_000).optional(),
  material: str(120).optional(),
  lighting: lightingSchema.optional(),
  colorTemperatureK: z.union([z.literal(3000), z.literal(4000), z.literal(6500)]).optional(),
  colors: z.object({ foreground: hex, background: hex, accent: hex.optional() }).optional(),
  /** window decal details (journey "window-decal") */
  decal: z.object({ type: decalTypeSchema.optional(), side: decalSideSchema.optional(), plain: z.boolean().optional() }).optional(),
  environment: z.enum(["indoor", "outdoor"]).optional(),
  finishing: z
    .object({
      grommets: z.boolean().optional(),
      hem: z.boolean().optional(),
      reflective: z.boolean().optional(),
      mountingHoles: z.boolean().optional(),
      doubleSided: z.boolean().optional(),
    })
    .optional(),
  installation: z
    .object({
      needed: z.boolean().optional(),
      surface: str(80).optional(),
      heightM: z.number().nonnegative().max(500).optional(),
      city: str(80).optional(),
      electricityPoint: z.boolean().optional(),
    })
    .optional(),
  design: z
    .object({
      hasPrintReadyFile: z.boolean().optional(),
      needsDesign: z.boolean().optional(),
      hasBrandBook: z.boolean().optional(),
      websiteUrl: str(300).optional(),
      notes: text(1000).optional(),
      /** the sign face is the customer's logo only, no text (review round 2 M3) */
      logoOnly: z.boolean().optional(),
    })
    .optional(),
  businessType: str(120).optional(),
  branches: z.number().int().positive().max(10_000).optional(),
  urgency: z.enum(["regular", "urgent"]).optional(),
  notes: text(2000).optional(),
});
export type SpecPatch = z.infer<typeof specPatchSchema>;

export const projectSchema = specPatchSchema.extend({
  id: str(80).min(1),
  createdAt: str(40),
  updatedAt: str(40),
  journey: journeySchema,
  stage: stageSchema,
  productName: str(300).optional(),
  categoryId: z.number().int().optional(),
  orderRoute: orderRouteSchema.optional(),
  attachments: z.array(attachmentSchema).max(30),
  variant: z.number().int().min(0).max(50).optional(),
  visualizationUrl: str(3_000_000).optional(),
  missing: z.array(str(120)).max(40).optional(),
  needsHuman: z.boolean().optional(),
  humanReason: str(500).optional(),
  engineState: z
    .object({
      lastAsked: z.array(str(60)).max(10).optional(),
      shown: z.array(str(60)).max(60).optional(),
      deferred: z.array(str(60)).max(30).optional(),
      answered: z.array(str(80)).max(30).optional(),
      segment: z.enum(["small-business", "chain", "procurement", "designer"]).optional(),
      turns: z.number().int().nonnegative().max(100_000).optional(),
    })
    .optional(),
});

/* ── UI blocks (validated when produced by an LLM) ── */
const visualSchema = z.union([signStyleSchema, z.enum(["material", "color", "install", "upload", "unknown"])]);
export const choiceOptionSchema = z.object({
  id: str(60),
  label: str(120),
  description: str(300).optional(),
  visual: visualSchema.optional(),
  patch: specPatchSchema.partial().optional(),
  recommended: z.boolean().optional(),
  swatch: hex.optional(),
});

export const uiBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("choices"), id: str(60), title: str(200), options: z.array(choiceOptionSchema).min(1).max(8), multi: z.boolean().optional(), layout: z.enum(["cards", "chips"]).optional() }),
  z.object({
    type: z.literal("material-picker"),
    id: str(60),
    title: str(200),
    options: z.array(choiceOptionSchema.extend({ pros: z.array(str(120)).max(5).optional(), cons: z.array(str(120)).max(5).optional() })).min(1).max(6),
  }),
  z.object({
    type: z.literal("dimensions"),
    id: str(60),
    title: str(200),
    widthCm: cm.optional(),
    heightCm: cm.optional(),
    minCm: cm.optional(),
    maxCm: cm.optional(),
    presets: z.array(z.object({ label: str(60), widthCm: cm, heightCm: cm })).max(8).optional(),
    hint: str(300).optional(),
  }),
  z.object({
    type: z.literal("quantity"),
    id: str(60),
    title: str(200),
    value: z.number().int().positive().optional(),
    presets: z.array(z.number().int().positive()).max(8).optional(),
    unit: z.object({ one: str(40), many: str(40) }).optional(),
  }),
  z.object({ type: z.literal("text-content"), id: str(60), title: str(200), text: str(300).optional(), allowArrow: z.boolean().optional(), arrow: arrowSchema.optional(), placeholder: str(120).optional() }),
  z.object({ type: z.literal("color-picker"), id: str(60), title: str(200), palette: z.array(z.object({ name: str(40), value: hex })).max(16), foreground: hex.optional(), background: hex.optional() }),
  z.object({ type: z.literal("upload-request"), id: str(60), title: str(200), kinds: z.array(attachmentKindSchema).min(1).max(7), hint: str(300).optional(), optional: z.boolean().optional() }),
  z.object({ type: z.literal("visualization"), id: str(60), title: str(200).optional(), caption: str(300).optional() }),
  z.object({ type: z.literal("variants"), id: str(60), title: str(200), count: z.number().int().min(1).max(6) }),
  z.object({
    type: z.literal("recommendation"),
    id: str(60),
    title: str(200),
    body: text(600),
    accept: z.object({ label: str(80), patch: specPatchSchema.partial() }),
    decline: z.object({ label: str(80) }).optional(),
  }),
  z.object({ type: z.literal("comparison"), id: str(60), title: str(200), columns: z.array(str(80)).max(5), rows: z.array(z.object({ label: str(80), values: z.array(str(200)).max(5) })).max(10) }),
  z.object({ type: z.literal("summary"), id: str(60), title: str(200) }),
  z.object({ type: z.literal("quote-form"), id: str(60), title: str(200), note: str(400).optional() }),
  z.object({ type: z.literal("handoff"), id: str(60), title: str(200), reason: str(400).optional() }),
  z.object({ type: z.literal("notice"), id: str(60), tone: z.enum(["info", "warning", "success"]), text: text(600) }),
]);

export const chatMessageSchema = z.object({
  id: str(80),
  role: z.enum(["user", "assistant"]),
  text: chatText(8000),
  // history UI blocks are echoed back by the client; we don't trust or re-render them, only keep shape loosely
  ui: z.array(z.object({ type: str(40), id: str(80) }).loose()).max(20).optional(),
  attachments: z.array(attachmentSchema).max(10).optional(),
  createdAt: str(40),
});

export const userActionSchema = z.object({
  blockId: str(80),
  type: z.enum(["choose", "submit", "skip", "decline"]),
  optionId: str(80).optional(),
  patch: projectSchema.partial().optional(),
  label: str(200).optional(),
});

export const chatRequestSchema = z.object({
  sessionId: str(80).min(1),
  project: projectSchema,
  // server keeps only the most recent 60 messages (engine is stateless; older context lives in `project`)
  history: z.preprocess((v) => (Array.isArray(v) ? v.slice(-60) : v), z.array(chatMessageSchema).max(60)),
  message: z.object({ text: text(2000).optional(), attachments: z.array(attachmentSchema).max(10).optional() }).optional(),
  action: userActionSchema.optional(),
});
