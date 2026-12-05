import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * קו מידה בסגנון שרטוט ייצור: |—— תווית ——|  (מוטיב החתימה "מימד").
 * דקורטיבי בלבד: התווית כבר מופיעה כטקסט באזור הסמוך, לכן aria-hidden.
 */
export function DimLine({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn("flex items-center gap-3 text-steel", className)}>
      <span className="h-3 w-px bg-current" />
      <span className="h-px flex-1 bg-current opacity-50" />
      {children ? <span className="whitespace-nowrap text-xs tracking-wide">{children}</span> : null}
      {children ? <span className="h-px flex-1 bg-current opacity-50" /> : null}
      <span className="h-3 w-px bg-current" />
    </div>
  );
}
