"use client";

import type { ProjectSpec } from "@/lib/agent/types";
import { business } from "@/lib/site";

export interface QuoteSubmitted {
  leadId: string;
  delivery: "sent" | "mocked" | "failed";
}

/**
 * Integration point for Agent F's QuoteForm (src/components/forms/QuoteForm.tsx).
 * TEMP fallback until it lands: direct contact details (no fake "sent" confirmation — E3).
 */
export function QuoteSlot({ compact }: { project?: ProjectSpec; onSubmitted?: (r: QuoteSubmitted) => void; compact?: boolean }) {
  return (
    <div className={compact ? "text-sm" : "text-[0.9375rem]"}>
      <p className="text-ink">טופס בקשת הצעת המחיר ייטען כאן.</p>
      <p className="mt-1 text-iron">
        בינתיים אפשר לפנות ישירות: <a className="num underline" href={`tel:${business.phone.e164}`}>{business.phone.display}</a> ·{" "}
        <a className="underline" href={`mailto:${business.leadsEmail}`}>{business.leadsEmail}</a>
      </p>
    </div>
  );
}
