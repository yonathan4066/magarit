import type { ChatRequest, ChatResponse } from "./types";

/** TEMPORARY stub — replaced by the full engine shortly. */
export async function runTurn(req: ChatRequest): Promise<ChatResponse> {
  const t0 = Date.now();
  const now = new Date().toISOString();
  return {
    messages: [
      {
        id: `a_${Date.now().toString(36)}`,
        role: "assistant",
        text: "שלום! אני יועץ השילוט של מאגרית (עוזר AI). ספרו לי מה תרצו לשלט — ומומחה מאגרית יעבור על כל מפרט לפני ייצור.",
        ui: [
          {
            type: "choices",
            id: "journey",
            title: "במה נתחיל?",
            layout: "cards",
            options: [
              { id: "store-sign", label: "שלט לחנות", visual: "channel-letters", patch: { journey: "store-sign" } },
              { id: "banner", label: "שמשונית / באנר", visual: "banner", patch: { journey: "banner" } },
              { id: "parking", label: "שילוט לחניון", visual: "parking-sign", patch: { journey: "parking" } },
              { id: "unknown", label: "לא בטוחים מה מתאים", visual: "unknown" },
            ],
          },
        ],
        createdAt: now,
      },
    ],
    project: { ...req.project, updatedAt: now },
    suggestions: ["אני צריך שלט לחנות", "אני רוצה להזמין שמשונית", "אני צריך שלטים לחניון"],
    engine: { mode: "local-rules", latencyMs: Date.now() - t0 },
  };
}
