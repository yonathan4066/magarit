/**
 * Conversation simulator — drives runTurn() like the Studio UI does (stateless round-trips).
 * Used by unit tests and as the offline evaluation harness (docs/strategy/AI_AGENT_ARCHITECTURE.md › Evaluation).
 */
import { runTurn, type EngineDeps, type TurnResponse } from "./engine";
import { emptyProject, type Attachment, type ChatMessage, type ProjectSpec, type UserAction } from "./types";

export type SimStep = string | { text?: string; attachments?: Attachment[]; action?: UserAction };

export interface SimTurn {
  input: SimStep;
  response: TurnResponse;
}

export async function simulate(steps: SimStep[], deps: EngineDeps = { llm: null }, start?: ProjectSpec): Promise<{ turns: SimTurn[]; project: ProjectSpec; history: ChatMessage[] }> {
  let project = start ?? emptyProject("sim-project", "2026-12-03T10:00:00.000Z");
  const history: ChatMessage[] = [];
  const turns: SimTurn[] = [];
  let n = 0;
  for (const step of steps) {
    const s = typeof step === "string" ? { text: step } : step;
    const response = await runTurn(
      { sessionId: "sim", project, history: history.slice(-60), message: s.text || s.attachments ? { text: s.text, attachments: s.attachments } : undefined, action: s.action },
      deps,
    );
    const userText = s.text ?? s.action?.label ?? (s.attachments?.length ? `[${s.attachments.map((a) => a.kind).join(", ")}]` : "");
    if (userText) history.push({ id: `u${n++}`, role: "user", text: userText, attachments: s.attachments, createdAt: new Date().toISOString() });
    history.push(...response.messages);
    project = response.project;
    turns.push({ input: step, response });
  }
  return { turns, project, history };
}

/** apply the first option of a block, the way a user click would */
export function choose(blockId: string, optionId: string, patch?: Partial<ProjectSpec>, label?: string): SimStep {
  return { action: { blockId, type: "choose", optionId, patch, label } };
}

export function attachment(kind: Attachment["kind"], extra: Partial<Attachment> = {}): Attachment {
  const id = extra.id ?? `att-${kind}-${Math.random().toString(36).slice(2, 8)}`;
  return { id, kind, name: `${kind}.png`, mime: "image/png", size: 120_000, url: `/api/uploads/${id}`, ...extra };
}
