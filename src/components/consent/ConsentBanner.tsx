"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { CONSENT_EVENT, CONSENT_KEY, OPEN_CONSENT_EVENT, readConsent, writeConsent, type ConsentState } from "@/lib/analytics/consent";
import { captureAttribution } from "@/lib/analytics/attribution";
import { track } from "@/lib/analytics/track";
import { isAnalyticsEvent } from "@/lib/analytics/events";
import { CONSENT_SLOT_EVENT } from "./ConsentSlot";

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID || "";
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";
const SAFE_ID = /^[A-Za-z0-9-]{4,40}$/;

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === CONSENT_KEY && cb();
  window.addEventListener(CONSENT_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CONSENT_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}
let cache: { raw: string | null; value: ConsentState | null } = { raw: null, value: null };
function snapshot(): ConsentState | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CONSENT_KEY);
  } catch {
    /* ignore */
  }
  if (raw !== cache.raw) cache = { raw, value: readConsent() };
  return cache.value;
}

/**
 * Cookie / analytics consent banner + settings dialog + consent-gated tag loading.
 * Mount ONCE in the root layout (inside <body>). No dark patterns: "דחייה" has the same weight as "אישור".
 * Also: captures UTM/referrer, tracks page_view (only with consent), bridges `magarit:track` DOM events.
 */
export function ConsentBanner() {
  const consent = useSyncExternalStore(subscribe, snapshot, () => null);
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const pathname = usePathname();
  const bannerRef = useRef<HTMLElement>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  /** where focus goes when the settings dialog closes: the opener, or the banner's own "הגדרות" when it re-appears */
  const returnTo = useRef<HTMLElement | null>(null);
  const refocusBanner = useRef(false);

  const openSettings = useCallback(() => {
    const a = document.activeElement;
    returnTo.current = a instanceof HTMLElement && a !== document.body ? a : null;
    refocusBanner.current = !!bannerRef.current?.contains(a);
    setSettingsOpen(true);
  }, []);

  useEffect(() => {
    const onSlot = (e: Event) => setSlot((e as CustomEvent<HTMLElement | null>).detail ?? null);
    window.addEventListener(CONSENT_SLOT_EVENT, onSlot);
    const existing = document.querySelector<HTMLElement>("[data-consent-slot]");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (existing) setSlot(existing);
    return () => window.removeEventListener(CONSENT_SLOT_EVENT, onSlot);
  }, []);

  useEffect(() => {
    captureAttribution();
    const open = () => openSettings();
    const bridge = (e: Event) => {
      const d = (e as CustomEvent<{ name?: string; props?: Record<string, string | number | boolean | undefined> }>).detail;
      if (d?.name && isAnalyticsEvent(d.name)) track(d.name, d.props);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, open);
    window.addEventListener("magarit:track", bridge);
    return () => {
      window.removeEventListener(OPEN_CONSENT_EVENT, open);
      window.removeEventListener("magarit:track", bridge);
    };
  }, [openSettings]);

  // the pre-paint flag only matters while a decision exists; once there is none (cleared, version bump) the banner must show
  useEffect(() => {
    if (hydrated && !consent) document.documentElement.removeAttribute("data-consent");
  }, [hydrated, consent]);

  useEffect(() => {
    if (consent?.analytics) track("page_view");
  }, [pathname, consent?.analytics]);

  /**
   * A6: focus is restored AFTER React has unmounted the dialog / banner. Focusing while the native modal is still
   * open is ignored (everything outside it is inert), and a banner button that just disappeared drops focus to <body>.
   */
  const [focusRequest, setFocusRequest] = useState(0);
  const restoreFocus = useCallback(() => setFocusRequest((n) => n + 1), []);
  useEffect(() => {
    if (!focusRequest || settingsOpen) return;
    const t = returnTo.current;
    returnTo.current = null;
    if (t?.isConnected) {
      t.focus();
      if (document.activeElement === t) return;
    }
    // no opener (a decision made in the banner itself), or it is gone: the Studio composer, else the main landmark
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const composer = document.getElementById("studio-input");
    // desktop: straight back to typing. A phone tap must not pop the on-screen keyboard → the main landmark instead
    if (composer && !touch) {
      composer.focus({ preventScroll: true });
      return;
    }
    // phone: the composer box itself (the strip sat right above it) — focusable, but no on-screen keyboard (closure A6)
    const box = composer?.closest("form");
    if (box instanceof HTMLElement) {
      if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1");
      box.focus({ preventScroll: true });
      return;
    }
    const main = document.getElementById("main") ?? document.querySelector("main");
    if (main instanceof HTMLElement && getComputedStyle(main).display !== "contents") {
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
  }, [focusRequest, settingsOpen]);

  const decide = useCallback(
    (analytics: boolean, marketing: boolean) => {
      const prev = readConsent();
      writeConsent({ analytics, marketing });
      setSettingsOpen(false);
      refocusBanner.current = false;
      restoreFocus();
      if (analytics) track("consent_updated", { analytics, marketing, first: !prev });
    },
    [restoreFocus],
  );

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    // opened from the banner → the banner comes back; its "הגדרות" button takes focus (effect below)
    if (!refocusBanner.current) restoreFocus();
  }, [restoreFocus]);

  const studio = !!pathname && pathname.startsWith("/studio");
  const project = !!pathname && pathname.startsWith("/project/");
  // Content pages: the bottom card is server-rendered so it paints with the first frame instead of after hydration
  // (it was the late LCP element on pages with a short h1). A visitor who already decided is covered by the inline
  // <head> script (html[data-consent] hides [data-consent-ssr] before first paint). Studio / project keep their
  // client-only strips: their position depends on the composer slot.
  const showBanner = !consent && !settingsOpen && (hydrated || (!studio && !project));
  // Studio: a compact strip in the flow just above the composer (never over the first reply or the send button).
  // Project page: a compact strip at the bottom. Elsewhere: the bottom card (short — must never be the LCP element).
  const inSlot = studio && !!slot?.isConnected;
  const docked = !inSlot && (studio || project);

  useEffect(() => {
    if (showBanner && refocusBanner.current) {
      refocusBanner.current = false;
      settingsBtnRef.current?.focus();
      returnTo.current = null;
    }
  }, [showBanner]);

  // A6: while a fixed banner is shown, keep focused/scrolled-to elements clear of it
  useLayoutEffect(() => {
    const el = bannerRef.current;
    if (!showBanner || inSlot || !el) return;
    const root = document.documentElement;
    const body = document.body;
    const fixedTop = studio;
    const prevBodyPad = body.style.paddingBottom;
    const apply = () => {
      const h = Math.ceil(el.getBoundingClientRect().height) + 24;
      if (fixedTop) root.style.scrollPaddingTop = `${h + 64}px`;
      else {
        root.style.scrollPaddingBottom = `${h}px`;
        // the page can scroll its last row (footer links) above the banner, not only "scroll into view" targets
        body.style.paddingBottom = `${h}px`;
      }
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.scrollPaddingTop = "";
      root.style.scrollPaddingBottom = "";
      body.style.paddingBottom = prevBodyPad;
    };
  }, [showBanner, inSlot, studio]);

  const policy = (
    <Link href="/privacy" className="font-semibold text-amber-deep underline underline-offset-4">
      מדיניות הפרטיות
    </Link>
  );

  // "אישור הכול" and "דחייה" carry exactly the same weight (no dark pattern)
  const stripBtn = inSlot
    ? "min-h-10 rounded-full border border-iron bg-carbon px-4 text-[0.8125rem] font-semibold text-chalk transition-colors hover:border-aluminium/70"
    : "min-h-10 rounded-full border border-ink bg-ink px-4 text-[0.8125rem] font-bold text-chalk transition hover:bg-graphite";
  const strip =
    showBanner && (inSlot || docked) ? (
      <section
        ref={bannerRef}
        role="region"
        aria-label="הגדרות פרטיות ועוגיות"
        dir="rtl"
        data-variant={inSlot ? "slot" : "docked"}
        className={
          inSlot
            ? "mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] border border-iron/70 bg-graphite px-4 py-2.5 text-mist"
            : `fixed inset-x-3 z-[60] mx-auto flex max-w-[760px] flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-lg)] border border-line bg-chalk px-4 py-3 text-ink shadow-[0_18px_60px_-20px_rgb(10_10_11/0.45)] md:inset-x-6 ${
                studio ? "top-[calc(64px+env(safe-area-inset-top))]" : "bottom-[calc(12px+var(--safe-b))]"
              }`
        }
      >
        <p className={`min-w-[12rem] flex-1 text-[0.8125rem] leading-snug ${inSlot ? "text-mist" : "text-iron"}`}>
          <span className={`font-bold ${inSlot ? "text-chalk" : "text-ink"}`}>עוגיות:</span> מדידה אנונימית רק באישורכם — {studio ? "הסטודיו" : "האתר"} עובד גם בלי.{" "}
          {inSlot ? (
            <Link href="/privacy" className="text-chalk underline decoration-iron underline-offset-4 hover:decoration-chalk">
              פרטיות
            </Link>
          ) : (
            policy
          )}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => decide(true, true)} className={stripBtn}>
            אישור הכול
          </button>
          <button type="button" onClick={() => decide(false, false)} className={stripBtn}>
            דחייה
          </button>
          <button
            ref={settingsBtnRef}
            type="button"
            onClick={openSettings}
            className={
              inSlot
                ? "min-h-10 rounded-full px-3 text-[0.8125rem] text-mist underline decoration-iron underline-offset-4 hover:text-chalk"
                : "min-h-10 rounded-full px-3 text-[0.8125rem] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
            }
          >
            הגדרות
          </button>
        </div>
      </section>
    ) : null;

  return (
    <>
      {strip && (inSlot ? createPortal(strip, slot!) : strip)}
      {showBanner && !inSlot && !docked && (
        <section
          ref={bannerRef}
          role="region"
          aria-label="הגדרות פרטיות ועוגיות"
          dir="rtl"
          data-consent-ssr=""
          className="fixed inset-x-3 bottom-[calc(12px+var(--safe-b))] z-[60] mx-auto max-w-[760px] rounded-[var(--radius-lg)] border border-line bg-chalk p-5 text-ink shadow-[0_18px_60px_-20px_rgb(10_10_11/0.45)] md:inset-x-6 md:p-6"
        >
          {/* Server-rendered on content pages (paints with FCP) and kept short. */}
          <h2 className="text-base font-extrabold tracking-tight">פרטיות ועוגיות</h2>
          <p className="mt-1 text-sm leading-relaxed text-iron">
            עוגיות מדידה אנונימיות — רק באישורכם. האתר עובד גם בלי, ואין עוגיות שיווק ללא הסכמה.{" "}
            <Link href="/privacy" className="font-semibold text-amber-deep underline underline-offset-4">
              מדיניות הפרטיות
            </Link>
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <button type="button" onClick={() => decide(true, true)} className="min-h-11 rounded-full border border-ink bg-ink px-4 text-sm font-bold text-chalk transition hover:bg-graphite sm:px-5">
              אישור הכול
            </button>
            <button type="button" onClick={() => decide(false, false)} className="min-h-11 rounded-full border border-ink bg-ink px-4 text-sm font-bold text-chalk transition hover:bg-graphite sm:px-5">
              דחייה
            </button>
            <button ref={settingsBtnRef} type="button" onClick={openSettings} className="min-h-11 rounded-full border border-ink/25 px-4 text-sm font-semibold text-ink transition hover:border-ink sm:px-5">
              הגדרות
            </button>
          </div>
        </section>
      )}
      {settingsOpen && <ConsentDialog initial={consent} onSave={decide} onClose={closeSettings} />}
      <ConsentGatedTags consent={consent} />
    </>
  );
}

function ConsentDialog({ initial, onSave, onClose }: { initial: ConsentState | null; onSave: (a: boolean, m: boolean) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [analytics, setAnalytics] = useState(initial?.analytics ?? false);
  const [marketing, setMarketing] = useState(initial?.marketing ?? false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      dir="rtl"
      aria-labelledby="consent-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(560px,calc(100vw-24px))] rounded-[var(--radius-lg)] border border-line bg-chalk p-0 text-ink backdrop:bg-ink/55"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="consent-title" className="text-xl font-extrabold tracking-tight">
            הגדרות עוגיות ופרטיות
          </h2>
          <button type="button" onClick={onClose} className="-m-2 grid size-11 place-items-center rounded-full text-2xl leading-none text-iron hover:bg-paper" aria-label="סגירה">
            ×
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-iron">בחרו אילו נתונים נאסוף. אפשר לשנות את הבחירה בכל עת מהקישור &quot;הגדרות עוגיות&quot; בתחתית האתר.</p>
        <ul className="mt-5 divide-y divide-line border-y border-line">
          <ConsentRow id="c-necessary" title="הכרחיות" desc="שמירת הפרויקט שלכם בדפדפן, אבטחה וזכירת הבחירה הזו. תמיד פעילות." checked disabled onChange={() => undefined} />
          <ConsentRow id="c-analytics" title="מדידה ואנליטיקס" desc="נתוני שימוש אנונימיים (ללא שם, טלפון או תוכן השיחה) לשיפור האתר. Google Analytics — רק אם הוגדר." checked={analytics} onChange={setAnalytics} />
          <ConsentRow id="c-marketing" title="שיווק" desc="מדידת קמפיינים (למשל Meta Pixel) — ללא העברת פרטים מזהים." checked={marketing} onChange={setMarketing} />
        </ul>
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          <button type="button" onClick={() => onSave(analytics, marketing)} className="min-h-11 rounded-full border border-ink bg-ink px-4 font-bold text-chalk hover:bg-graphite">
            שמירת הבחירה
          </button>
          <button type="button" onClick={() => onSave(false, false)} className="min-h-11 rounded-full border border-ink/30 px-4 font-semibold hover:border-ink">
            דחיית הכול
          </button>
          <button type="button" onClick={() => onSave(true, true)} className="min-h-11 rounded-full border border-ink/30 px-4 font-semibold hover:border-ink">
            אישור הכול
          </button>
        </div>
      </div>
    </dialog>
  );
}

function ConsentRow({ id, title, desc, checked, disabled, onChange }: { id: string; title: string; desc: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <li className="flex items-start justify-between gap-4 py-4">
      <div>
        <label htmlFor={id} className="font-bold">
          {title}
        </label>
        <p id={`${id}-d`} className="mt-1 text-sm leading-relaxed text-iron">
          {desc}
        </p>
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-describedby={`${id}-d`}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-6 shrink-0 cursor-pointer accent-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-60"
      />
    </li>
  );
}

/** Third-party tags load ONLY with consent AND a configured id (neither is set in this environment → nothing loads). */
function ConsentGatedTags({ consent }: { consent: ConsentState | null }) {
  const ga = consent?.analytics && SAFE_ID.test(GA4_ID);
  const px = consent?.marketing && SAFE_ID.test(PIXEL_ID);
  return (
    <>
      {ga && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('consent','update',{analytics_storage:'granted',ad_storage:'${px ? "granted" : "denied"}',ad_user_data:'denied',ad_personalization:'denied'});gtag('config','${GA4_ID}',{anonymize_ip:true,allow_google_signals:false});`}
          </Script>
        </>
      )}
      {px && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${PIXEL_ID}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  );
}
