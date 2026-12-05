import { business } from "@/lib/site";
import type { ProjectSpec } from "@/lib/agent/types";
import { projectSummaryText } from "./labels";

/** Human handoff links. Nothing is sent automatically — these only open the user's own apps. */
export function handoffLinks(p?: ProjectSpec, projectUrl?: string) {
  const summary = p ? projectSummaryText(p) : "";
  const intro = "שלום, הגעתי מ-Magarit Studio ואשמח לדבר עם נציג.";
  const body = [intro, summary, projectUrl ? `סיכום: ${projectUrl}` : ""].filter(Boolean).join("\n\n");
  const waNumber = business.phone.e164.replace(/\D/g, "");
  return {
    phoneDisplay: business.phone.display,
    tel: `tel:${business.phone.e164}`,
    mailto: `mailto:${business.leadsEmail}?subject=${encodeURIComponent(`פנייה מ-Magarit Studio${p ? ` · פרויקט ${p.id.slice(0, 8)}` : ""}`)}&body=${encodeURIComponent(body)}`,
    whatsapp: `https://wa.me/${waNumber}?text=${encodeURIComponent(body.slice(0, 1500))}`,
  };
}
