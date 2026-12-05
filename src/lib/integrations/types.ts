/** Shared integration contract: every external connection is MOCK unless its env var is set (J7). */
export type IntegrationMode = "live" | "mock";

export type DeliveryStatus = "sent" | "mocked" | "failed";

export interface DeliveryResult {
  status: DeliveryStatus;
  provider: string;
  /** provider message id or local outbox id */
  id?: string;
  /** safe, non-secret error summary */
  error?: string;
}

export function envMode(...keys: string[]): IntegrationMode {
  return keys.every((k) => (process.env[k] ?? "").trim().length > 0) ? "live" : "mock";
}

/** fetch with timeout; never throws (returns null on network error). */
export async function fetchWithTimeout(url: string, init: RequestInit, ms = 10_000): Promise<Response | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal, redirect: "error" });
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
