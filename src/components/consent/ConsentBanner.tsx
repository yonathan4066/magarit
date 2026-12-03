"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { CONSENT_EVENT, CONSENT_KEY, OPEN_CONSENT_EVENT, readConsent, writeConsent, type ConsentState } from "@/lib/analytics/consent";
import { captureAttribution } from "@/lib/analytics/attribution";
import { track } from "@/lib/analytics/track";
import { isAnalyticsEvent } from "@/lib/analytics/events";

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
  const pathname = usePathname();

  useEffect(() => {
    captureAttribution();
    const open = () => setSettingsOpen(true);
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
  }, []);

  useEffect(() => {
    if (consent?.analytics) track("page_view");
  }, [pathname, consent?.analytics]);

  const decide = useCallback((analytics: boolean, marketing: boolean) => {
    const prev = readConsent();
    writeConsent({ analytics, marketing });
    setSettingsOpen(false);
    if (analytics) track("consent_updated", { analytics, marketing, first: !prev });
  }, []);

  const showBanner = hydrated && !consent && !settingsOpen;
  // In the app surfaces the composer lives at the bottom of the viewport — dock the banner at the top there
  // so it never covers the primary action (found in E2E: it intercepted the Studio "send" button).
  const appSurface = !!pathname && (pathname.startsWith("/studio") || pathname.startsWith("/project/"));

  return (
    <>
      {showBanner && (
        <section
          role="region"
          aria-label="הגדרות פרטיות ועוגיות"
          dir="rtl"
          className={`fixed inset-x-3 z-[60] mx-auto max-w-[760px] rounded-[var(--radius-lg)] border border-line bg-chalk text-ink shadow-[0_18px_60px_-20px_rgb(10_10_11/0.45)] md:inset-x-6 ${
            appSurface ? "top-[calc(64px+env(safe-area-inset-top))] p-4 md:p-5" : "bottom-[calc(12px+var(--safe-b))] p-5 md:p-6"
          }`}
        >
          {/* Kept deliberately short: this client-only banner must not become the page's LCP element (Lighthouse mobile). */}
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
            <button type="button" onClick={() => setSettingsOpen(true)} className="min-h-11 rounded-full border border-ink/25 px-4 text-sm font-semibold text-ink transition hover:border-ink sm:px-5">
              הגדרות
            </button>
          </div>
        </section>
      )}
      {settingsOpen && <ConsentDialog initial={consent} onSave={decide} onClose={() => setSettingsOpen(false)} />}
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
