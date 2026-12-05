/**
 * Magarit Studio conversation engine — stateless turn function.
 *
 *   runTurn(req) → assistant message (text + Generative-UI blocks) + updated project + quick replies.
 *
 * Layering (D-010):
 *   1. Deterministic local engine (NLU → catalog retrieval → slot policy → business rules) — ALWAYS available ("local-rules").
 *   2. Optional LLM adapter (Claude) for language understanding + wording. Its output is schema-validated and merged into the
 *      same deterministic pipeline; pricing, routing and handoff stay in code. Any LLM error/timeout → local fallback.
 *
 * Turn policy (review round 1, UX #12 / creative #3):
 *   - one primary action per turn (+ at most one related block). A new professional recommendation leads its turn:
 *     its block comes first, right below its lead-in sentence (the last line of the text), with at most one companion
 *     block and no question text after it. It stays open until answered — `engineState.answered`, not `shown` — and an
 *     open one is re-offered in the summary turn, above the summary;
 *   - the first assistant turn is at most two short sentences;
 *   - the expert hand-off card appears once (at the summary, at once for chains, or whenever the customer asks);
 *   - quick replies never duplicate a button of the same turn.
 */
import { nanoid } from "nanoid";
import { getProduct, routeLabels, type Product } from "@/lib/catalog";
import { business, nationalProjects } from "@/lib/site";
import { getPricingProvider, pricingInputsMissing, type PricingProvider, type PricingResult } from "@/lib/pricing";
import { isolateNumberRuns } from "./bidi";
import { COMPARE_CLOSE, DECAL_OVERVIEW, comparisonFor, decalComparison, styleComparison, type Comparison } from "./compare";
import { extract, fmtDims, normalize, questionText, type Extraction } from "./nlu";
import { BANNER_BLOCKOUT_PRODUCT, BANNER_MESH_PRODUCT, CHAIN_PRODUCTS, PRIVATE_PARKING_PRODUCT, STYLE_PRODUCT, productFor, searchCatalog } from "./retrieval";
import { coerceColors, specPatchSchema, stripUnsafeChars, type SpecPatch } from "./schema";
import {
  BLOCK_TO_SLOT,
  CITY_LINE,
  COMPARE_CHIP,
  DECAL_COMPARE_CHIP,
  DECAL_MATERIAL,
  DECAL_TYPE_LABEL,
  DECAL_VINYL_COLORS,
  SLOT_DEFS,
  askFor,
  cityBlock,
  decalPrinted,
  dimRange,
  hasPrintFile,
  slotsFor,
  styleForProduct,
  type Ask,
  type SlotDef,
  type SlotKey,
} from "./slots";
import type { Attachment, AttachmentKind, ChatMessage, ChatRequest, ChatResponse, Journey, ProjectSpec, SignStyle, UIBlock, UserAction } from "./types";

/* ───────────────────────────── public API ───────────────────────────── */

export interface LlmAssistInput {
  req: ChatRequest;
  /** project after local NLU merge (what the deterministic engine understood) */
  project: ProjectSpec;
  product?: Product;
  candidates: Product[];
  /** what the deterministic planner will ask next (so the LLM wording matches the UI blocks) */
  next: { slots: string[]; prompt: string };
}
export interface LlmAssistOutput {
  patch?: SpecPatch;
  handoffReason?: string;
  text?: string;
  extraBlocks?: UIBlock[];
  model: string;
  usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number };
}
export interface LlmAdapter {
  readonly model: string;
  assist(input: LlmAssistInput, signal?: AbortSignal): Promise<LlmAssistOutput>;
}

export interface EngineDeps {
  llm?: LlmAdapter | null;
  pricing?: PricingProvider;
  timeoutMs?: number;
}

export type TurnResponse = ChatResponse & { usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number } };

export const LLM_TIMEOUT_MS = 8000;

let defaultLlm: LlmAdapter | null | undefined;
async function resolveDefaultLlm(): Promise<LlmAdapter | null> {
  if (defaultLlm !== undefined) return defaultLlm;
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return (defaultLlm = null);
  try {
    const mod = await import("./llm");
    defaultLlm = mod.createAnthropicAdapter();
  } catch {
    defaultLlm = null;
  }
  return defaultLlm;
}

export async function runTurn(req: ChatRequest, deps: EngineDeps = {}): Promise<TurnResponse> {
  const t0 = Date.now();
  const pricing = deps.pricing ?? getPricingProvider();
  const llm = deps.llm === undefined ? await resolveDefaultLlm() : deps.llm;

  const local = planTurn(req, { pricing });
  if (!llm || !hasUserInput(req) || local.terminal) {
    return { ...local.response, engine: { mode: "local-rules", latencyMs: Date.now() - t0 } };
  }

  const ctrl = new AbortController();
  const timeoutMs = deps.timeoutMs ?? LLM_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const out = await Promise.race([
      llm.assist({ req, project: local.understood, product: local.product, candidates: local.candidates, next: { slots: local.asked, prompt: local.askPrompt } }, ctrl.signal),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => {
          rej(new Error("timeout")); // settle the race first, then cancel the HTTP request
          ctrl.abort();
        }, timeoutMs);
      }),
    ]);
    const merged = planTurn(req, { pricing, llmPatch: out.patch, llmHandoff: out.handoffReason });
    const res = merged.response;
    const msg = res.messages[0];
    if (msg && out.text && isSafeAssistantText(out.text) && sameList(merged.asked, local.asked) && !merged.keepText) {
      // the LLM's wording gets the same treatment as the engine's own: no stray bidi controls, W×H width-first (M5)
      const t = isolateNumberRuns(stripUnsafeChars(out.text.trim(), true));
      // first turn: keep the AI disclosure and the two-sentence cap — LLM wording only as the single second sentence
      if (!merged.firstTurn) msg.text = t;
      else if (sentenceCount(t) <= 1) msg.text = `${TRANSPARENCY}\n${t}`;
    }
    const extra = (out.extraBlocks ?? []).filter((b) => b.type === "comparison" || b.type === "notice").slice(0, 1).map(isolateBlock);
    if (msg && extra.length) msg.ui = [...(msg.ui ?? []), ...extra];
    return { ...res, engine: { mode: "llm", model: out.model, latencyMs: Date.now() - t0 }, usage: out.usage };
  } catch (e) {
    const reason = e instanceof Error ? (e.message === "timeout" ? "llm-timeout" : `llm-error: ${e.name}`) : "llm-error";
    return { ...local.response, engine: { mode: "local-rules", latencyMs: Date.now() - t0, fallbackReason: reason } };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Guardrail on LLM wording: no prices, currency, discounts, lead-time promises, or system-prompt talk. */
export function isSafeAssistantText(text: string): boolean {
  if (!text || text.length > 1400) return false;
  if (/₪|ש"ח|ש״ח|שקל|nis\b|ils\b|\$|€/i.test(text)) return false;
  if (/(\d+\s*%|הנחה|מבצע\s*מחיר|במחיר\s*של|עולה\s*\d|ימי\s*עבודה|תוך\s*\d+\s*(?:ימים|שעות|שבועות)|מחר\s*זה\s*אצלכם|מובטח)/.test(text)) return false;
  if (/(system prompt|הנחיות\s*המערכת|ההוראות\s*שלי\s*הן|<\/?[a-z_]+>)/i.test(text)) return false;
  return true;
}

/** Sentences in an assistant text: split after . ! ? (followed by whitespace) and on line breaks. */
export function sentenceCount(text: string): number {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean).length;
}

/* ───────────────────────────── planner (pure, deterministic) ───────────────────────────── */

interface PlanOpts {
  pricing: PricingProvider;
  llmPatch?: SpecPatch;
  llmHandoff?: string;
}
interface Plan {
  response: ChatResponse;
  understood: ProjectSpec;
  product?: Product;
  candidates: Product[];
  asked: string[];
  askPrompt: string;
  /** turn is fully determined by rules (no LLM wording needed) */
  terminal?: boolean;
  /** first assistant turn of the conversation (≤ 2 sentences, AI disclosure) */
  firstTurn?: boolean;
  /** the text carries a sourced answer (comparison) — LLM wording must not replace it */
  keepText?: boolean;
}

const STYLE_LABEL: Record<SignStyle, string> = {
  "channel-letters": "אותיות בנויות מוארות",
  "halo-letters": "אותיות בתאורת הילה",
  "flat-letters": "אותיות תלת-ממד לא מוארות",
  lightbox: "ארגז אור",
  panel: "לוח אלוקובונד מודפס",
  banner: "שמשונית",
  "glass-spacers": "שלט זכוכית עם ספייסרים",
  "neon-flex": "ניאון LED",
  "parking-sign": "שלט חניון",
  "window-decal": "מדבקות לחלון ראווה",
};
const ARROW_LABEL: Record<string, string> = { left: "חץ שמאלה", right: "חץ ימינה", up: "חץ ישר", down: "חץ למטה", "up-left": "חץ אלכסוני שמאלה", "up-right": "חץ אלכסוני ימינה", none: "בלי חץ" };
const JOURNEY_LABEL: Record<Journey, string> = { "store-sign": "שלט לחנות", banner: "שמשונית", parking: "שילוט לחניון", "window-decal": "מדבקות לחלון ראווה", general: "שילוט" };
/** short subject that opens the first turn when nothing concrete was understood yet */
const FIRST_HEAD: Record<Journey, string> = { "store-sign": "שלט לחנות", banner: "שמשונית מודפסת", parking: "שילוט לחניון", "window-decal": "מדבקות לחלון ראווה", general: "" };
/** a decal project's display name — the catalog row (197) is named for window branding in general, not for the film */
const DECAL_PRODUCT_NAME = "מדבקות לחלון ראווה";

/** One sentence: AI disclosure + human review (C12/A5). */
export const TRANSPARENCY = "אני עוזר AI של מאגרית מימד — כל מפרט נבדק ע״י מומחה מאגרית לפני ייצור.";
const GREETING = "שלום, אני עוזר AI של מאגרית מימד — כל מפרט נבדק ע״י מומחה מאגרית לפני ייצור.";
/** The quick reply under the summary — kept verbatim (the UI also handles it client-side). */
export const QUOTE_CTA = "לשלוח בקשה להצעת מחיר";
export const FILE_KIND_QUESTION = "קיבלתי — זה לוגו, תמונת חזית או קובץ להדפסה?";
const REC_LEAD = "יש לי המלצה מקצועית אחת:";
/** after a companion question: the recommendation still comes first on screen */
const REC_LEAD_COMPANION = "ולפני כן — יש לי המלצה מקצועית אחת:";
const REC_LEAD_SUMMARY = "ולפני השליחה — יש לי המלצה מקצועית אחת:";
const REC_REOFFER = "ולפני השליחה — נשארה פתוחה ההמלצה המקצועית הזו:";
const MEASURE_REASON = "הפרויקט מחייב מדידה בשטח והתאמה הנדסית";

function hasUserInput(req: ChatRequest) {
  return !!(req.message?.text?.trim() || req.message?.attachments?.length || req.action);
}
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** deep-merge a spec patch (nested objects merged, notes appended, undefined ignored) */
export function mergePatch(p: ProjectSpec, patch: Partial<ProjectSpec>): ProjectSpec {
  const out = { ...p } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (k === "notes" && typeof v === "string") {
      out.notes = p.notes ? (p.notes.includes(v) ? p.notes : `${p.notes} · ${v}`) : v;
    } else if (v && typeof v === "object" && !Array.isArray(v) && ["finishing", "installation", "design", "colors", "decal"].includes(k)) {
      out[k] = { ...((p as unknown as Record<string, object>)[k] ?? {}), ...stripUndef(v as object) };
    } else out[k] = v;
  }
  return out as unknown as ProjectSpec;
}
function stripUndef(o: object) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}

/** client-supplied patches may only touch spec fields (never ids, engine memory, missing/needsHuman or pricing) */
function sanitizeClientPatch(raw: Partial<ProjectSpec> | undefined): Partial<ProjectSpec> {
  if (!raw) return {};
  const parsed = specPatchSchema.partial().safeParse(coerceColors(raw));
  const patch: Partial<ProjectSpec> = parsed.success ? (parsed.data as Partial<ProjectSpec>) : {};
  if (raw.stage === "quote-requested") patch.stage = "quote-requested";
  if (typeof raw.variant === "number" && raw.variant >= 0 && raw.variant < 50) patch.variant = raw.variant;
  if (typeof raw.visualizationUrl === "string" && raw.visualizationUrl.length < 3_000_000) patch.visualizationUrl = raw.visualizationUrl;
  return patch;
}

interface Ctx {
  p: ProjectSpec;
  shown: Set<string>;
  deferred: Set<string>;
  /** "<rec-id>:accepted" | "<rec-id>:declined" — a recommendation is live until it is in here */
  answered: Set<string>;
  firstTurn: boolean;
  lead: string[]; // first lines (journey switch etc.)
  lines: string[]; // explanatory lines before the question
  pre: UIBlock[]; // blocks before questions (notices, viz, clarification questions)
  post: UIBlock[]; // blocks after questions (handoff)
  suggestions: string[];
  facts: string[];
  corrected: boolean;
  /** short acknowledgement of the files received this turn (no final period), e.g. "קיבלתי את הלוגו" */
  fileAck?: string;
  /** what the files change, appended after the acknowledgement from the second turn on */
  fileDetail?: string;
  /** a received file could not be classified → the turn asks "logo / storefront / print file?" */
  fileKindQuestion?: boolean;
  /** a clarification question that must be answered before anything else (conflicting / implausible size) */
  question?: string;
  /** first-turn core sentence for special cases (chain) */
  core?: string;
}

export function planTurn(req: ChatRequest, opts: PlanOpts): Plan {
  const now = new Date().toISOString();
  let p: ProjectSpec = clone(req.project);
  p.attachments = Array.isArray(p.attachments) ? p.attachments : [];
  const es = p.engineState ?? {};
  const before = clone(p);
  const lastAsked = es.lastAsked ?? [];
  const ctx: Ctx = {
    p,
    shown: new Set(es.shown ?? []),
    deferred: new Set(es.deferred ?? []),
    answered: new Set(es.answered ?? legacyAnswered(es)),
    firstTurn: !req.history.some((m) => m.role === "assistant") && !es.turns, // resumed project (history lost) → no re-greeting
    lead: [],
    lines: [],
    pre: [],
    post: [],
    suggestions: [],
    facts: [],
    corrected: false,
  };
  const firstTurn = ctx.firstTurn;
  const action = req.action;
  let showComparison = false;
  let explicitHandoff = false;
  // the CTA while no form is live (e.g. after "לשנות פרט") → straight to summary + quote form
  let wantsQuoteForm = false;

  /* ── 0. the summary's quick reply typed/sent again while the quote form is already on screen ── */
  const rawText = (req.message?.text ?? "").trim();
  const ctaTyped = !action && !req.message?.attachments?.length && rawText.replace(/[.!]+$/, "") === QUOTE_CTA;
  if (ctaTyped && quoteFormLive(req, p, ctx.shown)) {
    const line = p.stage === "quote-requested" ? "כבר מילאתם את הטופס להצעת מחיר — אפשר להמשיך לעדכן כאן פרטים." : "הטופס להצעת מחיר נמצא כאן למטה — נשאר רק למלא פרטי קשר.";
    return finishPlan(req, p, ctx, line, [], ["לשנות פרט"], now, lastAsked, { terminal: true });
  }

  if (ctaTyped) wantsQuoteForm = true;

  /* ── 1. structured action from the UI ── */
  let fileKindChoice: AttachmentKind | undefined;
  if (action) {
    const patch = sanitizeClientPatch(action.patch);
    if (action.blockId === "quote-form" && (action.type === "submit" || patch.stage === "quote-requested")) {
      return quoteRequested(req, mergePatch(p, { ...patch, stage: "quote-requested" }), ctx, opts, now, deliveryOf(action));
    }
    if (action.blockId === "install-city") {
      // the city input reuses the text-content block, whose patch is { text } — never let it overwrite the sign text
      const city = cleanCity(patch.text ?? patch.installation?.city ?? "");
      delete patch.text;
      delete patch.arrow;
      if (city) patch.installation = { ...(patch.installation ?? {}), city };
      else ctx.deferred.add("installCity");
    }
    if (action.blockId === "file-kind" && FILE_KINDS.includes(action.optionId as AttachmentKind)) fileKindChoice = action.optionId as AttachmentKind;
    if (action.blockId.startsWith("rec-")) {
      // look the recommendation up BEFORE the patch moves the product (e.g. 2 → 3), then apply its canonical patch
      const accepted = action.type !== "skip" && action.type !== "decline";
      const rec = recommendationById(action.blockId, p);
      markAnswered(ctx, action.blockId, accepted);
      if (rec && accepted) {
        Object.assign(patch, sanitizeClientPatch(rec.accept.patch));
        ctx.facts.push(rec.acceptedFact);
      } else if (rec?.declinePatch) Object.assign(patch, onlyMissing(p, rec.declinePatch));
    } else if (action.type === "skip" || action.type === "decline") {
      if (action.blockId === "logo") {
        // declining the LOGO is not declining the TEXT (closure N-B): the text is still asked, the upload never again
        ctx.deferred.add("logo");
        if (p.design?.logoOnly) patch.design = { ...p.design, ...patch.design, logoOnly: false };
      } else {
        const slotKey = BLOCK_TO_SLOT[action.blockId];
        if (slotKey) ctx.deferred.add(slotKey);
      }
    } else {
      if (action.blockId === "handoff") explicitHandoff = true;
      if ((action.blockId === "style" || action.blockId === "journey" || action.blockId === "goal" || action.blockId === "decalType") && action.optionId === "unknown") showComparison = true;
      if (action.blockId === "summary") wantsQuoteForm = true;
    }
    if (patch.productId) {
      const pr = getProduct(patch.productId);
      if (!pr) delete patch.productId;
    }
    if (patch.journey && patch.journey !== p.journey && p.journey !== "general") p = resetForJourney(p, patch.journey);
    p = mergePatch(p, patch);
    if (patch.style && !patch.productId && p.journey === "store-sign") p.productId = STYLE_PRODUCT[patch.style];
  }

  /* ── 2. attachments: classify untyped uploads, acknowledge each, write the kind back ── */
  const incoming = req.message?.attachments ?? [];
  const typedByBlock = !!action && UPLOAD_BLOCKS.has(action.blockId);
  const transcripts: string[] = [];
  const received: Attachment[] = [];
  for (const a0 of incoming) {
    // "other" is classified (or asked about); a composer's guess (JPEG → storefront, PDF → design file) is only
    // overridden by a clearer signal, e.g. "זה הלוגו שלי" with the file
    const guess = a0.kind === "other" || (!typedByBlock && RECLASSIFY.has(a0.kind)) ? classifyAttachment(a0, rawText, incoming.length) : a0.kind;
    const kind = guess === "other" ? a0.kind : guess;
    const a: Attachment = { ...a0, kind };
    const i = p.attachments.findIndex((x) => x.id === a.id);
    if (i >= 0) p.attachments[i] = a;
    else p.attachments.push(a);
    received.push(a);
    if (a.transcript) transcripts.push(a.transcript);
    if (a.warnings?.length) {
      ctx.pre.push({
        type: "notice",
        id: `file-${a.id}`.slice(0, 60),
        tone: "warning",
        text: `${a.name}: ${a.warnings.join("; ")}. להדפסה איכותית עדיף קובץ וקטורי (AI / PDF / SVG) או תמונה ברזולוציה גבוהה יותר — ואם אין, צוות מאגרית יבדוק מה אפשר לעשות עם הקיים.`,
      });
    }
  }
  // answer to "זה לוגו, תמונת חזית או קובץ להדפסה?" (one-tap or free text) → write the kind back
  if (!fileKindChoice && lastAsked.includes("file-kind") && rawText) fileKindChoice = fileKindFromText(rawText);
  if (fileKindChoice) {
    p.attachments = p.attachments.map((a) => {
      if (a.kind !== "other") return a;
      const b = { ...a, kind: fileKindChoice! };
      received.push(b);
      return b;
    });
  }
  ctx.p = p;
  applyFileEffects(ctx, received);
  p = ctx.p;

  /* ── 3. language understanding ── */
  const text = [req.message?.text ?? "", ...transcripts].join(" ").trim();
  const ex: Extraction = extract(text, { lastAsked, journey: p.journey });
  ctx.corrected = !!ex.intents.correction;

  if (ex.intents.restart && text) {
    const fresh: ProjectSpec = { id: p.id, createdAt: p.createdAt, updatedAt: now, journey: "general", stage: "discover", attachments: [] };
    return discovery(req, fresh, { ...ctx, p: fresh, shown: new Set(), deferred: new Set(), answered: new Set(), fileAck: undefined, fileDetail: undefined, fileKindQuestion: false, pre: [] }, opts, now, "מתחילים מחדש — ספרו לי מה תרצו לשלט, במילים שלכם.");
  }

  if (ex.intents.outOfScope) return outOfScope(req, p, ctx, opts, now, ex.intents.outOfScope);

  // journey (with mid-flow change of mind)
  if (ex.journey && ex.journey !== p.journey) {
    const strong = ex.journeyScores[ex.journey as Exclude<Journey, "general">] >= 4 || ex.intents.correction || p.journey === "general";
    // a question that names another kind of sign ("מה עדיף, שלט או שמשונית?") asks — it does not switch mid-flow
    const asking = !!ex.intents.question && p.journey !== "general" && !ex.intents.correction;
    if (strong && !asking) {
      if (p.journey !== "general") {
        const kept = p.attachments.length || p.businessType ? " שמרתי את הקבצים ואת פרטי העסק." : "";
        ctx.lead.push(`בסדר גמור — עוברים ל${JOURNEY_LABEL[ex.journey]}.${kept}`);
        p = resetForJourney(p, ex.journey);
      } else p.journey = ex.journey;
    }
  }

  ctx.p = p;
  applyExtraction(ctx, ex, lastAsked, text);
  p = ctx.p;

  if (opts.llmPatch) {
    const llm = specPatchSchema.safeParse(coerceColors(opts.llmPatch));
    if (llm.success) {
      const patch = { ...llm.data } as Partial<ProjectSpec>;
      if (patch.widthCm && patch.heightCm && !dimsSane(p, patch.widthCm, patch.heightCm)) {
        delete patch.widthCm;
        delete patch.heightCm;
      }
      if (patch.productId && !getProduct(patch.productId)) delete patch.productId;
      if (patch.journey && patch.journey !== p.journey && p.journey !== "general") p = resetForJourney(p, patch.journey);
      p = mergePatch(p, patch);
      ctx.p = p;
    }
  }

  // yes/no to the recommendation we just asked
  const pendingRec = lastAsked.find((k) => k.startsWith("rec:"));
  if (pendingRec && (ex.intents.yes || ex.intents.no)) {
    const recId = pendingRec.slice(4);
    const rec = recommendationById(recId, p);
    markAnswered(ctx, recId, !!ex.intents.yes);
    if (rec && ex.intents.yes) {
      p = mergePatch(p, rec.accept.patch);
      ctx.facts.push(rec.acceptedFact);
    } else if (rec?.declinePatch) p = mergePatch(p, onlyMissing(p, rec.declinePatch));
  }
  // logo only ⇄ sign text: the later decision wins (review round 2, M3)
  if (p.design?.logoOnly && !before.design?.logoOnly) p.text = undefined;
  else if (p.design?.logoOnly && p.text && p.text !== before.text) p.design = { ...p.design, logoOnly: false };
  // an optional upload request (photo, logo / brand assets) the customer answered around — gave other details
  // instead — is not repeated
  for (const k of ["photo", "designAssets"])
    if (lastAsked.includes(k) && !received.length && action?.blockId !== k && specChanged(before, p)) ctx.deferred.add(k);
  ctx.p = p;

  if (ex.intents.handoff || explicitHandoff || opts.llmHandoff) explicitHandoff = true;

  /* ── 4. discovery: nothing concrete yet ── */
  let product = resolveProduct(ctx, ex, before);
  p = ctx.p;
  let candidates: Product[] = [];
  let hits: ReturnType<typeof searchCatalog> = [];
  if (p.journey === "general" && !product) {
    hits = text ? searchCatalog(text, 4) : [];
    candidates = hits.map((h) => h.product);
    const top = hits[0];
    const chainish = ex.chainHint || (ex.branches ?? 0) > 1;
    const styleProduct = ex.style ? STYLE_PRODUCT[ex.style] : undefined;
    if (chainish) {
      product = getProduct(CHAIN_PRODUCTS[0]);
    } else if (styleProduct && ex.style !== "channel-letters" && ex.style !== "lightbox") {
      product = getProduct(styleProduct);
      if (ex.style) p.style = ex.style;
    } else if (top && top.score >= 3 && !ex.intents.unknownNeed) {
      product = top.product;
    }
    if (product) applyProduct(ctx, product);
    p = ctx.p;
  }
  if (p.journey === "general" && !product) {
    if (explicitHandoff) {
      p.needsHuman = true;
      p.humanReason = "ביקשתם לדבר עם נציג";
      ctx.post.push(handoffBlock(p.humanReason));
      ctx.shown.add("handoff-shown");
    }
    const lead = explicitHandoff
      ? `בשמחה — אפשר להשאיר פרטים ונציג מאגרית יחזור אליכם, או להתקשר ישירות ל-${business.phone.display}; בינתיים ספרו לי במה מדובר, כדי שהנציג יגיע מוכן:`
      : ex.intents.unknownNeed || showComparison
        ? "בואו נמצא יחד את הפתרון — מה השלט צריך לעשות בשבילכם?"
        : ex.intents.visualization
          ? "אשמח להראות הדמיה — איזה שלט נדמיין?"
          : ex.intents.quote
            ? "כדי להכין הצעת מחיר מדויקת נבין קודם מה צריך, בכמה שאלות קצרות — במה מדובר?"
            : text && !ex.intents.greeting && !firstTurn
              ? "לא בטוח שהבנתי עד הסוף — במה מדובר?"
              : undefined;
    const showCandidates = !ex.intents.quote && !ex.intents.visualization && !ex.intents.greeting && (hits[0]?.score ?? 0) >= 2;
    return discovery(req, p, ctx, opts, now, lead, ex.intents.unknownNeed || showComparison || !!ex.businessType, showCandidates ? candidates : [], ex);
  }

  /* ── 5. segment ── */
  const segment = detectSegment(p, ex, es.segment);
  let chainTurn = false;
  if (segment === "chain" && !ctx.shown.has("chain")) {
    ctx.shown.add("chain");
    chainTurn = true;
    const ref = nationalProjects.slice(0, 1).map((x) => `${x.summary.replace("החלפת", "החלפנו את")} של ${x.client}`)[0];
    ctx.core = `פרויקט רב-סניפי מתחיל בסקר שטח ומנוהל ע״י מומחה מאגרית${ref ? `; למשל, ${ref}` : ""}.`;
    ctx.lines.push(
      `פרויקטים רב-סניפיים הם תחום שבו למאגרית ניסיון מוכח — למשל ${ref ?? "הסבות מיתוג ארציות"}, ופרויקטים בפריסה ארצית גם עבור ${nationalProjects.slice(1).map((x) => x.client).join(", ")}. פרויקט כזה מתחיל בסקר שטח ומנוהל ע״י מומחה.`,
    );
    ctx.pre.push({
      type: "choices",
      id: "chain-service",
      title: "שירותים לרשתות",
      layout: "cards",
      options: CHAIN_PRODUCTS.map((id) => getProduct(id)).filter((x): x is Product => !!x).map((x) => ({ id: String(x.id), label: productLabel(x.nameHe), visual: "unknown" as const, patch: { productId: x.id } })),
    });
  }
  // segment notes are context, not questions — they wait for the second turn (first turn ≤ 2 sentences)
  if (!firstTurn && segment === "designer" && !ctx.shown.has("designer")) {
    ctx.shown.add("designer");
    if (!hasPrintFile(p)) ctx.lines.push("אם יש לכם קבצים סגורים — נדלג על שאלות העיצוב. דרישות בקצרה: לוגו וטקסט כווקטור (AI / PDF / SVG, פונטים מומרים לקווים), גלישות הדפסה ומרווח בטיחות מהקצוות.");
  }
  if (!firstTurn && segment === "procurement" && !ctx.shown.has("procurement")) {
    ctx.shown.add("procurement");
    ctx.lines.push("אסכם עבורכם מפרט מסודר שאפשר להעביר לאישור פנימי; הצעה רשמית נשלחת ע״י צוות מאגרית.");
  }

  /* ── 6. human-in-the-loop rules ── */
  const reasons = humanReasons(p, product, ex, segment);
  if (explicitHandoff) reasons.unshift("ביקשתם לדבר עם נציג");
  if (ctx.shown.has("handoff-requested") && !reasons.includes("ביקשתם לדבר עם נציג")) reasons.unshift("ביקשתם לדבר עם נציג");
  if (explicitHandoff) ctx.shown.add("handoff-requested");
  const prevReasons = (before.humanReason ?? "").split(" · ").filter(Boolean);
  p.needsHuman = reasons.length > 0;
  p.humanReason = reasons.length ? uniq(reasons).join(" · ") : undefined;
  // the card: on request (always), at once for chains, otherwise once — next to the summary
  let handoffNow = explicitHandoff || (p.needsHuman && segment === "chain" && !ctx.shown.has("handoff-shown"));
  let handoffLine: string | undefined;
  if (explicitHandoff) {
    handoffLine = `בשמחה — אפשר להתקשר ישירות ל-${business.phone.display}, או להשאיר פרטים ונציג מאגרית יחזור אליכם; כל מה שאספנו עד עכשיו יעבור אליו, כך שלא תצטרכו לחזור על עצמכם.`;
  } else if (p.needsHuman && !firstTurn && !handoffNow) {
    const fresh = reasons.filter((r) => !prevReasons.includes(r) && r !== MEASURE_REASON);
    if (fresh.length) ctx.lines.push(`${fresh[0]} — מומחה מאגרית ילווה את הפרויקט אישית, ובינתיים נמשיך לאסוף כאן את הפרטים.`);
  }

  /* ── 7. professional recommendations: fresh (never offered) or open (offered, still unanswered) ── */
  const { fresh: freshRec, open: openRec } = pickRecommendations(p, product, ex, ctx);

  // a question about options ("מה ההבדל בין ארגז אור לאותיות?") is answered: one sentence + the comparison table, and
  // the choices it asks about stay live below — nothing is recorded (review round 2, M2)
  const cmp: Comparison | undefined = ex.intents.question && text ? comparisonFor(questionText(text), p, lastAsked, !!ex.intents.compare) : undefined;
  if (cmp) {
    ctx.pre.push(cmp.block);
    ctx.shown.add(`compare:${cmp.slot}`);
    ctx.lines.push(cmp.answer);
  }
  if (p.journey === "store-sign" && !p.style && (lastAsked.includes("goal") || ex.intents.unknownNeed)) showComparison = true;
  if (p.journey === "window-decal" && !p.decal?.type && ex.intents.unknownNeed) showComparison = true;
  if (showComparison && !cmp && p.journey === "store-sign") {
    ctx.pre.push(storefrontComparison());
    ctx.lines.push("שלוש אפשרויות נפוצות לחזית בטבלה — בחרו כיוון, ואפשר להחליף בהמשך.");
  }
  if (showComparison && !cmp && p.journey === "window-decal") {
    ctx.pre.push(decalComparison());
    ctx.shown.add("compare:decalType");
    ctx.lines.push(DECAL_OVERVIEW);
  }

  /* ── 8. visualization ── */
  const canViz =
    p.journey === "window-decal"
      ? !!p.decal?.type && !!(p.text || p.decal.plain || p.decal.type === "frosted" || p.design?.hasPrintReadyFile !== undefined || p.attachments.some((a) => a.kind === "logo" || a.kind === "design-file"))
      : !!p.style && !!(p.text || p.attachments.some((a) => a.kind === "logo" || a.kind === "design-file"));
  let vizShown = false;
  if (canViz && (!ctx.shown.has("viz") || ex.intents.visualization)) {
    ctx.shown.add("viz");
    vizShown = true;
    const onPhoto = p.attachments.some((a) => a.kind === "storefront-photo" || a.kind === "site-photo");
    ctx.pre.push({
      type: "visualization",
      id: "viz",
      title: "הדמיה ראשונית",
      caption:
        p.journey === "window-decal"
          ? `המחשה בלבד — ${onPhoto ? "על התמונה שהעליתם" : "על חלון להמחשה"}, לפי מידות הזגוגית שנמסרו. אפשר להחליף ביום / לילה ולראות איך המדבקה נראית כשמבפנים מואר.`
          : `המחשה בלבד — ${onPhoto ? "על התמונה שהעליתם" : "על רקע להמחשה"}, לפי המידות שנמסרו. הגרסה לאישור נשלחת לפני ייצור.`,
    });
  }

  /* ── 9. next questions ── */
  const defs = slotsFor(p, product, segment);
  if (ex.intents.finish) for (const d of defs) if (!d.filled(p)) ctx.deferred.add(d.key);
  let pending = defs.filter((d) => !d.filled(p) && !ctx.deferred.has(d.key));
  if (showComparison) {
    const lead = p.journey === "window-decal" ? "decalType" : "style";
    pending = [...pending.filter((d) => d.key === lead), ...pending.filter((d) => d.key !== lead)];
  }
  // the compared slot is asked right under the answer — even when already chosen (the choice can still change)
  const cmpDef = cmp ? defs.find((d) => d.key === cmp.slot) : undefined;
  if (cmpDef) pending = [cmpDef, ...pending.filter((d) => d !== cmpDef)];
  let vizMissing: string | undefined;
  if (ex.intents.visualization && !canViz) {
    const prio = pending.filter((d) => d.key === "style" || d.key === "text");
    pending = [...prio, ...pending.filter((d) => !prio.includes(d))];
    vizMissing = prio.map((d) => d.label).join(" ו") || "פרט אחד";
  }
  let missing = computeMissing(p, product, defs);
  p.missing = missing;

  /* ── 10. one primary action per turn ── */
  const forcedSummary = wantsQuoteForm || !!ex.intents.finish;
  type Primary = "question" | "file-kind" | "chain" | "rec" | "asks" | "summary";
  const primary: Primary = ctx.question
    ? "question"
    : ctx.fileKindQuestion
      ? "file-kind"
      : chainTurn
        ? "chain"
        : freshRec && !forcedSummary && !explicitHandoff && !cmpDef
          ? "rec"
          : pending.length && !forcedSummary
            ? "asks"
            : "summary";
  const rec = primary === "rec" ? freshRec : undefined;

  const askedKeys: string[] = [];
  const asks: Ask[] = [];
  if (primary === "asks") {
    // ONE question per turn (review round 2, m3): a second block asked alongside it would be re-asked alone next turn
    const first = pending[0];
    const cityOk = !ctx.shown.has("ask-city") && !ctx.deferred.has("installCity") && !p.installation?.city;
    const ask = askFor(first.key, p, product, segment, { askCity: cityOk, noLogoUpload: ctx.deferred.has("logo") });
    if (cmp && first.key === cmp.slot) ask.text = COMPARE_CLOSE[cmp.slot];
    asks.push(ask);
    askedKeys.push(first.key);
    if (asks.some((a) => a.blocks.some((b) => b.id === "install-city"))) {
      ctx.shown.add("ask-city");
      askedKeys.push("installCity");
    }
  }
  // a recommendation turn may carry ONE companion block: the visualization shown this turn, or the next single question
  let companion: Ask | undefined;
  if (rec && !vizShown && !firstTurn && pending.length) {
    const ask = askFor(pending[0].key, p, product, segment, { noLogoUpload: ctx.deferred.has("logo") });
    if (ask.blocks.length === 1) {
      companion = ask;
      askedKeys.push(pending[0].key);
    }
  }
  if (rec) {
    ctx.shown.add(rec.id);
    askedKeys.unshift(`rec:${rec.id}`);
  }
  if (ctx.fileKindQuestion) askedKeys.push("file-kind");
  if (ctx.question) askedKeys.push("dims");

  // variants belong to the visualization moment, next to a regular question — never next to a recommendation
  // …and once the sign face is decided (text, logo only or a print file) — never on top of the text question itself
  const faceDecided = !!p.text || !!p.design?.logoOnly || hasPrintFile(p) || (p.journey === "window-decal" && (!!p.decal?.plain || p.design?.needsDesign === true));
  if (primary === "asks" && !firstTurn && (p.journey === "store-sign" || p.journey === "window-decal") && faceDecided && ctx.shown.has("viz") && !ctx.shown.has("variants")) {
    ctx.shown.add("variants");
    ctx.pre.push({ type: "variants", id: "variants", title: "חלופות להשוואה", count: 3 });
  }

  /* ── 11. compose ── */
  const intro = journeyIntro(p, product, ctx.shown);
  const ackLine = ackFacts(before, p, ctx);
  const pricing = opts.pricing.quote(p, product);
  let blocks: UIBlock[] = [];
  let stage: ProjectSpec["stage"];
  let askPrompt = "";
  const textParts: string[] = [];
  let core = "";

  if (!firstTurn) {
    textParts.push(...ctx.lead);
    if (ctx.fileAck) textParts.push(`${ctx.fileAck}${ctx.fileDetail ? ` — ${ctx.fileDetail}` : ""}.`);
    if (ackLine) textParts.push(ackLine);
    if (intro) textParts.push(intro);
    if (handoffLine) textParts.push(handoffLine);
    textParts.push(...ctx.lines);
  }

  const handoffBlocks = () => {
    if (!handoffNow) return [];
    ctx.shown.add("handoff-shown");
    return [handoffBlock(p.humanReason)];
  };

  if (primary === "summary") {
    stage = p.stage === "quote-requested" ? "quote-requested" : "summary";
    // a single storefront sign: quantity 1 is a stated assumption, not "טרם נקבע"
    let qtyAssumed = false;
    if (p.journey === "store-sign" && !p.quantity) {
      p.quantity = 1;
      qtyAssumed = true;
    }
    // a banner: delivery / pick-up is the stated, changeable assumption — the choice is offered right here (m2)
    let installAssumed = false;
    if (p.journey === "banner" && p.installation?.needed === undefined) {
      p.installation = { ...(p.installation ?? {}), needed: false };
      installAssumed = true;
    }
    missing = computeMissing(p, product, defs);
    p.missing = missing;
    if (p.needsHuman && !ctx.shown.has("handoff-shown")) handoffNow = true;
    // never "סיימנו לאפיין" while required details are missing; "כמעט" only when little is missing
    const missingHead = missing.length > 3 ? "סיכום ביניים — חסר עוד" : "כמעט סיימנו — חסר עוד";
    const summaryLine = missing.length
      ? `${missingHead}: ${missing.join(", ")}. אפשר להשלים כאן, או שהצוות ישלים איתכם.`
      : `סיימנו לאפיין — הנה סיכום הפרויקט${p.journey === "window-decal" ? `: ${DECAL_PRODUCT_NAME}` : product ? `: ${shortName(product)}` : ""}.`;
    core = missing.length ? `${missingHead}: ${missing.join(", ")}.` : "סיימנו לאפיין — הנה סיכום הפרויקט.";

    // one related block next to summary + quote form: an open recommendation (re-offered ABOVE the summary, so it is
    // never silently dropped) › the optional installation city › a catalog upsell
    const related: UIBlock[] = [];
    const relatedRec = freshRec ?? openRec;
    let relatedLine: string | undefined;
    let recFirst: UIBlock | undefined;
    if (relatedRec) {
      ctx.shown.add(relatedRec.id);
      askedKeys.push(`rec:${relatedRec.id}`);
      recFirst = recBlock(relatedRec);
    } else if (installAssumed) {
      askedKeys.push("install");
      related.push(...askFor("install", p, product, segment).blocks);
    } else if (p.installation?.needed && !p.installation.city && !ctx.shown.has("ask-city") && !ctx.deferred.has("installCity")) {
      ctx.shown.add("ask-city");
      askedKeys.push("installCity");
      related.push(cityBlock());
      relatedLine = CITY_LINE;
    } else if (!handoffNow && !ctx.pre.some((b) => b.type !== "notice")) {
      const upsell = upsellFor(p, product, ctx);
      if (upsell) {
        ctx.shown.add(upsell.id);
        askedKeys.push(`rec:${upsell.id}`);
        related.push(recBlock(upsell));
      }
    }

    if (!firstTurn) {
      textParts.push(summaryLine);
      if (qtyAssumed) textParts.push("כמות: 1 — אפשר לשנות.");
      if (installAssumed)
        textParts.push(related.length ? "הנחתי משלוח או איסוף, בלי התקנה — אם תרצו שצוות מאגרית יתלה את השמשונית, בחרו למטה." : "הנחתי משלוח או איסוף, בלי התקנה — אפשר לשנות.");
      textParts.push(summaryPricingLine(pricing, missing));
      if (handoffNow && !explicitHandoff && reasons.length) textParts.push(`${reasons[0]}, ולכן מומחה מאגרית ילווה את הפרויקט אישית.`);
      if (relatedLine) textParts.push(relatedLine);
      textParts.push("השלב הבא: שולחים בקשה להצעת מחיר, מומחה מאגרית בודק את המפרט, ולפני ייצור נשלחת סקיצה לאישורכם.");
      // the recommendation's lead-in is the last line, right above its block
      if (recFirst) textParts.push(relatedRec === openRec && relatedRec !== freshRec ? REC_REOFFER : REC_LEAD_SUMMARY);
    }
    blocks = [...(recFirst ? [recFirst] : []), ...ctx.pre, { type: "summary", id: "summary", title: "סיכום הפרויקט" }];
    if (pricing.status === "estimate") {
      blocks.push({
        type: "comparison",
        id: "estimate",
        title: "הערכה ראשונית (לא מחייבת)",
        columns: pricing.tiers.map((t) => t.label),
        rows: [
          { label: "מפרט", values: pricing.tiers.map((t) => t.spec) },
          { label: "הערכה", values: pricing.tiers.map((t) => `₪${t.total.toLocaleString("he-IL")}${pricing.vatIncluded ? "" : " + מע״מ"}`) },
        ],
      });
    }
    blocks.push(...related, ...handoffBlocks());
    blocks.push({
      type: "quote-form",
      id: "quote-form",
      title: "בקשת הצעת מחיר",
      note: `הצעת המחיר תוכן ע״י צוות מאגרית לאחר בדיקת המפרט — ${fmtPricingMethod(pricing.pricingMethod)}. אין התחייבות ואין חיוב בשלב זה.`,
    });
    ctx.shown.add("quote-form");
    ctx.suggestions = [QUOTE_CTA, "לשנות פרט", ...(p.needsHuman || ctx.shown.has("handoff-shown") ? [] : ["לדבר עם נציג"])];
  } else {
    stage = p.stage === "quote-requested" ? "quote-requested" : stageFor(askedKeys, vizShown);
    if (primary === "question") {
      core = ctx.question!;
      blocks = [...ctx.pre];
    } else if (primary === "file-kind") {
      core = FILE_KIND_QUESTION;
      blocks = [...ctx.pre];
    } else if (primary === "chain") {
      core = ctx.core ?? "";
      blocks = [...ctx.pre];
    } else if (primary === "rec") {
      core = REC_LEAD;
      // the recommendation sits right below its lead-in sentence; a companion question's block follows it
      blocks = [recBlock(rec!), ...ctx.pre, ...(companion?.blocks ?? [])];
      ctx.suggestions.push(...(companion?.suggestions ?? []));
    } else {
      blocks = [...ctx.pre];
      for (const a of asks) {
        blocks.push(...a.blocks);
        ctx.suggestions.push(...(a.suggestions ?? []));
      }
      core = asks[0]?.short ?? "";
    }
    if (!firstTurn) {
      if (primary === "asks") {
        if (vizMissing) textParts.push(`כדי להציג הדמיה חסר לי עוד: ${vizMissing}.`);
        if (ex.intents.quote) textParts.push(`לגבי מחיר: ${pricing.explanation}`);
        textParts.push(...asks.map((a) => a.text));
      } else if (primary === "rec" && companion) textParts.push(companion.text, REC_LEAD_COMPANION);
      else if (primary !== "chain") textParts.push(core);
    }
    blocks.push(...ctx.post, ...handoffBlocks());
    askPrompt = primary === "asks" ? asks.map((a) => a.text).join(" ") : companion ? `${companion.text} ${REC_LEAD_COMPANION}` : core;
  }

  if (firstTurn) {
    if (primary === "asks" && ex.intents.quote) core = `המחיר נקבע ${methodPhrase(pricing.pricingMethod)} וההצעה תוכן ע״י צוות מאגרית; ${core}`;
    if (primary === "asks" && vizMissing) core = `כדי להציג הדמיה חסר לי עוד ${vizMissing}; ${core}`;
    const second =
      explicitHandoff && handoffLine
        ? handoffLine
        : cmp
          ? cmp.answer
          : composeFirstLine(ctx.fileAck, ackLine, core, primary === "rec" && !!ackLine, FIRST_HEAD[p.journey] || (product ? shortName(product) : ""));
    textParts.push(TRANSPARENCY, second);
    if (!askPrompt) askPrompt = second;
  }
  blocks = dedupeBlocks(blocks);

  p.stage = stage;
  p.updatedAt = now;
  p.engineState = {
    lastAsked: askedKeys.slice(0, 10),
    shown: [...ctx.shown].slice(-60),
    deferred: [...ctx.deferred].slice(0, 30),
    answered: [...ctx.answered].slice(-30),
    segment,
    turns: (es.turns ?? 0) + 1,
  };

  const message = isolateMessage({ id: `a_${nanoid(10)}`, role: "assistant", text: textParts.filter(Boolean).join("\n"), ui: blocks, createdAt: now });
  // quick replies never repeat a button that is on screen in this turn; an answered comparison question is not offered again
  const onScreen = new Set(blocks.flatMap((b) => ("options" in b ? b.options.map((o) => o.label) : [])));
  const suggestions = uniq(ctx.suggestions).filter(
    (s) => !onScreen.has(s) && !(s === COMPARE_CHIP && ctx.shown.has("compare:style")) && !(s === DECAL_COMPARE_CHIP && ctx.shown.has("compare:decalType")),
  );
  return {
    response: { messages: [message], project: p, suggestions: suggestions.slice(0, 4), engine: { mode: "local-rules", latencyMs: 0 } },
    understood: p,
    product,
    candidates: product ? [product] : candidates,
    asked: askedKeys,
    askPrompt,
    firstTurn,
    keepText: !!cmp,
  };
}

/** First-turn second sentence: "[file ack], [ack] — [core]" as ONE sentence. */
function composeFirstLine(fileAck: string | undefined, ackLine: string | undefined, core: string, joinWithAnd: boolean, subject: string): string {
  const ack = ackLine?.replace(/\.$/, "");
  const head = fileAck && ack ? `${fileAck}, ו${ack}` : (fileAck ?? ack);
  if (!core) return head ? `${head}.` : "";
  if (head) return `${head} — ${joinWithAnd ? "ו" : ""}${core}`;
  return subject ? `${subject} — ${core}` : core;
}

/* ───────────────────────────── attachments ───────────────────────────── */

/** upload blocks request a specific kind — their uploads arrive typed and are trusted */
const UPLOAD_BLOCKS = new Set(["photo", "logo", "designUpload", "designAssets", "brandBook"]);
/** kinds a composer upload may carry only as a guess (client-lib guessKind: file-extension heuristics) — re-checked here */
const RECLASSIFY = new Set<AttachmentKind>(["storefront-photo", "design-file"]);
const FILE_KINDS: AttachmentKind[] = ["logo", "storefront-photo", "design-file"];

/**
 * Classify an upload that arrived without a meaningful kind (hero / studio composer):
 * "logo" in the file name or "לוגו" in the user's text → logo; a PDF / AI / EPS / SVG print file → design-file;
 * a wide photo (width > height × 1.2) → storefront-photo; otherwise "other" (the turn then asks).
 */
export function classifyAttachment(a: Pick<Attachment, "name" | "mime" | "width" | "height">, userText = "", siblings = 1): AttachmentKind {
  const name = (a.name ?? "").toLowerCase();
  const mime = (a.mime ?? "").toLowerCase();
  const t = normalize(userText);
  const isPrint = /\.(pdf|ai|eps|svg)$/.test(name) || /(pdf|postscript|illustrator|svg)/.test(mime);
  const isImage = mime.startsWith("image/") && !mime.includes("svg");
  const wide = !!(a.width && a.height && a.width > a.height * 1.2);
  const logoWord = /לוגו/.test(t) && !/(אין\s*(?:לי|לנו)\s*לוגו|בלי\s*לוגו|ללא\s*לוגו)/.test(t);
  if (/logo|לוגו/.test(name)) return "logo";
  if (logoWord && (siblings === 1 || (!wide && !isPrint))) return "logo";
  if (isImage && /(?:תמונ\S*|צילום)\s*(?:של\s*)?ה?(?:חזית|חנות|עסק|קיר)|חזית\s*ה?(?:חנות|עסק)/.test(t)) return "storefront-photo";
  if (isPrint) return "design-file";
  if (/(קובץ\s*(?:מוכן|להדפסה|סגור|העיצוב)|עיצוב\s*מוכן|מוכן\s*להדפסה)/.test(t)) return "design-file";
  if (isImage && wide) return "storefront-photo";
  return "other";
}

function fileKindFromText(text: string): AttachmentKind | undefined {
  const t = normalize(text);
  if (/לוגו/.test(t)) return "logo";
  if (/(חזית|תמונ|צילום)/.test(t)) return "storefront-photo";
  if (/(הדפסה|קובץ|עיצוב)/.test(t)) return "design-file";
  return undefined;
}

const KIND_ACK: Partial<Record<AttachmentKind, [string, string]>> = {
  logo: ["את הלוגו", "קובצי לוגו"],
  "storefront-photo": ["את תמונת החזית", "תמונות חזית"],
  "site-photo": ["את תמונת המיקום", "תמונות מיקום"],
  "brand-book": ["את ספר המותג", "קובצי מותג"],
  "design-file": ["את קובץ העיצוב", "קובצי עיצוב"],
};

/** project effects of the files received this turn + ONE short acknowledgement sentence */
function applyFileEffects(ctx: Ctx, received: Attachment[]) {
  if (!received.length) return;
  if (received.some((a) => a.kind === "brand-book")) ctx.p = mergePatch(ctx.p, { design: { hasBrandBook: true } });
  // a print-ready file defines text and colours ("לפי הקובץ") — no design questions after it
  if (received.some((a) => a.kind === "design-file")) ctx.p = mergePatch(ctx.p, { design: { hasPrintReadyFile: true, needsDesign: false } });
  const kinds = received.map((a) => a.kind);
  const known = uniq(kinds.filter((k) => KIND_ACK[k]));
  if (known.length) {
    const parts = known.map((k) => {
      const n = kinds.filter((x) => x === k).length;
      return n > 1 ? `${n} ${KIND_ACK[k]![1]}` : KIND_ACK[k]![0];
    });
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} ו${parts[parts.length - 1]}` : parts[0];
    ctx.fileAck = `קיבלתי ${list}`;
    ctx.fileDetail = known.includes("design-file") ? "הטקסט והצבעים יהיו לפי הקובץ, והוא ייבדק מקצועית לפני ייצור" : known.includes("storefront-photo") ? "ההדמיה תוצג עליה" : undefined;
  } else if (kinds.length && kinds.every((k) => k === "voice-note")) ctx.fileAck = "תמללתי את ההודעה הקולית";
  if (kinds.includes("other")) {
    ctx.fileKindQuestion = true;
    ctx.pre.push({
      type: "choices",
      id: "file-kind",
      title: "מה צירפתם?",
      layout: "chips",
      options: [
        { id: "logo", label: "לוגו", visual: "upload" },
        { id: "storefront-photo", label: "תמונת חזית", visual: "upload" },
        { id: "design-file", label: "קובץ להדפסה", visual: "upload" },
      ],
    });
  }
}

/* ───────────────────────────── extraction → project ───────────────────────────── */

function dimsSane(p: ProjectSpec, w: number, h: number) {
  const r = dimRange(p);
  return w >= r.min && h >= r.min && w <= r.max && h <= r.max;
}

function applyExtraction(ctx: Ctx, ex: Extraction, lastAsked: string[], text: string) {
  let p = ctx.p;
  const asked = new Set(lastAsked);
  // a bare "כן" / "לא" answers the recommendation that leads the turn — never also its companion question
  const yesNo = (ex.intents.yes || ex.intents.no) && !lastAsked.some((k) => k.startsWith("rec:"));
  const patch: Partial<ProjectSpec> = {};

  // dimensions: conflict / sanity
  const distinct = ex.dims.filter((d, i, arr) => arr.findIndex((x) => x.widthCm === d.widthCm && x.heightCm === d.heightCm) === i);
  if (distinct.length > 1 && !ex.intents.correction) {
    ctx.question = `ציינתם שתי מידות שונות (${distinct.map((d) => fmtDims(d.widthCm, d.heightCm)).join(" ו-")}) — איזו מהן נכונה?`;
    ctx.pre.push({
      type: "choices",
      id: "dims-conflict",
      title: "איזו מידה?",
      layout: "chips",
      options: distinct.slice(0, 4).map((d, i) => ({ id: `d${i}`, label: fmtDims(d.widthCm, d.heightCm), patch: { widthCm: d.widthCm, heightCm: d.heightCm } })),
    });
    ctx.deferred.add("dims");
  } else if (distinct.length) {
    const d = distinct[distinct.length - 1];
    if (dimsSane(p, d.widthCm, d.heightCm)) {
      patch.widthCm = d.widthCm;
      patch.heightCm = d.heightCm;
    } else {
      const r = dimRange(p);
      const options: { id: string; label: string; patch: Partial<ProjectSpec> }[] = [];
      if (d.widthCm < r.min || d.heightCm < r.min) {
        const w = d.widthCm * 100;
        const h = d.heightCm * 100;
        if (dimsSane(p, w, h)) options.push({ id: "as-m", label: `התכוונתי ל-${fmtDims(w, h)}`, patch: { widthCm: w, heightCm: h } });
      } else {
        const w = Math.round(d.widthCm / 100);
        const h = Math.round(d.heightCm / 100);
        if (dimsSane(p, w, h)) options.push({ id: "as-cm", label: `התכוונתי ל-${fmtDims(w, h)}`, patch: { widthCm: w, heightCm: h } });
      }
      options.push({ id: "keep", label: `כן, ${fmtDims(d.widthCm, d.heightCm)}`, patch: { widthCm: d.widthCm, heightCm: d.heightCm, notes: "מידה חריגה — לבדיקת צוות" } });
      ctx.question = `${fmtDims(d.widthCm, d.heightCm)} נשמע ${d.widthCm < r.min || d.heightCm < r.min ? "קטן מאוד" : "גדול מאוד"} לשלט כזה — רציתי לוודא את היחידות.`;
      ctx.pre.push({ type: "choices", id: "dims-clarify", title: "לוודא מידות", layout: "chips", options });
      ctx.deferred.add("dims");
    }
  }
  if (ex.widthCm && !ex.dims.length) patch.widthCm = ex.widthCm;
  if (ex.heightCm && !ex.dims.length) patch.heightCm = ex.heightCm;

  if (ex.quantity) patch.quantity = ex.quantity;
  if (ex.text) patch.text = ex.text;
  if (ex.arrow) patch.arrow = ex.arrow;

  const decal = p.journey === "window-decal";
  if (decal) {
    // a window film: its type sets the material; it is never lit and has no sign "style" or indoor/outdoor choice
    const d: NonNullable<ProjectSpec["decal"]> = {};
    if (ex.decalType) d.type = ex.decalType;
    if (ex.decalSide) d.side = ex.decalSide;
    if (ex.decalPlain) d.plain = true;
    if (ex.text) d.plain = false;
    if (Object.keys(d).length) patch.decal = d;
    patch.style = "window-decal";
    // the vinyl colour of cut lettering ("אותיות לבנות", "בזהב") — printed films take their colours from the file
    const type = ex.decalType ?? p.decal?.type;
    if (ex.vinylColor && type !== "full-print" && type !== "perforated" && type !== "frosted") patch.colors = { foreground: ex.vinylColor, background: ex.vinylColor };
  } else if (ex.material) {
    if (p.journey === "parking" && ex.materialKey === "alucobond") patch.material = "אלוקובונד 3 מ״מ";
    else if (ex.materialKey === "banner-mesh") patch.material = "רשת מאש";
    else patch.material = ex.material;
  }
  if (p.journey !== "parking" && p.journey !== "banner" && !decal) {
    if (ex.style && ex.style !== "window-decal") patch.style = ex.style;
    if (ex.lighting) patch.lighting = ex.lighting;
  }
  if (ex.colorTemperatureK && !decal) {
    patch.colorTemperatureK = ex.colorTemperatureK;
    if (!p.lighting && !patch.lighting && p.journey === "store-sign") patch.lighting = "front";
  }
  if (ex.environment && !decal) patch.environment = ex.environment;
  if (ex.usageNote && p.journey === "banner") patch.notes = ex.usageNote;

  const inst: NonNullable<ProjectSpec["installation"]> = {};
  if (ex.installNeeded !== undefined) inst.needed = ex.installNeeded;
  if (ex.installHeightM !== undefined) inst.heightM = ex.installHeightM;
  if (ex.electricityPoint !== undefined) inst.electricityPoint = ex.electricityPoint;
  if (ex.surface) inst.surface = ex.surface;
  if (ex.city) inst.city = ex.city;
  // short yes/no answers to the question we just asked
  if (yesNo) {
    const yes = !!ex.intents.yes;
    if (asked.has("install") && inst.needed === undefined) inst.needed = yes;
    if (asked.has("installDetails") && isLitP(p) && inst.electricityPoint === undefined && p.installation?.electricityPoint === undefined) inst.electricityPoint = yes;
  }
  if (Object.keys(inst).length) patch.installation = inst;

  const design: NonNullable<ProjectSpec["design"]> = {};
  if (ex.hasPrintReadyFile !== undefined) design.hasPrintReadyFile = ex.hasPrintReadyFile;
  if (ex.needsDesign) design.needsDesign = true;
  if (ex.hasBrandBook !== undefined) design.hasBrandBook = ex.hasBrandBook;
  if (ex.websiteUrl) design.websiteUrl = ex.websiteUrl;
  // "רק הלוגו" / "בלי טקסט": the sign face is the logo alone (M3) — never from a comparison question
  if (ex.logoOnly && !ex.intents.compare && !ex.text && !(decal && ex.decalPlain)) design.logoOnly = true;
  if (yesNo && asked.has("designFile") && design.hasPrintReadyFile === undefined) {
    design.hasPrintReadyFile = !!ex.intents.yes;
    if (ex.intents.no) design.needsDesign = true;
  }
  // an attached print file wins over "צריך עיצוב" wording
  if (hasPrintFile(p)) {
    design.hasPrintReadyFile = true;
    delete design.needsDesign;
  }
  if (Object.keys(design).length) patch.design = design;

  if (ex.businessType) patch.businessType = ex.businessType;
  if (ex.branches) patch.branches = ex.branches;
  if (ex.urgency) patch.urgency = ex.urgency;

  const fin: NonNullable<ProjectSpec["finishing"]> = {};
  if (ex.grommets !== undefined) {
    fin.grommets = ex.grommets;
    if (ex.grommets) fin.hem = true;
  }
  if (ex.grommetsWhere === "top") patch.notes = "טבעות: בצד העליון בלבד";
  if (ex.grommetsWhere === "perimeter") patch.notes = "טבעות: היקפיות";
  if (ex.grommetsWhere === "pole-pocket") {
    fin.hem = true;
    patch.notes = "כיס להשחלת מוט";
  }
  if (ex.reflective !== undefined) fin.reflective = ex.reflective;
  if (ex.mountingHoles !== undefined) fin.mountingHoles = ex.mountingHoles;
  if (ex.doubleSided) fin.doubleSided = true;
  if (((yesNo && ex.intents.no) || /^(בלי|ללא)\s*(תוספות)?$/.test(text.trim())) && asked.has("finishing") && p.journey === "parking") {
    fin.reflective = false;
    fin.mountingHoles = false;
  }
  if (Object.keys(fin).length) patch.finishing = fin;

  // deferrals by text: "אין לי תמונה", "דלג", "נשלח אחר כך"
  if (/(אין\s*(?:לי|לנו)\s*(?:תמונה|צילום)|בלי\s*תמונה)/.test(text)) ctx.deferred.add("photo");
  if (/(אין\s*(?:לי|לנו)\s*(?:לוגו|ספר\s*מותג|אתר))/.test(text) && !design.websiteUrl) {
    if (/לוגו/.test(text)) ctx.deferred.add("logo");
    ctx.deferred.add("designAssets");
    ctx.deferred.add("brandBook");
  }
  if (/^(דלג|תדלג|דלגו|נמשיך|אחר\s*כך|נשלח\s*(?:אחר\s*כך|בהמשך)|לא\s*עכשיו)[\s.!]*$/.test(text.trim()) || (yesNo && ex.intents.no && lastAsked.some((k) => ["photo", "designAssets", "designUpload", "colors", "brandBook", "installCity"].includes(k)))) {
    for (const k of lastAsked) if (!k.startsWith("rec:")) ctx.deferred.add(k);
  }
  if (/(לפי\s*הלוגו|תבחרו\s*אתם|לא\s*משנה)/.test(text) && asked.has("colors")) ctx.deferred.add("colors");

  if (ex.intents.correction) ctx.corrected = true;
  p = mergePatch(p, patch);
  ctx.p = p;
}

function isLitP(p: ProjectSpec) {
  return !!p.lighting && p.lighting !== "none";
}

/** spec facts changed this turn (used to notice that an optional request was answered around) */
function specChanged(a: ProjectSpec, b: ProjectSpec): boolean {
  const pick = (p: ProjectSpec) =>
    JSON.stringify([p.style, p.text, p.widthCm, p.heightCm, p.quantity, p.material, p.lighting, p.colorTemperatureK, p.arrow, p.environment, p.installation, p.design, p.finishing, p.businessType, p.journey, p.decal, p.colors]);
  return pick(a) !== pick(b);
}

function cleanCity(raw: string): string | undefined {
  const t = normalize(raw)
    .replace(/^["'״׳\s]+|["'״׳\s.,!]+$/g, "")
    .trim();
  return t && t.length <= 60 ? t : undefined;
}

function resetForJourney(p: ProjectSpec, journey: Journey): ProjectSpec {
  return {
    id: p.id,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    journey,
    stage: "spec",
    attachments: p.attachments,
    businessType: p.businessType,
    branches: p.branches,
    urgency: p.urgency,
    design: p.design ? { websiteUrl: p.design.websiteUrl, hasBrandBook: p.design.hasBrandBook } : undefined,
    installation: p.installation?.city ? { city: p.installation.city } : undefined,
    engineState: p.engineState,
  };
}

function productOf(p: ProjectSpec): Product | undefined {
  return p.productId ? getProduct(p.productId) : undefined;
}

/** Product label for the spec / quote line: catalog name without parenthetical example text ("('חניה לדיירים בלבד…')"). */
export function productLabel(nameHe: string): string {
  return nameHe
    .replace(/\s*\((?:[^()]*["'׳״«»“”„][^()]*|\s*(?:למשל|לדוגמה|כגון)\b[^()]*)\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
function shortName(product: Product): string {
  return product.nameHe.split(" (")[0];
}

/** "לפי מ״ר (מינימום הזמנה)" → "לפי מ״ר · מינימום הזמנה" (no nested parentheses inside the quote note) */
export function fmtPricingMethod(m: string): string {
  return m
    .replace(/\s*\(\s*\+?\s*([^()]*?)\s*\)/g, " · $1")
    .replace(/\s{2,}/g, " ")
    .trim();
}
function methodPhrase(m: string): string {
  const f = fmtPricingMethod(m);
  return f.startsWith("לפי") ? f : `לפי ${f}`;
}

function applyProduct(ctx: Ctx, product: Product) {
  const p = ctx.p;
  p.productId = product.id;
  p.productName = p.journey === "window-decal" ? DECAL_PRODUCT_NAME : productLabel(product.nameHe);
  p.categoryId = product.categoryId;
  p.orderRoute = product.orderRoute;
  if (!p.style) p.style = styleForProduct(product.id);
  if (!p.environment && product.environment !== "both") p.environment = product.environment;
}

function resolveProduct(ctx: Ctx, ex: Extraction, before: ProjectSpec): Product | undefined {
  const p = ctx.p;
  if (p.journey === "general") {
    const pr = productOf(p);
    if (pr) applyProduct(ctx, pr);
    return pr;
  }
  let pr: Product | undefined;
  const current = productOf(p);
  if (p.journey === "parking") {
    const priv = ex.privateParking || current?.id === PRIVATE_PARKING_PRODUCT;
    pr = productFor("parking", { privateParking: priv });
    p.style = "parking-sign";
  } else if (p.journey === "window-decal") {
    pr = productFor("window-decal");
    p.style = "window-decal";
    p.lighting = "none";
    delete p.colorTemperatureK;
    delete p.environment;
    // the film type writes the material line; a printed film takes its colours from the file, a frosted one has none
    if (p.decal?.type) p.material = DECAL_MATERIAL[p.decal.type];
    if (p.decal?.type && p.decal.type !== "cut-vinyl" && p.colors && !p.colors.accent) delete p.colors;
    if (p.text && p.decal?.plain) p.decal = { ...p.decal, plain: false };
  } else if (p.journey === "banner") {
    const keep = current && current.categoryId === 5 ? current : undefined;
    pr = ex.materialKey === "banner-mesh" ? getProduct(BANNER_MESH_PRODUCT) : ex.materialKey === "banner-blockout" || ex.doubleSided ? getProduct(BANNER_BLOCKOUT_PRODUCT) : (keep ?? productFor("banner"));
    p.style = "banner";
  } else {
    // store sign: a style chosen this turn maps to its catalog product; otherwise keep an explicit product
    const styleChanged = p.style && p.style !== before.style;
    if (styleChanged && p.style && STYLE_PRODUCT[p.style] && (!current || current.id === before.productId)) pr = getProduct(STYLE_PRODUCT[p.style]!);
    else if (current && current.id !== 169) pr = current;
    else pr = productFor("store-sign", { style: p.style });
    if (!p.environment) p.environment = "outdoor";
  }
  if (pr) applyProduct(ctx, pr);
  return pr;
}

type Segment = NonNullable<NonNullable<ProjectSpec["engineState"]>["segment"]>;
function detectSegment(p: ProjectSpec, ex: Extraction, prev?: Segment): Segment {
  if ((p.branches ?? 0) > 1 || ex.chainHint || prev === "chain" || (p.productId && CHAIN_PRODUCTS.includes(p.productId))) return "chain";
  if (ex.segmentHints.procurement || prev === "procurement") return "procurement";
  if (ex.segmentHints.designer || prev === "designer" || (p.design?.hasPrintReadyFile && p.attachments.some((a) => a.kind === "design-file"))) return "designer";
  return "small-business";
}

function humanReasons(p: ProjectSpec, product: Product | undefined, ex: Extraction, segment: Segment): string[] {
  const r: string[] = [];
  if (segment === "chain") r.push("פרויקט רב-סניפי מחייב סקר שטח ותכנון מרוכז");
  if (product?.orderRoute === "measure") r.push(MEASURE_REASON);
  // a window film applied from inside needs no work at height (the catalog's own tip for upper floors)
  const insideFilm = p.journey === "window-decal" && p.decal?.side === "inside";
  if ((p.installation?.heightM ?? 0) > 2.5 && !insideFilm)
    r.push(p.journey === "window-decal" ? "הדבקה מבחוץ בקומה גבוהה — עבודה בגובה" : "התקנה בגובה מעל 2.5 מ׳ — מתקין מוסמך לעבודה בגובה");
  if (isLitP(p) && p.installation?.needed && p.installation?.electricityPoint === false) r.push("שלט מואר ללא נקודת חשמל קיימת");
  if (/(קונסטרוקציה|על\s*הגג|גג\s*המבנה|מנוף|טוטם|עמוד\s*(?:ענק|גבוה))/.test(ex.text ?? "") || (p.notes ?? "").includes("מידה חריגה")) r.push("נדרשת בדיקה הנדסית / קונסטרוקטיבית");
  return uniq(r);
}

/* ───────────────────────────── recommendations ───────────────────────────── */

interface Rec {
  id: string;
  title: string;
  body: string;
  accept: { label: string; patch: Partial<ProjectSpec> };
  decline?: { label: string };
  acceptedFact: string;
  /** applied on decline, only to fields that are still empty (the customer confirmed the current choice) */
  declinePatch?: Partial<ProjectSpec>;
}

interface RecDef {
  id: string;
  /** still meaningful for an offered, unanswered recommendation (product / material unchanged) */
  valid: (p: ProjectSpec, product?: Product) => boolean;
  /** offer it now (may depend on what was said this turn) */
  trigger: (p: ProjectSpec, product: Product | undefined, ex?: Extraction) => boolean;
  build: (p: ProjectSpec) => Rec;
}

const REC_DEFS: RecDef[] = [
  {
    id: "rec-parking-alucobond",
    valid: (p, pr) => pr?.id === 108 && /פח/.test(p.material ?? ""),
    trigger: (p, pr) => pr?.id === 108 && /פח/.test(p.material ?? ""),
    build: (p) => {
      const size = p.widthCm && p.heightCm ? ` במידה ${fmtDims(p.widthCm, p.heightCm)}` : "";
      return {
        id: "rec-parking-alucobond",
        title: "המלצה: אלוקובונד 3 מ״מ במקום פח",
        body: `${size ? `בשלט${size}` : "בשלט חניון"} אנחנו ממליצים על לוח אלוקובונד 3 מ״מ במקום פח — הוא לא מחליד, קל יותר להתקנה ונראה נקי יותר. (אלוקובונד — לוח אלומיניום מרוכב.)`,
        accept: { label: "עוברים לאלוקובונד", patch: { material: "אלוקובונד 3 מ״מ" } },
        decline: { label: "נשארים עם פח" },
        acceptedFact: "אלוקובונד 3 מ״מ",
      };
    },
  },
  {
    id: "rec-banner-mesh",
    valid: (_p, pr) => pr?.id === 64,
    trigger: (p, pr, ex) => pr?.id === 64 && (!!ex?.windExposed || /גדר|שטח פתוח/.test(p.notes ?? "") || (p.environment === "outdoor" && (p.widthCm ?? 0) >= 500)),
    build: () => ({
      id: "rec-banner-mesh",
      title: "המלצה: רשת מאש לאזור חשוף לרוח",
      body: "באזורים חשופי רוח (גדרות ארוכות או קומה גבוהה) עדיפה שמשונית רשת מאש — יריעה מחוררת שמעבירה רוח, כך שהשמשונית לא הופכת למפרש ולא נקרעת.",
      accept: { label: "עוברים לרשת מאש", patch: { productId: BANNER_MESH_PRODUCT, material: "רשת מאש" } },
      decline: { label: "נשארים עם שמשונית רגילה" },
      acceptedFact: "רשת מאש",
      declinePatch: { material: "יריעת PVC רגילה" },
    }),
  },
  {
    id: "rec-lightbox-flex",
    valid: (p, pr) => pr?.id === 2 && (p.widthCm ?? 0) > 300,
    trigger: (p, pr) => pr?.id === 2 && (p.widthCm ?? 0) > 300,
    build: () => ({
      id: "rec-lightbox-flex",
      title: "המלצה: ארגז פלקס ללא תפרים",
      body: "באורך מעל 3 מטר חזית פרספקס דורשת תפר חיבור בין לוחות. ארגז אור עם חזית מתוחה (פלקס) נותן מראה חלק ורציף.",
      accept: { label: "עוברים לארגז פלקס", patch: { productId: 3, material: "חזית פלקס מתוחה" } },
      decline: { label: "נשארים עם פרספקס" },
      acceptedFact: "ארגז אור עם חזית פלקס מתוחה",
      declinePatch: { material: "חזית פרספקס" },
    }),
  },
  {
    id: "rec-halo-darkwall",
    valid: (_p, pr) => pr?.id === 17,
    trigger: (_p, pr, ex) => pr?.id === 17 && !!ex?.darkWall,
    build: () => ({
      id: "rec-halo-darkwall",
      title: "על קיר כהה — תאורה דו-כיוונית",
      body: "על קיר כהה מאוד תאורת הילה נבלעת. אפשר לשלב תאורה דו-כיוונית (חזית וגב) או לוח רקע בהיר מאחורי האותיות.",
      accept: { label: "לשלב תאורה דו-כיוונית", patch: { productId: 18, notes: "תאורה דו-כיוונית — חזית וגב (קיר כהה)" } },
      decline: { label: "להשאיר הילה" },
      acceptedFact: "אותיות מוארות חזית וגב",
    }),
  },
  {
    id: "rec-glass-perspex",
    valid: (_p, pr) => pr?.id === 47,
    trigger: (p, pr) => pr?.id === 47 && (p.installation?.needed === false || p.installation?.surface === "גבס"),
    build: () => ({
      id: "rec-glass-perspex",
      title: "חלופה: פרספקס עם ספייסרים",
      body: "למשלוח מהיר וחסכוני, או להתקנה על קיר גבס רגיש, שלט פרספקס עם ספייסרים הוא חלופה קלה יותר לזכוכית.",
      accept: { label: "עוברים לפרספקס", patch: { productId: 48, material: "פרספקס" } },
      decline: { label: "נשארים עם זכוכית" },
      acceptedFact: "פרספקס עם ספייסרים",
      declinePatch: { material: "זכוכית מחוסמת" },
    }),
  },
  {
    id: "rec-decal-inside",
    valid: (p) => p.journey === "window-decal" && p.decal?.side === "outside" && (p.installation?.heightM ?? 0) > 2.5,
    trigger: (p) => p.journey === "window-decal" && p.decal?.side === "outside" && p.decal.type !== "perforated" && (p.installation?.heightM ?? 0) > 2.5,
    build: (p) => ({
      id: "rec-decal-inside",
      title: "המלצה: הדבקה מצד פנים",
      body: `בקומה גבוהה, הדבקה מצד פנים של החלון — ${decalPrinted(p) ? "בהדפסה בהיפוך ראי" : "בחיתוך בהיפוך ראי"} — חוסכת במת הרמה או סנפלינג, והכיתוב עדיין נקרא נכון מהרחוב.`,
      accept: { label: "עוברים להדבקה מבפנים", patch: { decal: { side: "inside" } } },
      decline: { label: "נשארים עם הדבקה מבחוץ" },
      acceptedFact: "הדבקה מצד פנים, בהיפוך ראי",
    }),
  },
  {
    id: "rec-kappa-pvc",
    valid: (p) => /קאפה/.test(p.material ?? "") && p.environment === "outdoor",
    trigger: (p) => /קאפה/.test(p.material ?? "") && p.environment === "outdoor",
    build: () => ({
      id: "rec-kappa-pvc",
      title: "לחוץ: PVC במקום קאפה",
      body: "קאפה מתאימה לשימוש פנים. לשלט בחוץ עדיף לוח PVC.",
      accept: { label: "עוברים ל-PVC", patch: { material: "PVC" } },
      decline: { label: "להשאיר קאפה" },
      acceptedFact: "PVC",
    }),
  },
];

/** products whose catalog upsell is handled by a professional recommendation above */
const UPSELL_HANDLED = [108, 64, 2, 17, 47, 197];
/** product the customer moves to by accepting a recommendation — its "switch back" upsell would contradict the advice */
const REC_TARGET: Record<string, number> = { "rec-lightbox-flex": 3, "rec-banner-mesh": 66, "rec-halo-darkwall": 18, "rec-glass-perspex": 48 };
const SWITCH_RE = /(מעבר\s*ל|במקום|הפנה\s*ל|הצע\s+(?:ארגז|שלט|אותיות|חלופ)|מוצר\s*\d+)/;

const isAnswered = (ctx: Ctx, id: string) => ctx.answered.has(`${id}:accepted`) || ctx.answered.has(`${id}:declined`);
function markAnswered(ctx: Ctx, id: string, accepted: boolean) {
  ctx.answered.delete(`${id}:accepted`);
  ctx.answered.delete(`${id}:declined`);
  ctx.answered.add(`${id}:${accepted ? "accepted" : "declined"}`);
  ctx.shown.add(id);
}
/** sessions saved before `answered` existed: a recommendation that was offered and not asked last turn counts as answered */
function legacyAnswered(es: NonNullable<ProjectSpec["engineState"]>): string[] {
  const pending = new Set((es.lastAsked ?? []).filter((k) => k.startsWith("rec:")).map((k) => k.slice(4)));
  return (es.shown ?? []).filter((id) => id.startsWith("rec-") && !pending.has(id)).map((id) => `${id}:declined`);
}

function recommendationById(id: string, p: ProjectSpec): Rec | undefined {
  const def = REC_DEFS.find((d) => d.id === id);
  if (def) return def.build(p);
  const m = /^rec-upsell-(\d+)$/.exec(id);
  const pr = m ? getProduct(Number(m[1])) : undefined;
  return pr ? upsellRec(pr) : undefined;
}

function pickRecommendations(p: ProjectSpec, product: Product | undefined, ex: Extraction, ctx: Ctx): { fresh?: Rec; open?: Rec } {
  if (!product && !p.material) return {};
  const fresh = REC_DEFS.find((d) => !ctx.shown.has(d.id) && !isAnswered(ctx, d.id) && d.trigger(p, product, ex));
  const open = REC_DEFS.find((d) => ctx.shown.has(d.id) && !isAnswered(ctx, d.id) && d.valid(p, product));
  return { fresh: fresh?.build(p), open: open?.build(p) };
}

/** Catalog upsell, offered once at summary time — never one that contradicts the size or an accepted recommendation. */
function upsellFor(p: ProjectSpec, product: Product | undefined, ctx: Ctx): Rec | undefined {
  if (!product?.upsell || UPSELL_HANDLED.includes(product.id)) return undefined;
  const id = `rec-upsell-${product.id}`;
  if (ctx.shown.has(id) || isAnswered(ctx, id)) return undefined;
  const u = product.upsell;
  // size-conditional upsells ("במידה של עד 3 מטר…", "באורך … גדול מ-3 מטר"): only when the width is known and matches
  const upTo = /(?:עד|קטן\s*מ-?)\s*(\d+(?:\.\d+)?)\s*מטר/.exec(u);
  const over = /(?:מעל|גדול\s*מ-?)\s*(\d+(?:\.\d+)?)\s*מטר/.exec(u);
  if (upTo && !(p.widthCm && p.widthCm <= parseFloat(upTo[1]) * 100)) return undefined;
  if (over && !(p.widthCm && p.widthCm > parseFloat(over[1]) * 100)) return undefined;
  const reachedByAdvice = Object.entries(REC_TARGET).some(([recId, target]) => target === product.id && ctx.answered.has(`${recId}:accepted`));
  if (reachedByAdvice && SWITCH_RE.test(u)) return undefined;
  return upsellRec(product);
}

function upsellRec(product: Product): Rec {
  const body = (product.upsell ?? "")
    .replace(/^המלצה חכמה לצ'אט:\s*/, "")
    .replace(/,?\s*מוצר\s*\d+/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/(^|[\s–-])הצעת\s/g, "$1אפשר להוסיף ")
    .replace(/(^|[\s–-])הצע\s/g, "$1אפשר לשקול ")
    .replace(/(^|[\s–-])הפנה\s+ל/g, "$1מומלץ לשקול ")
    .replace(/(^|[\s–-])המלץ\s+על\s/g, "$1מומלץ ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return {
    id: `rec-upsell-${product.id}`,
    title: "רעיון לשדרוג",
    body,
    accept: { label: "מעניין — שהצוות יציע", patch: { notes: `לבדוק שדרוג: ${body.slice(0, 140)}` } },
    decline: { label: "לא, תודה" },
    acceptedFact: "ביקשתם לשמוע על השדרוג",
  };
}

function recBlock(r: Rec): UIBlock {
  return { type: "recommendation", id: r.id, title: r.title, body: r.body, accept: r.accept, decline: r.decline };
}

function onlyMissing(p: ProjectSpec, patch: Partial<ProjectSpec>): Partial<ProjectSpec> {
  return Object.fromEntries(Object.entries(patch).filter(([k]) => (p as unknown as Record<string, unknown>)[k] === undefined)) as Partial<ProjectSpec>;
}

/* ───────────────────────────── special turns ───────────────────────────── */

function journeyChoices(): UIBlock {
  return {
    type: "choices",
    id: "journey",
    title: "במה נתחיל?",
    layout: "cards",
    options: [
      { id: "store-sign", label: "שלט לחנות / לעסק", description: "חזית, אותיות, ארגז אור", visual: "channel-letters", patch: { journey: "store-sign" } },
      { id: "banner", label: "שמשונית", description: "יריעה מודפסת עם טבעות — לגדר, חזית או אירוע", visual: "banner", patch: { journey: "banner" } },
      { id: "parking", label: "שילוט לחניון", description: "כניסה, יציאה, חצים, חניה לדיירים", visual: "parking-sign", patch: { journey: "parking" } },
      { id: "window-decal", label: "מדבקות לחלון ראווה", description: "חיתוך ויניל, הדפסה, חלבי או מחורר", visual: "window-decal", patch: { journey: "window-decal" } },
      { id: "unknown", label: "לא בטוחים מה מתאים", description: "נמליץ לפי המטרה", visual: "unknown" },
    ],
  };
}

function goalChoices(): UIBlock {
  return {
    type: "choices",
    id: "goal",
    title: "מה המטרה העיקרית?",
    layout: "cards",
    options: [
      { id: "storefront", label: "שיראו את העסק מרחוק", description: "שלט חזית — ארגז אור, אותיות או לוח", visual: "channel-letters", patch: { journey: "store-sign" } },
      { id: "temporary", label: "פרסום זמני / מבצע / אירוע", description: "שמשונית מודפסת — מהיר ומשתלם", visual: "banner", patch: { journey: "banner" } },
      { id: "wayfinding", label: "הכוונה בחניון או במבנה", description: "כניסה, יציאה, חצים", visual: "parking-sign", patch: { journey: "parking" } },
      { id: "window", label: "מיתוג החלון / הוויטרינה", description: "מדבקות לזכוכית — שם העסק, מבצע או פרטיות", visual: "window-decal", patch: { journey: "window-decal" } },
      { id: "office", label: "שלט כניסה למשרד / קליניקה", description: "זכוכית או פרספקס עם ספייסרים", visual: "glass-spacers", patch: { journey: "general", productId: 47, style: "glass-spacers", environment: "indoor" } },
      { id: "chain", label: "שילוט לרשת סניפים", description: "הסבת מיתוג, סקר שטח, פריסה ארצית", visual: "unknown", patch: { journey: "general", productId: 151 } },
    ],
  };
}

/** the three common storefront options side by side (compare.ts keeps the original table) */
function storefrontComparison(): UIBlock {
  return styleComparison();
}

function handoffBlock(reason?: string): UIBlock {
  return { type: "handoff", id: "handoff", title: "לדבר עם מומחה מאגרית", reason: reason ?? `אפשר גם להתקשר: ${business.phone.display}` };
}

/** the quote form is live = it is in the latest assistant message (older blocks collapse in the UI) */
function quoteFormLive(req: ChatRequest, p: ProjectSpec, shown: Set<string>): boolean {
  const lastAssistant = [...req.history].reverse().find((m) => m.role === "assistant");
  if (lastAssistant) return (lastAssistant.ui ?? []).some((b) => b?.type === "quote-form");
  return shown.has("quote-form") && (p.stage === "summary" || p.stage === "quote-requested"); // resumed project, no history
}

function finishPlan(req: ChatRequest, p: ProjectSpec, ctx: Ctx, text: string, blocks: UIBlock[], suggestions: string[], now: string, askedKeys: string[] = [], extra: Partial<Plan> = {}): Plan {
  p.updatedAt = now;
  p.engineState = {
    ...(p.engineState ?? {}),
    lastAsked: askedKeys.slice(0, 10),
    shown: [...ctx.shown].slice(-60),
    deferred: [...ctx.deferred].slice(0, 30),
    answered: [...ctx.answered].slice(-30),
    turns: (p.engineState?.turns ?? 0) + 1,
  };
  const message = isolateMessage({ id: `a_${nanoid(10)}`, role: "assistant", text, ui: dedupeBlocks(blocks), createdAt: now });
  return {
    response: { messages: [message], project: p, suggestions: uniq(suggestions).slice(0, 4), engine: { mode: "local-rules", latencyMs: 0 } },
    understood: p,
    candidates: [],
    asked: askedKeys,
    askPrompt: text,
    firstTurn: ctx.firstTurn,
    ...extra,
  };
}

function discovery(req: ChatRequest, p: ProjectSpec, ctx: Ctx, _opts: PlanOpts, now: string, lead?: string, unknown = false, candidates: Product[] = [], ex?: Extraction): Plan {
  const firstTurn = ctx.firstTurn;
  const blocks: UIBlock[] = [...ctx.pre];
  let core: string;
  let extra: string | undefined;
  if (unknown) {
    core = lead ?? "בואו נמצא יחד את הפתרון — מה השלט צריך לעשות בשבילכם?";
    blocks.push(goalChoices());
    if (ex?.businessType) {
      extra = `ל${ex.businessType} — הנה השוואה קצרה בין שלוש אפשרויות נפוצות לחזית.`;
      blocks.push(storefrontComparison());
    }
  } else {
    core = lead ?? (firstTurn ? "ספרו לי מה תרצו לשלט — במילים שלכם, בהקלטה קולית או בבחירה כאן:" : "במה נתחיל?");
    blocks.push(journeyChoices());
    if (candidates.length) {
      blocks.push({
        type: "choices",
        id: "catalog",
        title: "אולי התכוונתם לאחד מאלה?",
        layout: "chips",
        options: candidates.slice(0, 3).map((c) => ({ id: String(c.id), label: shortName(c), patch: { journey: "general" as const, productId: c.id } })),
      });
    }
  }
  blocks.push(...ctx.post);
  const parts: string[] = [];
  if (firstTurn) {
    // ≤ 2 sentences: greeting with AI disclosure + one sentence (a file question wins over the general lead)
    parts.push(GREETING, ctx.fileKindQuestion ? `${ctx.fileAck ? `${ctx.fileAck}, ו` : ""}${FILE_KIND_QUESTION.replace(/^קיבלתי — /, "קיבלתי קובץ — ")}` : composeFirstLine(ctx.fileAck, undefined, core, false, ""));
  } else {
    if (ctx.fileAck) parts.push(`${ctx.fileAck}${ctx.fileDetail ? ` — ${ctx.fileDetail}` : ""}.`);
    if (ctx.fileKindQuestion) parts.push(FILE_KIND_QUESTION);
    parts.push(...ctx.lines, core);
    if (extra) parts.push(extra);
  }
  p.stage = "discover";
  p.missing = ["סוג השלט"];
  const asked = [unknown ? "goal" : "journey", ...(ctx.fileKindQuestion ? ["file-kind"] : [])];
  return finishPlan(req, p, ctx, parts.filter(Boolean).join("\n"), blocks, ["אני צריך שלט לחנות", "אני רוצה להזמין שמשונית", "אני צריך שלטים לחניון", "אני לא יודע איזה שלט מתאים לי"], now, asked);
}

function outOfScope(req: ChatRequest, p: ProjectSpec, ctx: Ctx, _opts: PlanOpts, now: string, kind: "billboard" | "digital"): Plan {
  const text =
    kind === "billboard"
      ? "בכנות: שילוט חוצות פרסומי (בילבורדים) אינו בתחום של מאגרית מימד — אבל אם המטרה היא נראות גדולה לעסק, שמשונית בפורמט רחב על הגדר או החזית, או שלט חזית מואר, יכולים לעשות את העבודה."
      : "בכנות: שילוט אלקטרוני ומסכים דיגיטליים אינם בתחום של מאגרית מימד — אבל אם המטרה היא שלט שבולט גם בלילה, שילוט מואר (ארגז אור, אותיות מוארות או ניאון LED) הוא בדיוק התחום שלנו.";
  const options =
    kind === "billboard"
      ? [
          { id: "banner", label: "שמשונית בפורמט רחב", visual: "banner" as const, patch: { journey: "banner" as const } },
          { id: "store-sign", label: "שלט חזית מואר", visual: "lightbox" as const, patch: { journey: "store-sign" as const } },
        ]
      : [
          { id: "lightbox", label: "ארגז אור", visual: "lightbox" as const, patch: { journey: "store-sign" as const, style: "lightbox" as const, lighting: "internal" as const, productId: 2 } },
          { id: "channel-letters", label: "אותיות מוארות", visual: "channel-letters" as const, patch: { journey: "store-sign" as const, style: "channel-letters" as const, lighting: "front" as const, productId: 16 } },
          { id: "neon", label: "ניאון LED", visual: "neon-flex" as const, patch: { journey: "general" as const, style: "neon-flex" as const, productId: 26 } },
        ];
  const blocks: UIBlock[] = [{ type: "choices", id: "alternatives", title: "מה שכן נוכל לעשות", layout: "cards", options }];
  return finishPlan(req, p, ctx, [ctx.firstTurn ? TRANSPARENCY : "", text].filter(Boolean).join("\n"), blocks, ["שמשונית", "שלט מואר לחזית"], now, [], { terminal: true });
}

type Delivery = "sent" | "mocked" | "unknown";
/**
 * How the lead was delivered — reported by the UI with the quote-form submit action: `optionId` "sent" | "mocked",
 * or the label it writes ("שלחתי בקשה להצעת מחיר" when really sent, "… (מצב הדגמה)" when demo-stored).
 */
function deliveryOf(action: UserAction): Delivery {
  if (action.optionId === "sent") return "sent";
  if (action.optionId === "mocked" || action.optionId === "demo") return "mocked";
  const l = (action.label ?? "").trim();
  if (/הדגמה|demo|mock/i.test(l)) return "mocked";
  if (l === "שלחתי בקשה להצעת מחיר") return "sent";
  return "unknown";
}

function quoteRequested(req: ChatRequest, p: ProjectSpec, ctx: Ctx, opts: PlanOpts, now: string, delivery: Delivery): Plan {
  const product = productOf(p);
  const pricing = opts.pricing.quote(p, product);
  const phone = business.phone.display;
  // never claim it was sent unless the lead API confirmed real delivery
  const lines =
    delivery === "sent"
      ? [
          "תודה! הבקשה נשלחה לצוות מאגרית.",
          "מה קורה עכשיו:",
          "1. מומחה מאגרית עובר על המפרט, הקבצים וההדמיה.",
          `2. הצעת המחיר תוכן ${methodPhrase(pricing.pricingMethod)}${p.orderRoute === "measure" ? ", ובפרויקט כזה — בתיאום מדידה בשטח" : ""}.`,
          `3. ${business.statedTerms.approvalFlow}.`,
          "שום דבר לא יוצא לייצור ואין חיוב בלי אישור שלכם. אפשר להמשיך לעדכן כאן פרטים בינתיים.",
        ]
      : delivery === "mocked"
        ? // m1: the form's own delivery card (role=status) already says "מצב הדגמה" with its phone / WhatsApp actions —
          // the reply does not restate it: one short next-step line
          [`המפרט שמור כאן — אפשר להמשיך לעדכן פרטים או להוסיף קובץ; לפנייה מיידית: ${phone} או וואטסאפ.`]
        : [
            "הבקשה נשמרה במצב הדגמה — לא נשלח מייל בפועל, והצוות לא קיבל הודעה.",
            `לפנייה אמיתית התקשרו ל-${phone}; המפרט שאספנו כאן שמור, ואפשר להמשיך לעדכן אותו.`,
          ];
  p.stage = "quote-requested";
  const blocks: UIBlock[] =
    delivery === "sent"
      ? [{ type: "notice", id: "quote-ack", tone: "success", text: "בקשת הצעת המחיר נשלחה לצוות מאגרית ותיבדק לפני הכנת ההצעה." }]
      : delivery === "mocked"
        ? []
        : [{ type: "notice", id: "quote-ack", tone: "warning", text: `נשמר במצב הדגמה — הצוות לא קיבל הודעה. לפנייה אמיתית: ${phone}.` }];
  if (p.needsHuman && !ctx.shown.has("handoff-shown")) {
    ctx.shown.add("handoff-shown");
    blocks.push(handoffBlock(p.humanReason));
  }
  return finishPlan(req, p, ctx, lines.join("\n"), blocks, ["להוסיף קובץ", "לשנות פרט"], now, [], { terminal: true, product });
}

/* ───────────────────────────── copy helpers ───────────────────────────── */

function journeyIntro(p: ProjectSpec, product: Product | undefined, shown: Set<string>): string | undefined {
  if (!product) return undefined;
  const key = p.journey === "general" ? `intro-${product.id}` : `intro-${p.journey}`;
  if (shown.has(key)) return undefined;
  shown.add(key);
  if (!p.engineState?.turns && !p.engineState?.shown?.length && !shown.has("intro-seen")) {
    // first turn: the two-sentence cap leaves no room for the product intro — the workspace shows it
    shown.add("intro-seen");
  }
  const route = product.orderRoute ? routeLabels[product.orderRoute].short : "";
  if (p.journey === "parking") return `${productLabel(product.nameHe)} — ${route}.`;
  if (p.journey === "banner") return `${productLabel(product.nameHe).replace(" (עם תפירה וטבעות)", "")} — יריעה מודפסת עם הלחמת שוליים וטבעות. מסלול: ${route}.`;
  if (p.journey === "store-sign" && product.id === 169) return "שלט ראשי לחנות — נבנה אותו יחד: סוג, מידות, תאורה והתקנה, ונציג הדמיה על החזית שלכם.";
  if (p.journey === "window-decal") return `${DECAL_PRODUCT_NAME} — נגדיר יחד את סוג המדבקה, מידות הזגוגיות וצד ההדבקה, ונציג הדמיה על הזכוכית. מסלול: ${route}.`;
  return `${productLabel(product.nameHe)} — מסלול: ${route}.`;
}

function ackFacts(before: ProjectSpec, p: ProjectSpec, ctx: Ctx): string | undefined {
  const f: string[] = [...ctx.facts];
  const decal = p.journey === "window-decal";
  const noun =
    p.journey === "banner" ? ["שמשונית אחת", "שמשוניות"] : decal ? ["זגוגית אחת", "זגוגיות"] : p.journey === "parking" || p.journey === "store-sign" ? ["שלט אחד", "שלטים"] : ["יחידה אחת", "יחידות"];
  if (decal && p.decal?.type && p.decal.type !== before.decal?.type) f.push(DECAL_TYPE_LABEL[p.decal.type]);
  if (p.quantity && p.quantity !== before.quantity) f.push(p.quantity === 1 ? noun[0] : `${p.quantity} ${noun[1]}`);
  if (p.widthCm && p.heightCm && (p.widthCm !== before.widthCm || p.heightCm !== before.heightCm)) f.push(fmtDims(p.widthCm, p.heightCm));
  if (p.text && p.text !== before.text) f.push(`כיתוב "${p.text}"${p.arrow && p.arrow !== "none" ? ` עם ${ARROW_LABEL[p.arrow]}` : ""}`);
  else if (p.design?.logoOnly && !before.design?.logoOnly) f.push("רק הלוגו, בלי טקסט");
  else if (p.arrow && p.arrow !== before.arrow) f.push(ARROW_LABEL[p.arrow]);
  if (p.material && p.material !== before.material && !decal && !f.some((x) => x.includes(p.material!))) f.push(p.material);
  if (decal && p.decal?.plain && !before.decal?.plain) f.push("חלבי חלק, בלי כיתוב");
  if (decal && p.decal?.side && p.decal.side !== before.decal?.side) f.push(p.decal.side === "inside" ? "הדבקה מבפנים" : "הדבקה מבחוץ");
  if (decal && p.colors?.foreground && p.colors.foreground !== before.colors?.foreground) {
    const c = DECAL_VINYL_COLORS.find((x) => x.value.toLowerCase() === p.colors!.foreground.toLowerCase());
    if (c) f.push(`ויניל ב${c.name}`);
  }
  if (p.style && p.style !== before.style && p.journey === "store-sign") f.push(STYLE_LABEL[p.style]);
  if (p.colorTemperatureK && p.colorTemperatureK !== before.colorTemperatureK) f.push(`${p.colorTemperatureK}K`);
  if (p.installation?.needed !== undefined && p.installation.needed !== before.installation?.needed)
    f.push(decal ? (p.installation.needed ? "כולל הדבקה" : "בלי הדבקה — משלוח / איסוף") : p.installation.needed ? "כולל התקנה" : "בלי התקנה");
  if (p.installation?.heightM !== undefined && p.installation.heightM !== before.installation?.heightM)
    f.push(decal ? (p.installation.heightM > 2.5 ? "קומה ראשונה ומעלה" : "קומת קרקע") : `גובה התקנה ~${p.installation.heightM} מ׳`);
  if (p.installation?.electricityPoint !== undefined && p.installation.electricityPoint !== before.installation?.electricityPoint) f.push(p.installation.electricityPoint ? "יש נקודת חשמל" : "אין נקודת חשמל");
  if (p.installation?.city && p.installation.city !== before.installation?.city) f.push(`התקנה ב${p.installation.city.replace(/^ב(?=ב)/, "")}`);
  if (p.businessType && p.businessType !== before.businessType) f.push(p.businessType);
  if (p.branches && p.branches !== before.branches && p.branches > 1) f.push(`${p.branches} סניפים`);
  if (p.design?.websiteUrl && p.design.websiteUrl !== before.design?.websiteUrl) f.push("כתובת האתר");
  if (p.journey === "banner" && p.environment && p.environment !== before.environment) f.push(p.environment === "indoor" ? "תלייה בפנים" : /גדר/.test(p.notes ?? "") ? "תלייה על גדר" : "תלייה בחוץ");
  if (p.finishing?.grommets !== undefined && p.finishing.grommets !== before.finishing?.grommets) f.push(p.finishing.grommets ? "עם טבעות" : "בלי טבעות");
  if (p.finishing?.reflective && !before.finishing?.reflective) f.push("מחזיר אור");
  if (p.finishing?.mountingHoles && !before.finishing?.mountingHoles) f.push("חורי עיגון");
  if (!f.length) return undefined;
  const changedExisting =
    (before.material && p.material !== before.material) ||
    (before.widthCm && p.widthCm !== before.widthCm) ||
    (before.text && p.text !== before.text) ||
    (before.quantity && p.quantity !== before.quantity) ||
    (before.style && p.style !== before.style) ||
    (before.decal?.type && p.decal?.type !== before.decal.type) ||
    (before.decal?.side && p.decal?.side !== before.decal.side);
  return `${ctx.corrected || changedExisting ? "עדכנתי" : "רשמתי"}: ${uniq(f).join(" · ")}.`;
}

function stageFor(asked: string[], vizShown: boolean): ProjectSpec["stage"] {
  const k = asked.find((x) => !x.startsWith("rec:"));
  if (k && ["designFile", "designUpload", "designAssets", "colors", "brandBook"].includes(k)) return "design";
  if (!k && vizShown) return "visualize";
  return "spec";
}

/* ───────────────────────────── missing details (review round 2, m2) ───────────────────────────── */

/** pricing inputs (pricingInputsMissing) → the slot that answers them; null = not a customer input / optional */
const PRICING_SLOT: Record<string, SlotKey | null> = {
  "סוג השלט": "style",
  מידות: "dims",
  כמות: "quantity",
  "הכיתוב / הלוגו (מספר וגובה האותיות)": "text",
  "התקנה או משלוח": "install",
  "מספר סניפים ופריסה": "branches",
  "עיר ההתקנה": null, // optional: asked once, never blocks the summary
  "מדידה בשטח ע״י צוות מאגרית": null, // a step of the process (the hand-off line says so), not something the customer gives
};

/**
 * What is still missing before a quote request — ONE list for the chat ("חסר עוד…"), `project.missing` (workspace,
 * project page) and the summary: the journey's required slots + the pricing inputs the customer can still give.
 */
export function computeMissing(p: ProjectSpec, product: Product | undefined, defs: SlotDef[]): string[] {
  const out = defs.filter((d) => d.required && !d.filled(p)).map((d) => d.label);
  const add = (label: string) => {
    if (!out.includes(label)) out.push(label);
  };
  for (const item of pricingInputsMissing(p, product)) {
    const key = PRICING_SLOT[item];
    if (key === null) continue;
    if (key === undefined) add(item);
    else {
      // the journey's own wording when it has one (a decal's quantity is "מספר זגוגיות")
      const def = defs.find((d) => d.key === key) ?? SLOT_DEFS[key];
      if (!def.filled(p)) add(def.label);
    }
  }
  // a banner's installation / delivery choice is open until decided (assumed — and stated — at the summary)
  if (p.journey === "banner" && p.installation?.needed === undefined) add(SLOT_DEFS.install.label);
  return out;
}

/** the summary's price sentence: how the price is set — never "צריך עוד…" next to "סיימנו" (that list is `missing`) */
function summaryPricingLine(pricing: PricingResult, missing: string[]): string {
  if (pricing.status === "estimate") return pricing.explanation;
  return `המחיר נקבע ${methodPhrase(pricing.pricingMethod)}; הצעת המחיר תוכן ע״י צוות מאגרית לאחר ${missing.length ? "השלמת המפרט ובדיקתו" : "בדיקת המפרט"} — לא מוצג כאן מחיר אוטומטי.`;
}

/* ───────────────────────────── bidi (review round 2, M5) ───────────────────────────── */

/**
 * Every "W×H" / range in the engine's own words keeps width-first order in an RTL line (LTR isolate). Only display
 * strings — never patches or input values (those become spec fields and reach the lead API, which rejects bidi controls).
 */
function isolateMessage(m: ChatMessage): ChatMessage {
  return { ...m, text: isolateNumberRuns(m.text), ui: m.ui?.map(isolateBlock) };
}

function isolateBlock(b: UIBlock): UIBlock {
  const iso = isolateNumberRuns;
  const opt = <T extends { label: string; description?: string }>(o: T): T => ({ ...o, label: iso(o.label), description: o.description && iso(o.description) });
  switch (b.type) {
    case "choices":
      return { ...b, title: iso(b.title), options: b.options.map(opt) };
    case "material-picker":
      return { ...b, title: iso(b.title), options: b.options.map((o) => ({ ...opt(o), pros: o.pros?.map(iso), cons: o.cons?.map(iso) })) };
    case "dimensions":
      return { ...b, title: iso(b.title), hint: b.hint && iso(b.hint), presets: b.presets?.map((x) => ({ ...x, label: iso(x.label) })) };
    case "recommendation":
      return { ...b, title: iso(b.title), body: iso(b.body), accept: { ...b.accept, label: iso(b.accept.label) }, decline: b.decline && { label: iso(b.decline.label) } };
    case "comparison":
      return { ...b, title: iso(b.title), columns: b.columns.map(iso), rows: b.rows.map((r) => ({ label: iso(r.label), values: r.values.map(iso) })) };
    case "upload-request":
      return { ...b, title: iso(b.title), hint: b.hint && iso(b.hint) };
    case "text-content":
      return { ...b, title: iso(b.title), placeholder: b.placeholder && iso(b.placeholder) };
    case "visualization":
      return { ...b, title: b.title && iso(b.title), caption: b.caption && iso(b.caption) };
    case "quote-form":
      return { ...b, title: iso(b.title), note: b.note && iso(b.note) };
    case "handoff":
      return { ...b, title: iso(b.title), reason: b.reason && iso(b.reason) };
    case "notice":
      return { ...b, text: iso(b.text) };
    default:
      return { ...b, title: iso(b.title) };
  }
}

function dedupeBlocks(blocks: UIBlock[]): UIBlock[] {
  const seen = new Set<string>();
  return blocks.filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true)));
}
function uniq<T>(a: T[]): T[] {
  return [...new Set(a)];
}

export { SLOT_DEFS };
export type { SlotKey };
