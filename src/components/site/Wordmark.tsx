import { cn } from "@/lib/utils";

/**
 * Temporary typographic wordmark (the company's real logo was not supplied — see DECISIONS.md D-006).
 * "מאגרית" in heavy Heebo + "מימד" set on a dimension line — the brand's signature motif.
 * The visible text is the accessible name ("מאגרית מימד"), so links wrapping it need no aria-label.
 * `tone="current"` inherits the surrounding colour (the adaptive site header).
 */
export function Wordmark({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" | "current" }) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-2 select-none",
        tone === "light" ? "text-chalk" : tone === "dark" ? "text-ink" : undefined,
        className,
      )}
    >
      <span className="text-[1.15em] leading-none font-[850] tracking-[-0.03em]">מאגרית</span>{" "}
      <span className="relative text-[0.8em] leading-none font-[350] tracking-[0.02em]">
        מימד
        <span aria-hidden className="absolute inset-x-0 -bottom-[0.35em] h-[1px] bg-current opacity-60" />
        <span aria-hidden className="absolute start-0 -bottom-[0.55em] h-[0.45em] w-[1px] bg-current opacity-60" />
        <span aria-hidden className="absolute end-0 -bottom-[0.55em] h-[0.45em] w-[1px] bg-current opacity-60" />
      </span>
    </span>
  );
}
