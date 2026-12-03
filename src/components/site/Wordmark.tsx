import { cn } from "@/lib/utils";

/**
 * Temporary typographic wordmark (the company's real logo was not supplied — see DECISIONS.md D-006).
 * "מאגרית" in heavy Heebo + "מימד" set on a dimension line — the brand's signature motif.
 */
export function Wordmark({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  return (
    <span
      className={cn("inline-flex items-baseline gap-2 select-none", tone === "light" ? "text-chalk" : "text-ink", className)}
      aria-label="מאגרית מימד"
    >
      <span aria-hidden className="text-[1.15em] font-[850] tracking-[-0.03em] leading-none">מאגרית</span>
      <span aria-hidden className="relative text-[0.8em] font-[350] tracking-[0.02em] leading-none">
        מימד
        <span className="absolute -bottom-[0.35em] inset-x-0 h-[1px] bg-current opacity-60" />
        <span className="absolute -bottom-[0.55em] start-0 h-[0.45em] w-[1px] bg-current opacity-60" />
        <span className="absolute -bottom-[0.55em] end-0 h-[0.45em] w-[1px] bg-current opacity-60" />
      </span>
    </span>
  );
}
