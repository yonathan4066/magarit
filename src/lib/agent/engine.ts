/**
 * Magarit Studio conversation engine — stateless turn function.
 *
 *   runTurn(req) → assistant message (text + Generative-UI blocks) + updated project + quick replies.
 *
 * Layering (D-010):
 *   1. Deterministic local engine (NLU → catalog retrieval → slot policy → business rules) — ALWAYS available ("local-rules").
 *   2. Optional LLM adapter (Claude) for language understanding + wording. Its output is schema-validated and merged into the
 *      same deterministic pipeline; pricing, routing and handoff stay in code. Any LLM error/timeout → local fallback.
 */
import { nanoid } from "nanoid";
import { getProduct, routeLabels, type Product } from "@/lib/catalog";
import { business, nationalProjects } from "@/lib/site";
import { getPricingProvider, type PricingProvider } from "@/lib/pricing";
import { extract, fmtDims, type Extraction } from "./nlu";
import { BANNER_BLOCKOUT_PRODUCT, BANNER_MESH_PRODUCT, CHAIN_PRODUCTS, PRIVATE_PARKING_PRODUCT, STYLE_PRODUCT, productFor, searchCatalog } from "./retrieval";
import { specPatchSchema, type SpecPatch } from "./schema";
import { BLOCK_TO_SLOT, PAIRS, askFor, dimRange, slotsFor, styleForProduct, type Ask, type SlotKey } from "./slots";
import { printFileRequirements } from "./knowledge";
import type { ChatMessage, ChatRequest, ChatResponse, Journey, ProjectSpec, SignStyle, UIBlock } from "./types";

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
    if (msg && out.text && isSafeAssistantText(out.text) && sameList(merged.asked, local.asked)) {
      msg.text = out.text.trim();
    }
    const extra = (out.extraBlocks ?? []).filter((b) => b.type === "comparison" || b.type === "notice").slice(0, 1);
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
};
const ARROW_LABEL: Record<string, string> = { left: "חץ שמאלה", right: "חץ ימינה", up: "חץ ישר", down: "חץ למטה", "up-left": "חץ אלכסוני שמאלה", "up-right": "חץ אלכסוני ימינה", none: "בלי חץ" };
const JOURNEY_LABEL: Record<Journey, string> = { "store-sign": "שלט לחנות", banner: "שמשונית", parking: "שילוט לחניון", general: "שילוט" };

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
    } else if (v && typeof v === "object" && !Array.isArray(v) && ["finishing", "installation", "design", "colors"].includes(k)) {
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
  const parsed = specPatchSchema.partial().safeParse(raw);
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
  lead: string[]; // first lines (journey switch etc.)
  lines: string[]; // explanatory lines before the question
  pre: UIBlock[]; // blocks before questions (notices, recommendations, viz)
  post: UIBlock[]; // blocks after questions (handoff, quote form)
  suggestions: string[];
  facts: string[];
  corrected: boolean;
}

export function planTurn(req: ChatRequest, opts: PlanOpts): Plan {
  const now = new Date().toISOString();
  let p: ProjectSpec = clone(req.project);
  p.attachments = Array.isArray(p.attachments) ? p.attachments : [];
  const es = p.engineState ?? {};
  const before = clone(p);
  const ctx: Ctx = {
    p,
    shown: new Set(es.shown ?? []),
    deferred: new Set(es.deferred ?? []),
    lead: [],
    lines: [],
    pre: [],
    post: [],
    suggestions: [],
    facts: [],
    corrected: false,
  };
  const lastAsked = es.lastAsked ?? [];
  const firstTurn = !req.history.some((m) => m.role === "assistant") && !es.turns; // resumed project (history lost) → no re-greeting
  const action = req.action;
  let showComparison = false;
  let explicitHandoff = false;
  let wantsQuoteForm = false;

  /* ── 1. structured action from the UI ── */
  if (action) {
    const patch = sanitizeClientPatch(action.patch);
    if (action.blockId === "quote-form" && (action.type === "submit" || patch.stage === "quote-requested")) {
      return quoteRequested(req, mergePatch(p, { ...patch, stage: "quote-requested" }), ctx, opts, now);
    }
    if (action.type === "skip" || action.type === "decline") {
      const slotKey = BLOCK_TO_SLOT[action.blockId];
      if (slotKey) ctx.deferred.add(slotKey);
      if (action.blockId.startsWith("rec-")) ctx.shown.add(action.blockId);
    } else {
      if (action.blockId.startsWith("rec-")) ctx.shown.add(action.blockId);
      if (action.blockId === "handoff") explicitHandoff = true;
      if ((action.blockId === "style" || action.blockId === "journey" || action.blockId === "goal") && action.optionId === "unknown") showComparison = true;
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

  /* ── 2. attachments ── */
  const incoming = req.message?.attachments ?? [];
  const transcripts: string[] = [];
  for (const a of incoming) {
    if (!p.attachments.some((x) => x.id === a.id)) p.attachments.push(a);
    if (a.transcript) transcripts.push(a.transcript);
    if (a.kind === "storefront-photo" || a.kind === "site-photo") ctx.lines.push(a.kind === "storefront-photo" ? "קיבלתי את תמונת החזית — ההדמיה תוצג עליה." : "קיבלתי את תמונת המיקום.");
    if (a.kind === "logo") ctx.lines.push("קיבלתי את הלוגו.");
    if (a.kind === "brand-book") p = mergePatch(p, { design: { hasBrandBook: true } });
    if (a.kind === "design-file") {
      p = mergePatch(p, { design: { hasPrintReadyFile: true } });
      ctx.lines.push(`קיבלתי את הקובץ. ${printFileRequirements.reviewNote}`);
    }
    if (a.warnings?.length) {
      ctx.pre.push({
        type: "notice",
        id: `file-${a.id}`.slice(0, 60),
        tone: "warning",
        text: `${a.name}: ${a.warnings.join("; ")}. להדפסה איכותית עדיף קובץ וקטורי (AI / PDF / SVG) או תמונה ברזולוציה גבוהה יותר — ואם אין, צוות מאגרית יבדוק מה אפשר לעשות עם הקיים.`,
      });
    }
  }
  if (incoming.length && incoming.every((a) => a.kind === "voice-note") && transcripts.length) ctx.lines.push("תמללתי את ההודעה הקולית.");

  /* ── 3. language understanding ── */
  const text = [req.message?.text ?? "", ...transcripts].join(" ").trim();
  const ex: Extraction = extract(text, { lastAsked, journey: p.journey });
  ctx.corrected = !!ex.intents.correction;

  if (ex.intents.restart && text) {
    const fresh: ProjectSpec = { id: p.id, createdAt: p.createdAt, updatedAt: now, journey: "general", stage: "discover", attachments: [] };
    return discovery(req, fresh, { ...ctx, p: fresh, shown: new Set(), deferred: new Set() }, opts, now, "מתחילים מחדש. ספרו לי מה תרצו לשלט — במילים שלכם.");
  }

  if (ex.intents.outOfScope) return outOfScope(req, p, ctx, opts, now, ex.intents.outOfScope);

  // journey (with mid-flow change of mind)
  if (ex.journey && ex.journey !== p.journey) {
    const strong = ex.journeyScores[ex.journey as Exclude<Journey, "general">] >= 4 || ex.intents.correction || p.journey === "general";
    if (strong) {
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
    const llm = specPatchSchema.safeParse(opts.llmPatch);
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

  // yes/no to a pending recommendation
  const pendingRec = lastAsked.find((k) => k.startsWith("rec:"));
  if (pendingRec && (ex.intents.yes || ex.intents.no)) {
    const recId = pendingRec.slice(4);
    const rec = recommendationById(recId, p, productOf(p));
    ctx.shown.add(recId);
    if (rec && ex.intents.yes) {
      p = mergePatch(p, rec.accept.patch);
      ctx.facts.push(rec.acceptedFact);
    }
  }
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
    }
    const lead = explicitHandoff
      ? `בשמחה — אפשר להשאיר פרטים ונציג מאגרית יחזור אליכם, או להתקשר ישירות: ${business.phone.display}. בינתיים, ספרו לי במה מדובר כדי שהנציג יגיע מוכן:`
      : ex.intents.unknownNeed || showComparison
        ? "בואו נמצא יחד את הפתרון. מה השלט צריך לעשות בשבילכם?"
        : ex.intents.visualization
          ? "אשמח להראות הדמיה. קודם — איזה שלט נדמיין?"
          : ex.intents.quote
            ? "כדי להכין הצעת מחיר מדויקת, נבין קודם מה צריך — זה לוקח כמה שאלות קצרות. במה מדובר?"
            : text && !ex.intents.greeting && !firstTurn
              ? "לא בטוח שהבנתי עד הסוף. במה מדובר?"
              : undefined;
    const showCandidates = !ex.intents.quote && !ex.intents.visualization && !ex.intents.greeting && (hits[0]?.score ?? 0) >= 2;
    return discovery(req, p, ctx, opts, now, lead, ex.intents.unknownNeed || showComparison || !!ex.businessType, showCandidates ? candidates : [], ex);
  }

  /* ── 5. segment ── */
  const segment = detectSegment(p, ex, es.segment);
  if (segment === "chain" && !ctx.shown.has("chain")) {
    ctx.shown.add("chain");
    const ref = nationalProjects.slice(0, 1).map((x) => `${x.summary.replace("החלפת", "החלפנו את")} של ${x.client}`)[0];
    ctx.lines.push(
      `פרויקטים רב-סניפיים הם תחום שבו למאגרית ניסיון מוכח — למשל ${ref ?? "הסבות מיתוג ארציות"}, ופרויקטים בפריסה ארצית גם עבור ${nationalProjects.slice(1).map((x) => x.client).join(", ")}. פרויקט כזה מתחיל בסקר שטח ומנוהל ע״י מומחה.`,
    );
    ctx.pre.push({
      type: "choices",
      id: "chain-service",
      title: "שירותים לרשתות",
      layout: "cards",
      options: CHAIN_PRODUCTS.map((id) => getProduct(id)).filter((x): x is Product => !!x).map((x) => ({ id: String(x.id), label: x.nameHe, visual: "unknown" as const, patch: { productId: x.id } })),
    });
  }
  if (segment === "designer" && !ctx.shown.has("designer")) {
    ctx.shown.add("designer");
    ctx.lines.push("אם יש לכם קבצים סגורים — נדלג על שאלות העיצוב. דרישות בקצרה: לוגו וטקסט כווקטור (AI / PDF / SVG, פונטים מומרים לקווים), גלישות הדפסה ומרווח בטיחות מהקצוות.");
  }
  if (segment === "procurement" && !ctx.shown.has("procurement")) {
    ctx.shown.add("procurement");
    ctx.lines.push("אסכם עבורכם מפרט מסודר שאפשר להעביר לאישור פנימי; הצעה רשמית נשלחת ע״י צוות מאגרית.");
  }

  /* ── 6. human-in-the-loop rules ── */
  const reasons = humanReasons(p, product, ex, segment);
  if (explicitHandoff) reasons.unshift("ביקשתם לדבר עם נציג");
  if (ctx.shown.has("handoff-requested") && !reasons.includes("ביקשתם לדבר עם נציג")) reasons.unshift("ביקשתם לדבר עם נציג");
  if (explicitHandoff) ctx.shown.add("handoff-requested");
  const wasHuman = !!before.needsHuman;
  p.needsHuman = reasons.length > 0;
  p.humanReason = reasons.length ? reasons.join(" · ") : undefined;
  if (explicitHandoff) {
    ctx.lines.unshift(`בשמחה. אפשר להתקשר ישירות ל-${business.phone.display}, או להשאיר פרטים ונציג מאגרית יחזור אליכם. כל מה שאספנו עד עכשיו יעבור אליו — כך שלא תצטרכו לחזור על עצמכם.`);
    ctx.post.push(handoffBlock(p.humanReason));
  } else if (p.needsHuman && (!wasHuman || !ctx.shown.has("handoff-auto"))) {
    ctx.shown.add("handoff-auto");
    ctx.lines.push(`${reasons[0]}, ולכן מומחה מאגרית ילווה את הפרויקט אישית. בינתיים נאסוף כאן את הפרטים — כך הוא יגיע מוכן.`);
    ctx.post.push(handoffBlock(p.humanReason));
  }

  /* ── 7. smart recommendation (catalog "המלצת שדרוג") ── */
  const rec = pickRecommendation(p, product, ex, ctx.shown, false);
  const askedKeys: string[] = [];
  if (rec) {
    ctx.shown.add(rec.id);
    askedKeys.push(`rec:${rec.id}`);
    ctx.pre.push({ type: "recommendation", id: rec.id, title: rec.title, body: rec.body, accept: rec.accept, decline: rec.decline });
  }

  if (p.journey === "store-sign" && !p.style && (lastAsked.includes("goal") || ex.intents.unknownNeed)) showComparison = true;
  if (showComparison && p.journey === "store-sign") {
    ctx.pre.push(storefrontComparison());
    ctx.lines.push("שלוש אפשרויות נפוצות לחזית — בקצרה בטבלה. בחרו כיוון, ואפשר להחליף בהמשך.");
  }

  /* ── 8. visualization ── */
  const canViz = !!p.style && !!(p.text || p.attachments.some((a) => a.kind === "logo" || a.kind === "design-file"));
  let vizShown = false;
  if (canViz && (!ctx.shown.has("viz") || ex.intents.visualization)) {
    ctx.shown.add("viz");
    vizShown = true;
    const onPhoto = p.attachments.some((a) => a.kind === "storefront-photo" || a.kind === "site-photo");
    ctx.pre.push({
      type: "visualization",
      id: "viz",
      title: "הדמיה ראשונית",
      caption: `המחשה בלבד — ${onPhoto ? "על התמונה שהעליתם" : "על רקע להמחשה"}, לפי המידות שנמסרו. הגרסה לאישור נשלחת לפני ייצור.`,
    });
    if (p.journey === "store-sign" && !ctx.shown.has("variants")) {
      ctx.shown.add("variants");
      ctx.pre.push({ type: "variants", id: "variants", title: "חלופות להשוואה", count: 3 });
    }
  }

  /* ── 9. next questions ── */
  const defs = slotsFor(p, product, segment);
  if (ex.intents.finish) for (const d of defs) if (!d.filled(p)) ctx.deferred.add(d.key);
  let pending = defs.filter((d) => !d.filled(p) && !ctx.deferred.has(d.key));
  if (showComparison) pending = [...pending.filter((d) => d.key === "style"), ...pending.filter((d) => d.key !== "style")];
  if (ex.intents.visualization && !canViz) {
    const prio = pending.filter((d) => d.key === "style" || d.key === "text");
    pending = [...prio, ...pending.filter((d) => !prio.includes(d))];
    ctx.lines.push(`כדי להציג הדמיה חסר לי עוד: ${prio.map((d) => d.label).join(" ו") || "פרט אחד"}.`);
  }
  const asks: Ask[] = [];
  if (pending.length) {
    const first = pending[0];
    asks.push(askFor(first.key, p, product, segment));
    askedKeys.push(first.key);
    const pair = PAIRS.find(([a]) => a === first.key)?.[1];
    const second = pair ? pending.find((d) => d.key === pair) : undefined;
    if (second) {
      asks.push(askFor(second.key, p, product, segment));
      askedKeys.push(second.key);
    }
  }

  const requiredDefs = defs.filter((d) => d.required);
  const missing = requiredDefs.filter((d) => !d.filled(p)).map((d) => d.label);
  p.missing = missing;
  const atSummary = pending.length === 0 || wantsQuoteForm;

  /* ── 10. compose ── */
  const intro = journeyIntro(p, product, ctx.shown);
  const ackLine = ackFacts(before, p, ctx);
  const textParts: string[] = [];
  if (firstTurn) textParts.push(TRANSPARENCY);
  textParts.push(...ctx.lead);
  if (ackLine) textParts.push(ackLine);
  if (intro) textParts.push(intro);
  textParts.push(...ctx.lines);
  if (rec) textParts.push("יש לי המלצה מקצועית אחת:");

  let blocks: UIBlock[] = [...ctx.pre];
  let stage: ProjectSpec["stage"];
  let askPrompt = "";
  const pricing = opts.pricing.quote(p, product);

  if (atSummary) {
    stage = p.stage === "quote-requested" ? "quote-requested" : "summary";
    const upsell = pickRecommendation(p, product, ex, ctx.shown, true);
    if (upsell && !rec) {
      ctx.shown.add(upsell.id);
      askedKeys.push(`rec:${upsell.id}`);
    }
    textParts.push(
      missing.length
        ? `סיכמתי את מה שיש. חסר עדיין: ${missing.join(", ")} — אפשר להשלים כאן, או שהצוות ישלים איתכם.`
        : `סיימנו לאפיין — הנה סיכום הפרויקט${product ? `: ${product.nameHe.split(" (")[0]}` : ""}.`,
    );
    if (pricing.status === "requires-review") textParts.push(pricing.explanation);
    else textParts.push(pricing.explanation);
    textParts.push("השלב הבא: שולחים בקשה להצעת מחיר, מומחה מאגרית בודק את המפרט, ולפני ייצור נשלחת סקיצה לאישורכם.");
    blocks.push({ type: "summary", id: "summary", title: "סיכום הפרויקט" });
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
    if (upsell && !rec) blocks.push({ type: "recommendation", id: upsell.id, title: upsell.title, body: upsell.body, accept: upsell.accept, decline: upsell.decline });
    blocks.push(...ctx.post.filter((b) => b.type !== "quote-form"));
    if (p.needsHuman && !blocks.some((b) => b.type === "handoff")) blocks.push(handoffBlock(p.humanReason));
    blocks.push({
      type: "quote-form",
      id: "quote-form",
      title: "בקשת הצעת מחיר",
      note: `הצעת המחיר תוכן ע״י צוות מאגרית לאחר בדיקת המפרט (${pricing.pricingMethod}). אין התחייבות ואין חיוב בשלב זה.`,
    });
    ctx.suggestions = ["לשלוח בקשה להצעת מחיר", "לשנות פרט", ...(p.needsHuman ? [] : ["לדבר עם נציג"])];
  } else {
    stage = p.stage === "quote-requested" ? "quote-requested" : stageFor(askedKeys, vizShown);
    if (ex.intents.quote) {
      textParts.push(`לגבי מחיר: ${pricing.explanation}`);
    }
    for (const a of asks) {
      textParts.push(a.text);
      blocks.push(...a.blocks);
      ctx.suggestions.push(...(a.suggestions ?? []));
    }
    askPrompt = asks.map((a) => a.text).join(" ");
    const total = requiredDefs.length;
    const done = total - missing.length;
    if (total > 2 && done > 0 && missing.length) textParts.push(`(התקדמות: ${done} מתוך ${total} פרטים)`);
    blocks.push(...ctx.post);
    if (!p.needsHuman) ctx.suggestions.push("לדבר עם נציג");
  }
  blocks = dedupeBlocks(blocks);

  p.stage = stage;
  p.updatedAt = now;
  p.engineState = {
    lastAsked: askedKeys.slice(0, 10),
    shown: [...ctx.shown].slice(-60),
    deferred: [...ctx.deferred].slice(0, 30),
    segment,
    turns: (es.turns ?? 0) + 1,
  };

  const message: ChatMessage = { id: `a_${nanoid(10)}`, role: "assistant", text: textParts.filter(Boolean).join("\n"), ui: blocks, createdAt: now };
  return {
    response: { messages: [message], project: p, suggestions: uniq(ctx.suggestions).slice(0, 4), engine: { mode: "local-rules", latencyMs: 0 } },
    understood: p,
    product,
    candidates: product ? [product] : candidates,
    asked: askedKeys,
    askPrompt,
  };
}

const TRANSPARENCY = "אני יועץ השילוט הדיגיטלי של מאגרית מימד (עוזר AI). כל מפרט נבדק ע״י מומחה מאגרית לפני ייצור.";

/* ───────────────────────────── extraction → project ───────────────────────────── */

function dimsSane(p: ProjectSpec, w: number, h: number) {
  const r = dimRange(p);
  return w >= r.min && h >= r.min && w <= r.max && h <= r.max;
}

function applyExtraction(ctx: Ctx, ex: Extraction, lastAsked: string[], text: string) {
  let p = ctx.p;
  const asked = new Set(lastAsked);
  const patch: Partial<ProjectSpec> = {};

  // dimensions: conflict / sanity
  const distinct = ex.dims.filter((d, i, arr) => arr.findIndex((x) => x.widthCm === d.widthCm && x.heightCm === d.heightCm) === i);
  if (distinct.length > 1 && !ex.intents.correction) {
    ctx.lines.push(`ציינתם שתי מידות שונות (${distinct.map((d) => fmtDims(d.widthCm, d.heightCm)).join(" ו-")}). איזו מהן נכונה?`);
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
        if (dimsSane(p, w, h)) options.push({ id: "as-cm", label: `התכוונתי ל-${w}×${h} ס״מ`, patch: { widthCm: w, heightCm: h } });
      }
      options.push({ id: "keep", label: `כן, ${fmtDims(d.widthCm, d.heightCm)}`, patch: { widthCm: d.widthCm, heightCm: d.heightCm, notes: "מידה חריגה — לבדיקת צוות" } });
      ctx.lines.push(`${fmtDims(d.widthCm, d.heightCm)} נשמע ${d.widthCm < r.min || d.heightCm < r.min ? "קטן מאוד" : "גדול מאוד"} לשלט כזה — רציתי לוודא את היחידות.`);
      ctx.pre.push({ type: "choices", id: "dims-clarify", title: "לוודא מידות", layout: "chips", options });
      ctx.deferred.add("dims");
    }
  }
  if (ex.widthCm && !ex.dims.length) patch.widthCm = ex.widthCm;
  if (ex.heightCm && !ex.dims.length) patch.heightCm = ex.heightCm;

  if (ex.quantity) patch.quantity = ex.quantity;
  if (ex.text) patch.text = ex.text;
  if (ex.arrow) patch.arrow = ex.arrow;

  if (ex.material) {
    if (p.journey === "parking" && ex.materialKey === "alucobond") patch.material = "אלוקובונד 3 מ״מ";
    else if (ex.materialKey === "banner-mesh") patch.material = "רשת מאש";
    else patch.material = ex.material;
  }
  if (p.journey !== "parking" && p.journey !== "banner") {
    if (ex.style) patch.style = ex.style;
    if (ex.lighting) patch.lighting = ex.lighting;
  }
  if (ex.colorTemperatureK) {
    patch.colorTemperatureK = ex.colorTemperatureK;
    if (!p.lighting && !patch.lighting && p.journey === "store-sign") patch.lighting = "front";
  }
  if (ex.environment) patch.environment = ex.environment;
  if (ex.usageNote && p.journey === "banner") patch.notes = ex.usageNote;

  const inst: NonNullable<ProjectSpec["installation"]> = {};
  if (ex.installNeeded !== undefined) inst.needed = ex.installNeeded;
  if (ex.installHeightM !== undefined) inst.heightM = ex.installHeightM;
  if (ex.electricityPoint !== undefined) inst.electricityPoint = ex.electricityPoint;
  if (ex.surface) inst.surface = ex.surface;
  if (ex.city) inst.city = ex.city;
  // short yes/no answers to the question we just asked
  if (ex.intents.yes || ex.intents.no) {
    const yes = !!ex.intents.yes;
    if (asked.has("install") && inst.needed === undefined) inst.needed = yes;
    if (asked.has("installDetails") && isLitP(p) && inst.electricityPoint === undefined) inst.electricityPoint = yes;
  }
  if (Object.keys(inst).length) patch.installation = inst;

  const design: NonNullable<ProjectSpec["design"]> = {};
  if (ex.hasPrintReadyFile !== undefined) design.hasPrintReadyFile = ex.hasPrintReadyFile;
  if (ex.needsDesign) design.needsDesign = true;
  if (ex.hasBrandBook !== undefined) design.hasBrandBook = ex.hasBrandBook;
  if (ex.websiteUrl) design.websiteUrl = ex.websiteUrl;
  if ((ex.intents.yes || ex.intents.no) && asked.has("designFile") && design.hasPrintReadyFile === undefined) {
    design.hasPrintReadyFile = !!ex.intents.yes;
    if (ex.intents.no) design.needsDesign = true;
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
  if ((ex.intents.no || /^(בלי|ללא)\s*(תוספות)?$/.test(text.trim())) && asked.has("finishing") && p.journey === "parking") {
    fin.reflective = false;
    fin.mountingHoles = false;
  }
  if (Object.keys(fin).length) patch.finishing = fin;

  // deferrals by text: "אין לי תמונה", "דלג", "נשלח אחר כך"
  if (/(אין\s*(?:לי|לנו)\s*(?:תמונה|צילום)|בלי\s*תמונה)/.test(text)) ctx.deferred.add("photo");
  if (/(אין\s*(?:לי|לנו)\s*(?:לוגו|ספר\s*מותג|אתר))/.test(text) && !design.websiteUrl) {
    ctx.deferred.add("designAssets");
    ctx.deferred.add("brandBook");
  }
  if (/^(דלג|תדלג|דלגו|נמשיך|אחר\s*כך|נשלח\s*(?:אחר\s*כך|בהמשך)|לא\s*עכשיו)[\s.!]*$/.test(text.trim()) || (ex.intents.no && lastAsked.some((k) => ["photo", "designAssets", "designUpload", "colors", "brandBook"].includes(k)))) {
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

function applyProduct(ctx: Ctx, product: Product) {
  const p = ctx.p;
  p.productId = product.id;
  p.productName = product.nameHe;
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
  if (product?.orderRoute === "measure") r.push("הפרויקט מחייב מדידה בשטח והתאמה הנדסית");
  if ((p.installation?.heightM ?? 0) > 2.5) r.push("התקנה בגובה מעל 2.5 מ׳ — מתקין מוסמך לעבודה בגובה");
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
}

function recommendationById(id: string, p: ProjectSpec, product?: Product): Rec | undefined {
  return allRecommendations(p, product, undefined).find((r) => r.id === id) ?? allRecommendations(p, product, undefined, true).find((r) => r.id === id);
}

function allRecommendations(p: ProjectSpec, product: Product | undefined, ex: Extraction | undefined, generic = false): Rec[] {
  const out: Rec[] = [];
  if (!product) return out;
  if (!generic) {
    if (product.id === 108 && /פח/.test(p.material ?? "")) {
      const size = p.widthCm && p.heightCm ? ` במידה ${fmtDims(p.widthCm, p.heightCm)}` : "";
      out.push({
        id: "rec-parking-alucobond",
        title: "המלצה: אלוקובונד 3 מ״מ במקום פח",
        body: `${size ? `בשלט${size}` : "בשלט חניון"} אנחנו ממליצים על לוח אלוקובונד 3 מ״מ במקום פח — הוא לא מחליד, קל יותר להתקנה ונראה נקי יותר. (אלוקובונד — לוח אלומיניום מרוכב.)`,
        accept: { label: "עוברים לאלוקובונד", patch: { material: "אלוקובונד 3 מ״מ" } },
        decline: { label: "נשארים עם פח" },
        acceptedFact: "חומר: אלוקובונד 3 מ״מ",
      });
    }
    if (product.id === 64 && (ex?.windExposed || /גדר|שטח פתוח/.test(p.notes ?? "") || (p.environment === "outdoor" && (p.widthCm ?? 0) >= 500))) {
      out.push({
        id: "rec-banner-mesh",
        title: "המלצה: רשת מאש לאזור חשוף לרוח",
        body: "באזורים חשופי רוח (גדרות ארוכות או קומה גבוהה) עדיפה שמשונית רשת מאש — יריעה מחוררת שמעבירה רוח, כך שהשמשונית לא הופכת למפרש ולא נקרעת.",
        accept: { label: "עוברים לרשת מאש", patch: { productId: BANNER_MESH_PRODUCT, material: "רשת מאש" } },
        decline: { label: "נשארים עם שמשונית רגילה" },
        acceptedFact: "חומר: רשת מאש",
      });
    }
    if (product.id === 2 && (p.widthCm ?? 0) > 300) {
      out.push({
        id: "rec-lightbox-flex",
        title: "המלצה: ארגז פלקס ללא תפרים",
        body: "באורך מעל 3 מטר חזית פרספקס דורשת תפר חיבור בין לוחות. ארגז אור עם חזית מתוחה (פלקס) נותן מראה חלק ורציף.",
        accept: { label: "עוברים לארגז פלקס", patch: { productId: 3 } },
        decline: { label: "נשארים עם פרספקס" },
        acceptedFact: "ארגז אור עם חזית מתוחה (פלקס)",
      });
    }
    if (product.id === 17 && ex?.darkWall) {
      out.push({
        id: "rec-halo-darkwall",
        title: "על קיר כהה — תאורה דו-כיוונית",
        body: "על קיר כהה מאוד תאורת הילה נבלעת. אפשר לשלב תאורה דו-כיוונית (חזית וגב) או לוח רקע בהיר מאחורי האותיות.",
        accept: { label: "לשלב תאורה דו-כיוונית", patch: { productId: 18 } },
        decline: { label: "להשאיר הילה" },
        acceptedFact: "אותיות מוארות חזית וגב",
      });
    }
    if (product.id === 47 && (p.installation?.needed === false || p.installation?.surface === "גבס")) {
      out.push({
        id: "rec-glass-perspex",
        title: "חלופה: פרספקס עם ספייסרים",
        body: "למשלוח מהיר וחסכוני, או להתקנה על קיר גבס רגיש, שלט פרספקס עם ספייסרים הוא חלופה קלה יותר לזכוכית.",
        accept: { label: "עוברים לפרספקס", patch: { productId: 48, material: "פרספקס" } },
        decline: { label: "נשארים עם זכוכית" },
        acceptedFact: "חומר: פרספקס עם ספייסרים",
      });
    }
    if (/קאפה/.test(p.material ?? "") && p.environment === "outdoor") {
      out.push({
        id: "rec-kappa-pvc",
        title: "לחוץ: PVC במקום קאפה",
        body: "קאפה מתאימה לשימוש פנים. לשלט בחוץ עדיף לוח PVC.",
        accept: { label: "עוברים ל-PVC", patch: { material: "PVC" } },
        decline: { label: "להשאיר קאפה" },
        acceptedFact: "חומר: PVC",
      });
    }
    return out;
  }
  // generic catalog upsell, offered once at summary time (skip products whose upsell is handled above)
  if (![108, 64, 2, 17, 47].includes(product.id) && product.upsell) {
    const body = product.upsell
      .replace(/^המלצה חכמה לצ'אט:\s*/, "")
      .replace(/,?\s*מוצר\s*\d+/g, "")
      .replace(/\(\s*\)/g, "")
      .replace(/(^|[\s–-])הצעת\s/g, "$1אפשר להוסיף ")
      .replace(/(^|[\s–-])הצע\s/g, "$1אפשר לשקול ")
      .replace(/(^|[\s–-])הפנה\s+ל/g, "$1מומלץ לשקול ")
      .replace(/(^|[\s–-])המלץ\s+על\s/g, "$1מומלץ ")
      .replace(/\s{2,}/g, " ")
      .trim();
    out.push({
      id: `rec-upsell-${product.id}`,
      title: "רעיון לשדרוג",
      body,
      accept: { label: "מעניין — שהצוות יציע", patch: { notes: `לבדוק שדרוג: ${body.slice(0, 140)}` } },
      decline: { label: "לא, תודה" },
      acceptedFact: "ביקשתם לשמוע על השדרוג",
    });
  }
  return out;
}

function pickRecommendation(p: ProjectSpec, product: Product | undefined, ex: Extraction, shown: Set<string>, generic: boolean): Rec | undefined {
  return allRecommendations(p, product, ex, generic).find((r) => !shown.has(r.id));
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
      { id: "office", label: "שלט כניסה למשרד / קליניקה", description: "זכוכית או פרספקס עם ספייסרים", visual: "glass-spacers", patch: { journey: "general", productId: 47, style: "glass-spacers", environment: "indoor" } },
      { id: "chain", label: "שילוט לרשת סניפים", description: "הסבת מיתוג, סקר שטח, פריסה ארצית", visual: "unknown", patch: { journey: "general", productId: 151 } },
    ],
  };
}

function storefrontComparison(): UIBlock {
  const ids = [2, 16, 33];
  const ps = ids.map((id) => getProduct(id)!);
  return {
    type: "comparison",
    id: "storefront-compare",
    title: "שלוש אפשרויות נפוצות לחזית",
    columns: ["ארגז אור", "אותיות בנויות מוארות", "לוח אלוקובונד"],
    rows: [
      { label: "מראה", values: ["מלבן מואר אחיד", "אותיות תלת-ממד נפרדות וחדות", "לוח שטוח ונקי, מודפס"] },
      { label: "בלילה", values: ["כל החזית מוארת", "כל אות מוארת", "לא מואר (אפשר פנסי זרוע)"] },
      { label: "יתרון", values: ["הפתרון הקלאסי והמשתלם לחזית מוארת", "קריא למרחקים ארוכים, מראה מדויק", "לא מחליד ולא מתעוות בחום"] },
      { label: "שיטת תמחור", values: ps.map((x) => x.pricingMethod) },
      { label: "מסלול", values: ps.map((x) => x.orderRouteLabel) },
    ],
  };
}

function handoffBlock(reason?: string): UIBlock {
  return { type: "handoff", id: "handoff", title: "לדבר עם מומחה מאגרית", reason: reason ?? `אפשר גם להתקשר: ${business.phone.display}` };
}

function finishPlan(req: ChatRequest, p: ProjectSpec, ctx: Ctx, text: string, blocks: UIBlock[], suggestions: string[], now: string, askedKeys: string[] = [], extra: Partial<Plan> = {}): Plan {
  p.updatedAt = now;
  p.engineState = {
    ...(p.engineState ?? {}),
    lastAsked: askedKeys,
    shown: [...ctx.shown].slice(-60),
    deferred: [...ctx.deferred].slice(0, 30),
    turns: (p.engineState?.turns ?? 0) + 1,
  };
  const message: ChatMessage = { id: `a_${nanoid(10)}`, role: "assistant", text, ui: dedupeBlocks(blocks), createdAt: now };
  return {
    response: { messages: [message], project: p, suggestions: uniq(suggestions).slice(0, 4), engine: { mode: "local-rules", latencyMs: 0 } },
    understood: p,
    candidates: [],
    asked: askedKeys,
    askPrompt: text,
    ...extra,
  };
}

function discovery(req: ChatRequest, p: ProjectSpec, ctx: Ctx, _opts: PlanOpts, now: string, lead?: string, unknown = false, candidates: Product[] = [], ex?: Extraction): Plan {
  const firstTurn = !req.history.some((m) => m.role === "assistant");
  const parts: string[] = [];
  if (firstTurn) parts.push(`שלום! ${TRANSPARENCY}`);
  parts.push(...ctx.lines);
  const blocks: UIBlock[] = [...ctx.pre];
  if (unknown) {
    parts.push(lead ?? "בואו נמצא יחד את הפתרון. מה השלט צריך לעשות בשבילכם?");
    if (ex?.businessType) parts.push(`ל${ex.businessType} — הנה השוואה קצרה בין שלוש אפשרויות נפוצות לחזית:`);
    blocks.push(goalChoices());
    if (ex?.businessType) blocks.push(storefrontComparison());
  } else {
    parts.push(lead ?? (firstTurn ? "ספרו לי מה תרצו לשלט — במילים שלכם, בהקלטה קולית, או בבחירה כאן:" : "במה נתחיל?"));
    blocks.push(journeyChoices());
    if (candidates.length) {
      blocks.push({
        type: "choices",
        id: "catalog",
        title: "אולי התכוונתם לאחד מאלה?",
        layout: "chips",
        options: candidates.slice(0, 3).map((c) => ({ id: String(c.id), label: c.nameHe.split(" (")[0], patch: { journey: "general" as const, productId: c.id } })),
      });
    }
  }
  blocks.push(...ctx.post);
  p.stage = "discover";
  p.missing = ["סוג השלט"];
  return finishPlan(req, p, ctx, parts.join("\n"), blocks, ["אני צריך שלט לחנות", "אני רוצה להזמין שמשונית", "אני צריך שלטים לחניון", "אני לא יודע איזה שלט מתאים לי"], now, unknown ? ["goal"] : ["journey"]);
}

function outOfScope(req: ChatRequest, p: ProjectSpec, ctx: Ctx, _opts: PlanOpts, now: string, kind: "billboard" | "digital"): Plan {
  const firstTurn = !req.history.some((m) => m.role === "assistant");
  const text =
    kind === "billboard"
      ? "בכנות: שילוט חוצות פרסומי (בילבורדים) אינו בתחום של מאגרית מימד — אנחנו מתכננים, מייצרים ומתקינים שילוט לעסקים ולמבנים. אם המטרה היא נראות גדולה לעסק, שמשונית בפורמט רחב על הגדר או החזית שלכם, או שלט חזית מואר, יכולים לעשות את העבודה."
      : "בכנות: שילוט אלקטרוני ומסכים דיגיטליים אינם בתחום של מאגרית מימד. אם המטרה היא שלט שבולט גם בלילה — שילוט מואר (ארגז אור, אותיות מוארות או ניאון LED) הוא בדיוק התחום שלנו.";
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
  return finishPlan(req, p, ctx, [firstTurn ? TRANSPARENCY : "", text].filter(Boolean).join("\n"), blocks, ["שמשונית", "שלט מואר לחזית"], now, [], { terminal: true });
}

function quoteRequested(req: ChatRequest, p: ProjectSpec, ctx: Ctx, opts: PlanOpts, now: string): Plan {
  const product = productOf(p);
  const pricing = opts.pricing.quote(p, product);
  const lines = [
    "תודה! הבקשה נקלטה.",
    "מה קורה עכשיו:",
    "1. מומחה מאגרית עובר על המפרט, הקבצים וההדמיה.",
    `2. הצעת המחיר תוכן לפי ${pricing.pricingMethod.replace(/^לפי\s*/, "")}${p.orderRoute === "measure" ? ", ובפרויקט כזה — בתיאום מדידה בשטח" : ""}.`,
    `3. ${business.statedTerms.approvalFlow}.`,
    "שום דבר לא יוצא לייצור ואין חיוב בלי אישור שלכם. אפשר להמשיך לעדכן כאן פרטים בינתיים.",
  ];
  p.stage = "quote-requested";
  const blocks: UIBlock[] = [{ type: "notice", id: "quote-ack", tone: "success", text: "בקשת הצעת המחיר נקלטה ותיבדק ע״י צוות מאגרית." }];
  if (p.needsHuman) blocks.push(handoffBlock(p.humanReason));
  return finishPlan(req, p, ctx, lines.join("\n"), blocks, ["להוסיף קובץ", "לשנות פרט"], now, [], { terminal: true, product });
}

/* ───────────────────────────── copy helpers ───────────────────────────── */

function journeyIntro(p: ProjectSpec, product: Product | undefined, shown: Set<string>): string | undefined {
  if (!product) return undefined;
  const key = p.journey === "general" ? `intro-${product.id}` : `intro-${p.journey}`;
  if (shown.has(key)) return undefined;
  shown.add(key);
  const route = product.orderRoute ? routeLabels[product.orderRoute].short : "";
  if (p.journey === "parking") return `${product.nameHe} — ${route}.`;
  if (p.journey === "banner") return `${product.nameHe.replace(" (עם תפירה וטבעות)", "")} — יריעה מודפסת עם הלחמת שוליים וטבעות. מסלול: ${route}.`;
  if (p.journey === "store-sign" && product.id === 169) return "שלט ראשי לחנות — נבנה אותו יחד: סוג, מידות, תאורה והתקנה, ונציג הדמיה על החזית שלכם.";
  return `${product.nameHe} — מסלול: ${route}.`;
}

function ackFacts(before: ProjectSpec, p: ProjectSpec, ctx: Ctx): string | undefined {
  const f: string[] = [...ctx.facts];
  const noun = p.journey === "banner" ? ["שמשונית אחת", "שמשוניות"] : p.journey === "parking" || p.journey === "store-sign" ? ["שלט אחד", "שלטים"] : ["יחידה אחת", "יחידות"];
  if (p.quantity && p.quantity !== before.quantity) f.push(p.quantity === 1 ? noun[0] : `${p.quantity} ${noun[1]}`);
  if (p.widthCm && p.heightCm && (p.widthCm !== before.widthCm || p.heightCm !== before.heightCm)) f.push(fmtDims(p.widthCm, p.heightCm));
  if (p.text && p.text !== before.text) f.push(`כיתוב "${p.text}"${p.arrow && p.arrow !== "none" ? ` עם ${ARROW_LABEL[p.arrow]}` : ""}`);
  else if (p.arrow && p.arrow !== before.arrow) f.push(ARROW_LABEL[p.arrow]);
  if (p.material && p.material !== before.material && !f.some((x) => x.includes(p.material!))) f.push(p.material);
  if (p.style && p.style !== before.style && p.journey === "store-sign") f.push(STYLE_LABEL[p.style]);
  if (p.colorTemperatureK && p.colorTemperatureK !== before.colorTemperatureK) f.push(`${p.colorTemperatureK}K`);
  if (p.installation?.needed !== undefined && p.installation.needed !== before.installation?.needed) f.push(p.installation.needed ? "כולל התקנה" : "בלי התקנה");
  if (p.installation?.heightM !== undefined && p.installation.heightM !== before.installation?.heightM) f.push(`גובה התקנה ~${p.installation.heightM} מ׳`);
  if (p.installation?.electricityPoint !== undefined && p.installation.electricityPoint !== before.installation?.electricityPoint) f.push(p.installation.electricityPoint ? "יש נקודת חשמל" : "אין נקודת חשמל");
  if (p.installation?.city && p.installation.city !== before.installation?.city) f.push(p.installation.city);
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
    (before.style && p.style !== before.style);
  return `${ctx.corrected || changedExisting ? "עדכנתי" : "רשמתי"}: ${uniq(f).join(" · ")}.`;
}

function stageFor(asked: string[], vizShown: boolean): ProjectSpec["stage"] {
  const k = asked.find((x) => !x.startsWith("rec:"));
  if (k && ["designFile", "designUpload", "designAssets", "colors", "brandBook"].includes(k)) return "design";
  if (!k && vizShown) return "visualize";
  return "spec";
}

function dedupeBlocks(blocks: UIBlock[]): UIBlock[] {
  const seen = new Set<string>();
  return blocks.filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true)));
}
function uniq<T>(a: T[]): T[] {
  return [...new Set(a)];
}

export { SLOT_DEFS } from "./slots";
export type { SlotKey };
