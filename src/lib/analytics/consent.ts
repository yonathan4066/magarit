"use client";

/**
 * Consent state (Israeli Privacy Protection Law, Amendment 13 spirit; GDPR-style opt-in).
 * necessary: always on (no tracking cookies) · analytics: first-party events + GA4 · marketing: Meta Pixel.
 * Stored in localStorage (no cookie needed). Version bump re-asks.
 */
export const CONSENT_KEY = "magarit:consent";
export const CONSENT_VERSION = 1;
export const CONSENT_EVENT = "magarit:consent-changed";
export const OPEN_CONSENT_EVENT = "magarit:open-consent";

export interface ConsentState {
  v: number;
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  /** ISO timestamp of the decision */
  at: string;
}

export function readConsent(): ConsentState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as ConsentState;
    if (!c || c.v !== CONSENT_VERSION) return null;
    return { v: c.v, necessary: true, analytics: c.analytics === true, marketing: c.marketing === true, at: String(c.at) };
  } catch {
    return null;
  }
}

export function writeConsent(choice: { analytics: boolean; marketing: boolean }): ConsentState {
  const c: ConsentState = { v: CONSENT_VERSION, necessary: true, analytics: choice.analytics, marketing: choice.marketing, at: new Date().toISOString() };
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(c));
  } catch {
    /* private mode: consent lives for this page only */
  }
  window.dispatchEvent(new CustomEvent<ConsentState>(CONSENT_EVENT, { detail: c }));
  return c;
}

export function hasAnalyticsConsent(): boolean {
  return readConsent()?.analytics === true;
}

/** Re-open the consent dialog (footer "הגדרות עוגיות"). */
export function openConsentSettings() {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}
