"use client";

import { useEffect, useRef } from "react";

export const CONSENT_SLOT_EVENT = "magarit:consent-slot";

/**
 * Where an app surface (the Studio) wants the consent banner: in the normal flow just above its composer,
 * so it never covers the first AI reply nor the send button. <ConsentBanner /> portals into the newest slot.
 */
export function ConsentSlot({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    window.dispatchEvent(new CustomEvent(CONSENT_SLOT_EVENT, { detail: el }));
    return () => {
      window.dispatchEvent(new CustomEvent(CONSENT_SLOT_EVENT, { detail: null }));
    };
  }, []);
  return <div ref={ref} data-consent-slot className={className} />;
}
