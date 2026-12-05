import { describe, expect, it } from "vitest";
import { isAnalyticsEvent, sanitizeProps } from "@/lib/analytics/events";
import { aiStats, funnel } from "@/lib/server/admin-metrics";

describe("analytics PII stripping", () => {
  it("drops PII keys and PII-looking values", () => {
    const out = sanitizeProps({ journey: "banner", name: "דנה", phone_number: "050", user_email: "x", label: "dana@example.com", other: "050-1234567", count: 3, ok: true, project_id_hash: "ab12" });
    expect(out).toEqual({ journey: "banner", count: 3, ok: true, project_id_hash: "ab12" });
  });
  it("validates the taxonomy", () => {
    expect(isAnalyticsEvent("chat_started")).toBe(true);
    expect(isAnalyticsEvent("ChatStarted")).toBe(false);
  });
});

describe("admin metrics", () => {
  it("computes a session funnel", () => {
    const ev = [
      { name: "chat_started", sid: "a", ts: "" },
      { name: "chat_started", sid: "a", ts: "" },
      { name: "chat_started", sid: "b", ts: "" },
      { name: "spec_completed", sid: "a", ts: "" },
      { name: "quote_requested", sid: "a", ts: "" },
    ];
    const f = funnel(ev);
    expect(f.map((s) => s.sessions)).toEqual([2, 1, 1]);
    expect(f[2].ofStart).toBe(50);
    expect(f[1].ofPrev).toBe(50);
  });
  it("computes AI usage stats", () => {
    const s = aiStats([
      { ts: "", sessionId: "a", mode: "llm", latencyMs: 1000, costUsd: 0.01, handoff: false },
      { ts: "", sessionId: "a", mode: "local-rules", latencyMs: 10, handoff: true, fallbackReason: "timeout" },
      { ts: "", sessionId: "b", mode: "local-rules", latencyMs: 20, handoff: false },
    ]);
    expect(s.turns).toBe(3);
    expect(s.llmPct).toBeCloseTo(33.3);
    expect(s.handoffSessionsPct).toBe(50);
    expect(s.fallbacks).toBe(1);
    expect(s.costUsd).toBe(0.01);
  });
});
