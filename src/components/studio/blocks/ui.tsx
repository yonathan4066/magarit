import { cn } from "@/lib/utils";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * `disabled` is rendered as aria-disabled + a click guard, so a focused button keeps focus while the
 * engine is busy (WCAG 2.4.3 — a natively disabled button drops focus to <body>).
 */
function softDisabled({ disabled, onClick, ...p }: BtnProps): BtnProps {
  return {
    ...p,
    "aria-disabled": disabled || p["aria-disabled"] || undefined,
    onClick: (e) => {
      if (disabled) {
        e.preventDefault();
        return;
      }
      onClick?.(e);
    },
  };
}

/** Lit primary action — amber is reserved for "what is on". */
export function PrimaryButton({ className, ...p }: BtnProps) {
  return (
    <button
      type="button"
      {...softDisabled(p)}
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-amber px-5 text-sm font-medium text-ink transition-[background-color,opacity,transform] duration-300 ease-out-expo",
        "hover:bg-amber-soft active:scale-[0.98] aria-disabled:cursor-not-allowed aria-disabled:bg-carbon aria-disabled:text-steel aria-disabled:hover:bg-carbon aria-disabled:active:scale-100",
        className,
      )}
    />
  );
}

export function GhostButton({ className, ...p }: BtnProps) {
  return (
    <button
      type="button"
      {...softDisabled(p)}
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-iron px-5 text-sm text-mist transition-colors duration-300",
        "hover:border-aluminium/60 hover:text-chalk aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:border-iron aria-disabled:hover:text-mist",
        className,
      )}
    />
  );
}

export function Recommended({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-xs bg-ink/80 px-1.5 py-0.5 text-[0.6875rem] font-medium text-amber ring-1 ring-amber/30", className)}>
      <span aria-hidden className="size-1 rounded-full bg-amber" />
      מומלץ
    </span>
  );
}

/** Technical-drawing dimension callout: |←— label —→| */
export function DimLine({ label, className, vertical }: { label: React.ReactNode; className?: string; vertical?: boolean }) {
  if (vertical)
    return (
      <span className={cn("flex h-full flex-col items-center gap-1 text-[0.6875rem] text-steel", className)}>
        <span className="h-px w-2.5 bg-current" />
        <span className="w-px flex-1 bg-current opacity-50" />
        <span className="num [writing-mode:vertical-rl] rotate-180">{label}</span>
        <span className="w-px flex-1 bg-current opacity-50" />
        <span className="h-px w-2.5 bg-current" />
      </span>
    );
  return (
    <span className={cn("dim-line dim-tick px-0 text-steel", className)}>
      <span className="num">{label}</span>
    </span>
  );
}
