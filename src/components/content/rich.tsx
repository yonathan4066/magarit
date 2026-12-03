import Link from "next/link";
import type { ReactNode } from "react";

/**
 * טקסט עשיר מינימלי: `[טקסט](/נתיב)` לקישור פנימי, `**הדגשה**`.
 * מאפשר קישור פנימי בתוך תוכן שמגיע מקבצי data, בלי HTML גולמי ובלי תלות בספריית markdown.
 */
const TOKEN = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g;

export function RichText({ text, linkClassName }: { text: string; linkClassName?: string }): ReactNode {
  const parts = text.split(TOKEN).filter((p) => p !== "");
  return parts.map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      const [, label, href] = link;
      return (
        <Link
          key={i}
          href={href}
          className={linkClassName ?? "underline decoration-amber-deep/50 decoration-1 underline-offset-[5px] transition-colors hover:text-amber-deep hover:decoration-amber-deep"}
        >
          {label}
        </Link>
      );
    }
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    if (bold) return <strong key={i} className="font-semibold">{bold[1]}</strong>;
    return <span key={i}>{part}</span>;
  });
}

/** גרסת טקסט נקי (ללא סימון) — ל-JSON-LD ול-llms.txt. */
export function plainText(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
}
