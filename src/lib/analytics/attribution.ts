"use client";

/**
 * UTM / referrer capture (H8): first touch of the session is stored in sessionStorage and attached to leads.
 * Only marketing parameters and the referrer HOST are kept (no full URLs / query strings with PII).
 */
const KEY = "magarit:attribution";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"] as const;

export type Attribution = Record<string, string>;

export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(KEY)) return;
    const url = new URL(window.location.href);
    const a: Attribution = {};
    for (const k of UTM_KEYS) {
      const v = url.searchParams.get(k);
      if (v) a[k] = v.slice(0, 100).replace(/[^\p{L}\p{N}_\-. ]/gu, "");
    }
    if (document.referrer) {
      try {
        const host = new URL(document.referrer).host;
        if (host && host !== window.location.host) a.referrer = host.slice(0, 100);
      } catch {
        /* ignore */
      }
    }
    a.landing_page = url.pathname.slice(0, 100);
    window.sessionStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage unavailable */
  }
}

export function getAttribution(): Attribution | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return undefined;
    const a = JSON.parse(raw) as Attribution;
    return a && typeof a === "object" ? a : undefined;
  } catch {
    return undefined;
  }
}
