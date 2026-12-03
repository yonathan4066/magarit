"use client";

import { openConsentSettings } from "@/lib/analytics/consent";

/** Footer link that re-opens the consent dialog. Requires <ConsentBanner /> mounted in the root layout. */
export function ConsentSettingsLink({ className, children = "הגדרות עוגיות" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" onClick={openConsentSettings} className={className ?? "cursor-pointer text-start hover:text-chalk"}>
      {children}
    </button>
  );
}
