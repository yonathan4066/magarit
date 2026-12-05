/**
 * Back-office metrics (H4, H1). Pure aggregation → unit tested.
 */

export interface EventLike {
  name: string;
  sid: string;
  ts: string;
}

export interface FunnelStep {
  name: string;
  label: string;
  sessions: number;
  /** % of the first step */
  ofStart: number;
  /** % of the previous step */
  ofPrev: number;
}

export const FUNNEL: { name: string; label: string }[] = [
  { name: "chat_started", label: "התחילו שיחה" },
  { name: "spec_completed", label: "השלימו אפיון" },
  { name: "quote_requested", label: "ביקשו הצעת מחיר" },
];

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

export function funnel(events: EventLike[], steps = FUNNEL): FunnelStep[] {
  const by = new Map<string, Set<string>>();
  for (const e of events) {
    if (!by.has(e.name)) by.set(e.name, new Set());
    by.get(e.name)!.add(e.sid);
  }
  const counts = steps.map((s) => by.get(s.name)?.size ?? 0);
  return steps.map((s, i) => ({ ...s, sessions: counts[i], ofStart: pct(counts[i], counts[0]), ofPrev: i === 0 ? 100 : pct(counts[i], counts[i - 1]) }));
}

export interface AiUsageLike {
  ts: string;
  sessionId: string;
  mode: "local-rules" | "llm";
  latencyMs: number;
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
  handoff: boolean;
  fallbackReason?: string;
}

export interface AiStats {
  turns: number;
  sessions: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  llmPct: number;
  localPct: number;
  fallbacks: number;
  handoffSessionsPct: number;
  costUsd: number;
  /** cost per session */
  costPerSessionUsd: number;
  tokens: number;
}

export function aiStats(rows: AiUsageLike[]): AiStats {
  const turns = rows.length;
  const sessions = new Set(rows.map((r) => r.sessionId));
  const handoffSessions = new Set(rows.filter((r) => r.handoff).map((r) => r.sessionId));
  const lat = rows.map((r) => r.latencyMs || 0).sort((a, b) => a - b);
  const llm = rows.filter((r) => r.mode === "llm").length;
  const cost = rows.reduce((s, r) => s + (r.costUsd ?? 0), 0);
  return {
    turns,
    sessions: sessions.size,
    avgLatencyMs: turns ? Math.round(lat.reduce((a, b) => a + b, 0) / turns) : 0,
    p95LatencyMs: turns ? lat[Math.min(turns - 1, Math.floor(turns * 0.95))] : 0,
    llmPct: pct(llm, turns),
    localPct: pct(turns - llm, turns),
    fallbacks: rows.filter((r) => r.fallbackReason).length,
    handoffSessionsPct: pct(handoffSessions.size, sessions.size),
    costUsd: Math.round(cost * 10000) / 10000,
    costPerSessionUsd: sessions.size ? Math.round((cost / sessions.size) * 10000) / 10000 : 0,
    tokens: rows.reduce((s, r) => s + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0),
  };
}
