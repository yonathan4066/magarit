"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nanoid } from "nanoid";
import {
  emptyProject,
  type Attachment,
  type ChatMessage,
  type ChatRequest,
  type ChatResponse,
  type ProjectSpec,
  type UserAction,
} from "@/lib/agent/types";
import { track } from "@/components/composer/client-lib";

export const STORE_KEY = "magarit:studio:v1";
export const PREV_KEY = "magarit:studio:prev";

export interface BrandScan {
  url: string;
  ok: boolean;
  title?: string;
  description?: string;
  themeColor?: string;
  colors?: string[];
  logo?: string;
}

export interface SavedInfo {
  id: string;
  url: string;
  shareToken?: string;
  savedAt: string;
  /** project.updatedAt at the time of saving — to know when a re-save is due */
  projectUpdatedAt: string;
}

export interface StudioSession {
  v: 1;
  sessionId: string;
  project: ProjectSpec;
  messages: ChatMessage[];
  suggestions: string[];
  /** `${messageId}:${blockId}` → human label of the answer */
  answers: Record<string, string>;
  /** user message id → brand card from a website URL in that message */
  brands: Record<string, BrandScan>;
  saved?: SavedInfo;
  engineMode?: ChatResponse["engine"]["mode"];
  updatedAt: string;
}

export type StudioError = { kind: "network" | "server" | "rate" | "timeout"; message: string } | null;

export interface SendInput {
  text?: string;
  attachments?: Attachment[];
  action?: UserAction;
  /** message that owns the answered block — marks it read-only with the chosen label */
  answerOf?: string;
  /** don't render a user bubble (e.g. silent bootstrap) */
  silent?: boolean;
}

export function newSession(seed?: Partial<ProjectSpec>): StudioSession {
  const now = new Date().toISOString();
  return {
    v: 1,
    sessionId: nanoid(16),
    project: { ...emptyProject(nanoid(21), now), ...seed },
    messages: [],
    suggestions: [],
    answers: {},
    brands: {},
    updatedAt: now,
  };
}

export function loadSession(key = STORE_KEY): StudioSession | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const s = JSON.parse(raw) as StudioSession;
    if (s?.v !== 1 || !s.project || !Array.isArray(s.messages)) return null;
    return { ...s, answers: s.answers ?? {}, brands: s.brands ?? {}, suggestions: s.suggestions ?? [] };
  } catch {
    return null;
  }
}

function persist(s: StudioSession, key = STORE_KEY) {
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    // Quota: drop the heavy visualization snapshot and retry once
    try {
      const lite = { ...s, project: { ...s.project, visualizationUrl: s.project.visualizationUrl?.startsWith("data:") ? undefined : s.project.visualizationUrl } };
      localStorage.setItem(key, JSON.stringify(lite));
    } catch {
      /* give up silently — the session still works in memory */
    }
  }
}

export function archiveSession(s: StudioSession) {
  if (s.messages.some((m) => m.role === "user")) persist(s, PREV_KEY);
}

/** The engine is stateless and the body is capped: never ship inline PNG snapshots to /api/chat. */
function wireProject(p: ProjectSpec): ProjectSpec {
  return p.visualizationUrl?.startsWith("data:") ? { ...p, visualizationUrl: undefined } : p;
}
function wireHistory(ms: ChatMessage[]): ChatMessage[] {
  return ms.slice(-60);
}

const URL_RE = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:co\.il|org\.il|com|net|org|io|co|shop|store|biz|info|il)(?:\/[^\s]*)?)/i;
export function findUrl(text: string): string | null {
  const m = text.match(URL_RE);
  if (!m) return null;
  // ignore emails
  if (/@/.test(text.slice(Math.max(0, (m.index ?? 0) - 1), (m.index ?? 0) + 1))) return null;
  return m[1].startsWith("http") ? m[1] : `https://${m[1]}`;
}

export function useStudioSession() {
  const [session, setSession] = useState<StudioSession | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<StudioError>(null);
  /** patch applied optimistically to the spec panel while the engine thinks */
  const [optimistic, setOptimistic] = useState<Partial<ProjectSpec> | null>(null);
  const lastReq = useRef<ChatRequest | null>(null);
  const ref = useRef<StudioSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const commit = useCallback((updater: (s: StudioSession) => StudioSession) => {
    setSession((cur) => {
      if (!cur) return cur;
      const next = { ...updater(cur), updatedAt: new Date().toISOString() };
      ref.current = next;
      persist(next);
      return next;
    });
  }, []);

  const init = useCallback((s: StudioSession) => {
    ref.current = s;
    setSession(s);
    persist(s);
    setError(null);
    setPending(false);
    setOptimistic(null);
  }, []);

  const run = useCallback(
    async (req: ChatRequest) => {
      lastReq.current = req;
      setPending(true);
      setError(null);
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      const timer = setTimeout(() => ac.abort("timeout"), 45_000);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(req),
          signal: ac.signal,
        });
        if (res.status === 429) {
          const b = (await res.json().catch(() => null)) as { error?: string } | null;
          setError({ kind: "rate", message: b?.error || "נשלחו הרבה הודעות בזמן קצר. נסו שוב בעוד רגע." });
          return;
        }
        if (!res.ok) {
          const b = (await res.json().catch(() => null)) as { error?: string } | null;
          setError({ kind: "server", message: b?.error || "היועץ לא הצליח לענות כרגע." });
          return;
        }
        const data = (await res.json()) as ChatResponse;
        lastReq.current = null;
        commit((s) => ({
          ...s,
          messages: [...s.messages, ...(data.messages ?? [])],
          project: data.project ? { ...data.project, visualizationUrl: data.project.visualizationUrl ?? s.project.visualizationUrl } : s.project,
          suggestions: data.suggestions ?? [],
          engineMode: data.engine?.mode,
        }));
      } catch (e) {
        if (ac.signal.aborted && ac.signal.reason !== "timeout") return; // superseded
        setError(
          ac.signal.reason === "timeout"
            ? { kind: "timeout", message: "התשובה מתעכבת יותר מהרגיל." }
            : { kind: "network", message: "אין חיבור כרגע. ההודעה שלכם שמורה — נסו שוב." },
        );
        void e;
      } finally {
        clearTimeout(timer);
        setPending(false);
        setOptimistic(null);
      }
    },
    [commit],
  );

  const send = useCallback(
    (input: SendInput) => {
      const s = ref.current;
      if (!s || pending) return;
      const text = input.text?.trim();
      const label = text || input.action?.label || (input.attachments?.length ? "צירפתי קבצים" : "");
      const history = wireHistory(s.messages);
      const userMsg: ChatMessage | null = input.silent
        ? null
        : {
            id: `u_${nanoid(10)}`,
            role: "user",
            text: label,
            attachments: input.attachments?.length ? input.attachments : undefined,
            createdAt: new Date().toISOString(),
          };
      const req: ChatRequest = {
        sessionId: s.sessionId,
        project: wireProject(s.project),
        history,
        message: text || input.attachments?.length ? { text: text || undefined, attachments: input.attachments } : undefined,
        action: input.action,
      };
      commit((cur) => ({
        ...cur,
        messages: userMsg ? [...cur.messages, userMsg] : cur.messages,
        answers:
          input.action && input.answerOf
            ? { ...cur.answers, [`${input.answerOf}:${input.action.blockId}`]: input.action.label || "נענה" }
            : cur.answers,
        suggestions: [],
      }));
      if (input.action?.patch) setOptimistic(input.action.patch);
      if (s.messages.filter((m) => m.role === "user").length === 0) track("chat_started", { source: "studio" });
      track("message_sent", { kind: input.action ? `action:${input.action.type}` : "text", files: input.attachments?.length ?? 0 });
      if (input.action) track("block_answered", { block: input.action.blockId, type: input.action.type });
      void run(req);
      return userMsg?.id;
    },
    [commit, pending, run],
  );

  const retry = useCallback(() => {
    if (lastReq.current) void run(lastReq.current);
  }, [run]);

  const dismissError = useCallback(() => setError(null), []);

  /** local-only project mutation (e.g. visualizer snapshot, variant pick) — no engine turn */
  const patchLocal = useCallback(
    (patch: Partial<ProjectSpec>) => commit((s) => ({ ...s, project: { ...s.project, ...patch, updatedAt: new Date().toISOString() } })),
    [commit],
  );

  useEffect(() => () => abortRef.current?.abort(), []);

  return { session, pending, error, optimistic, init, send, retry, dismissError, commit, patchLocal };
}

/* ───────── owner tokens for saved projects (needed to update / approve / delete) ───────── */

const TOKENS_KEY = "magarit:tokens";

export function getShareToken(projectId: string): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem(TOKENS_KEY) || "{}") as Record<string, string>)[projectId];
  } catch {
    return undefined;
  }
}

export function setShareToken(projectId: string, token: string | undefined) {
  try {
    const all = JSON.parse(localStorage.getItem(TOKENS_KEY) || "{}") as Record<string, string>;
    if (token) all[projectId] = token;
    else delete all[projectId];
    localStorage.setItem(TOKENS_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}
