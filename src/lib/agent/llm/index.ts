/**
 * Claude adapter (optional layer, D-010). Enabled only when ANTHROPIC_API_KEY is set.
 *
 * Role: language understanding + wording. It NEVER decides prices, lead times, routing or handoff policy — it can only
 *   (a) propose a spec patch via `update_project` (zod-validated subset of ProjectSpec; no price fields exist in it),
 *   (b) flag `request_handoff`, (c) offer one extra `show_ui` block (comparison / notice only), and (d) word the reply.
 * The deterministic engine merges (a)–(c) and re-plans; the reply text passes a guardrail before it is used.
 * Errors, refusals and timeouts (8s) → the engine falls back to local rules with `engine.fallbackReason`.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessage, BetaTool, MessageCreateParamsNonStreaming } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import type { LlmAdapter, LlmAssistInput, LlmAssistOutput } from "../engine";
import { coerceColors, specPatchSchema, uiBlockSchema } from "../schema";
import type { UIBlock } from "../types";
import { buildSystemPrompt, buildMessages } from "./prompt";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

/** USD per 1M tokens (input, output) — from the Claude API model table (cached 2026-11). */
const PRICING_PER_MTOK: Record<string, [number, number]> = {
  "claude-sonnet-5-5": [2, 10],
  "claude-sonnet-5": [2, 10],
  "claude-opus-5-5": [4, 20],
  "claude-opus-5": [5, 25],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-haiku-4-5": [1, 5],
};

export function estimateCostUsd(model: string, inputTokens = 0, outputTokens = 0): number | undefined {
  const p = PRICING_PER_MTOK[model];
  if (!p) return undefined;
  return Math.round(((inputTokens * p[0] + outputTokens * p[1]) / 1_000_000) * 1e6) / 1e6;
}

/** Minimal surface we need from the SDK — lets tests inject a mock client. */
export interface MessagesClient {
  create(params: MessageCreateParamsNonStreaming, options?: { signal?: AbortSignal; timeout?: number; maxRetries?: number }): Promise<BetaMessage>;
}

const handoffSchema = z.object({ reason: z.string().min(2).max(300) });
const showUiSchema = z.object({ block: uiBlockSchema });

function jsonSchema(schema: z.ZodType): BetaTool["input_schema"] {
  const js = z.toJSONSchema(schema, { target: "draft-7", unrepresentable: "any" }) as Record<string, unknown>;
  delete js.$schema;
  return { ...(js as object), type: "object" } as BetaTool["input_schema"];
}

export const TOOLS: BetaTool[] = [
  {
    name: "update_project",
    description:
      "Record spec facts the customer stated or clearly confirmed in THIS message (sizes in cm, quantity, sign text, arrow, material, lighting, installation, design files, business type, branches, city). Never guess values; omit unknown fields. There are no price fields.",
    input_schema: jsonSchema(specPatchSchema),
  },
  {
    name: "request_handoff",
    description: "Call when the customer asks for a human, is upset, or the request is outside what can be specified in chat. Give a short Hebrew reason.",
    input_schema: jsonSchema(handoffSchema),
  },
  {
    name: "show_ui",
    description: "Optionally add ONE extra UI block — only type 'comparison' (to compare 2–3 catalog options) or 'notice'. The engine adds all question blocks itself.",
    input_schema: jsonSchema(showUiSchema),
  },
];

export function createAnthropicAdapter(opts: { client?: MessagesClient; model?: string; timeoutMs?: number } = {}): LlmAdapter {
  const model = opts.model ?? process.env.ANTHROPIC_MODEL?.trim() ?? DEFAULT_MODEL;
  const client: MessagesClient =
    opts.client ??
    (() => {
      const sdk = new Anthropic({ maxRetries: 0, timeout: opts.timeoutMs ?? 8000 });
      return { create: (params, o) => sdk.beta.messages.create(params, o) as Promise<BetaMessage> };
    })();

  return {
    model,
    async assist(input: LlmAssistInput, signal?: AbortSignal): Promise<LlmAssistOutput> {
      const useFallbacks = /^claude-(opus|sonnet|fable)-5/.test(model);
      const params: MessageCreateParamsNonStreaming = {
        model,
        max_tokens: 1500,
        system: [{ type: "text", text: buildSystemPrompt(input), cache_control: { type: "ephemeral" } }],
        messages: buildMessages(input),
        tools: TOOLS,
        tool_choice: { type: "auto" },
        output_config: { effort: "low" },
        ...(useFallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      };
      const res = await client.create(params, { signal, timeout: opts.timeoutMs ?? 8000, maxRetries: 0 });
      return parseResponse(res, model);
    },
  };
}

export function parseResponse(res: BetaMessage, model: string): LlmAssistOutput {
  if (res.stop_reason === "refusal") throw new Error("refusal");
  const texts: string[] = [];
  const out: LlmAssistOutput = { model: res.model || model };
  for (const block of res.content) {
    if (block.type === "text") texts.push(block.text);
    else if (block.type === "tool_use") {
      if (block.name === "update_project") {
        const parsed = specPatchSchema.safeParse(coerceColors(stripPriceKeys(block.input)));
        if (parsed.success) out.patch = { ...(out.patch ?? {}), ...parsed.data };
      } else if (block.name === "request_handoff") {
        const parsed = handoffSchema.safeParse(block.input);
        if (parsed.success) out.handoffReason = parsed.data.reason;
      } else if (block.name === "show_ui") {
        const parsed = showUiSchema.safeParse(block.input);
        if (parsed.success && (parsed.data.block.type === "comparison" || parsed.data.block.type === "notice")) {
          out.extraBlocks = [...(out.extraBlocks ?? []), parsed.data.block as UIBlock];
        }
      }
    }
  }
  const text = texts.join("\n").trim();
  if (text) out.text = text;
  const inputTokens = res.usage?.input_tokens ?? 0;
  const outputTokens = res.usage?.output_tokens ?? 0;
  out.usage = { inputTokens, outputTokens, costUsd: estimateCostUsd(model, inputTokens, outputTokens) };
  return out;
}

/** defence in depth: drop any key that looks like pricing before schema validation */
function stripPriceKeys(v: unknown): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>)
      .filter(([k]) => !/price|cost|discount|total|מחיר|עלות|הנחה/i.test(k))
      .map(([k, val]) => [k, stripPriceKeys(val)]),
  );
}
