import { runTurn } from "@/lib/agent/engine";
import { chatRequestSchema } from "@/lib/agent/schema";
import type { ChatRequest } from "@/lib/agent/types";
import { jsonError, jsonOk, parseJson } from "@/lib/server/http";
import { chargeGlobal, guard } from "@/lib/server/request";
import { log } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** AI observability record — no message content is ever logged (privacy by design). */
interface AiUsageEntry {
  ts: string;
  sessionId: string;
  mode: "local-rules" | "llm";
  model?: string;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  stage: string;
  journey: string;
  handoff: boolean;
  fallbackReason?: string;
}
const usageLog = log<AiUsageEntry>("ai-usage");

export async function POST(req: Request) {
  // same-origin + 30/min per client + 600/min for the whole route (cost ceiling that rotating keys cannot bypass),
  // charged only for turns that passed validation (N2)
  const blocked = await guard(req, "chat", 30, 60_000, {
    globalLimit: 600,
    charge: "on-commit",
    message: "נשלחו הרבה הודעות בזמן קצר. נסו שוב בעוד רגע — או התקשרו אלינו ונשמח לעזור.",
  });
  if (blocked) return blocked;

  const [body, err] = await parseJson(req, chatRequestSchema, 400_000);
  if (err) return err;
  const over = chargeGlobal(req);
  if (over) return over;

  try {
    const res = await runTurn(body as ChatRequest);
    const usage = (res as { usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number } }).usage;
    usageLog
      .append({
        ts: new Date().toISOString(),
        sessionId: body.sessionId,
        mode: res.engine.mode,
        model: res.engine.model,
        latencyMs: res.engine.latencyMs,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        costUsd: usage?.costUsd,
        stage: res.project.stage,
        journey: res.project.journey,
        handoff: Boolean(res.project.needsHuman),
        fallbackReason: res.engine.fallbackReason,
      })
      .catch(() => undefined);
    // strip internal usage before returning
    const { usage: _omit, ...publicRes } = res as typeof res & { usage?: unknown };
    void _omit;
    return jsonOk(publicRes);
  } catch (e) {
    console.error("[api/chat] turn failed:", e instanceof Error ? e.message : "unknown");
    return jsonError(503, "היועץ אינו זמין כרגע. אפשר לנסות שוב בעוד רגע, או להשאיר פרטים ונציג מאגרית יחזור אליכם.");
  }
}
