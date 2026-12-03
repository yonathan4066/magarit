/**
 * zod schemas mirroring the chat contract in ./types.ts.
 * Used by: /api/chat request validation, LLM tool-input validation (update_project / show_ui).
 * Server-safe and dependency-light (zod only).
 */
import { z } from "zod";

const str = (max: number) => z.string().max(max);

export const journeySchema = z.enum(["store-sign", "banner", "parking", "general"]);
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
]);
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
  transcript: str(5000).optional(),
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
  colors: z.object({ foreground: str(40), background: str(40), accent: str(40).optional() }).optional(),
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
      notes: str(1000).optional(),
    })
    .optional(),
  businessType: str(120).optional(),
  branches: z.number().int().positive().max(10_000).optional(),
  urgency: z.enum(["regular", "urgent"]).optional(),
  notes: str(2000).optional(),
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
  swatch: str(40).optional(),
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
  z.object({ type: z.literal("quantity"), id: str(60), title: str(200), value: z.number().int().positive().optional(), presets: z.array(z.number().int().positive()).max(8).optional() }),
  z.object({ type: z.literal("text-content"), id: str(60), title: str(200), text: str(300).optional(), allowArrow: z.boolean().optional(), arrow: arrowSchema.optional(), placeholder: str(120).optional() }),
  z.object({ type: z.literal("color-picker"), id: str(60), title: str(200), palette: z.array(z.object({ name: str(40), value: str(20) })).max(16), foreground: str(20).optional(), background: str(20).optional() }),
  z.object({ type: z.literal("upload-request"), id: str(60), title: str(200), kinds: z.array(attachmentKindSchema).min(1).max(7), hint: str(300).optional(), optional: z.boolean().optional() }),
  z.object({ type: z.literal("visualization"), id: str(60), title: str(200).optional(), caption: str(300).optional() }),
  z.object({ type: z.literal("variants"), id: str(60), title: str(200), count: z.number().int().min(1).max(6) }),
  z.object({
    type: z.literal("recommendation"),
    id: str(60),
    title: str(200),
    body: str(600),
    accept: z.object({ label: str(80), patch: specPatchSchema.partial() }),
    decline: z.object({ label: str(80) }).optional(),
  }),
  z.object({ type: z.literal("comparison"), id: str(60), title: str(200), columns: z.array(str(80)).max(5), rows: z.array(z.object({ label: str(80), values: z.array(str(200)).max(5) })).max(10) }),
  z.object({ type: z.literal("summary"), id: str(60), title: str(200) }),
  z.object({ type: z.literal("quote-form"), id: str(60), title: str(200), note: str(400).optional() }),
  z.object({ type: z.literal("handoff"), id: str(60), title: str(200), reason: str(400).optional() }),
  z.object({ type: z.literal("notice"), id: str(60), tone: z.enum(["info", "warning", "success"]), text: str(600) }),
]);

export const chatMessageSchema = z.object({
  id: str(80),
  role: z.enum(["user", "assistant"]),
  text: str(8000),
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
  message: z.object({ text: str(2000).optional(), attachments: z.array(attachmentSchema).max(10).optional() }).optional(),
  action: userActionSchema.optional(),
});
