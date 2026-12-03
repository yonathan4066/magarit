"use client";

import { hasAnalyticsConsent } from "./consent";
import { isAnalyticsEvent, sanitizeProps, type AnalyticsEventName, type AnalyticsProps } from "./events";

export type { AnalyticsEventName, AnalyticsProps } from "./events";
export { ANALYTICS_EVENTS } from "./events";

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

const SESSION_KEY = "magarit:aid";

/** Random per-tab session id (sessionStorage; not a cross-site identifier). */
function sessionId(): string {
  try {
    let s = window.sessionStorage.getItem(SESSION_KEY);
    if (!s) {
      s = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
      window.sessionStorage.setItem(SESSION_KEY, s);
    }
    return s;
  } catch {
    return "nostorage";
  }
}

/**
 * Consent-aware, PII-stripping event tracker. Safe to call anywhere on the client (no-ops on the server,
 * never throws). Without analytics consent NOTHING is sent or pushed.
 * Destinations: window.dataLayer (GTM/GA4-ready) + first-party POST /api/events (sendBeacon).
 */
export function track(name: AnalyticsEventName, props?: AnalyticsProps): void {
  if (typeof window === "undefined") return;
  try {
    if (!isAnalyticsEvent(name) || !hasAnalyticsConsent()) return;
    const clean = sanitizeProps(props);
    const path = window.location.pathname.slice(0, 120);
    (window.dataLayer ||= []).push({ event: name, ...clean, page_path: path });
    const body = JSON.stringify({ name, props: clean, path, sid: sessionId(), ts: Date.now() });
    const blob = new Blob([body], { type: "application/json" });
    if (!(navigator.sendBeacon && navigator.sendBeacon("/api/events", blob))) {
      void fetch("/api/events", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => undefined);
    }
  } catch {
    /* analytics must never break the UI */
  }
}
