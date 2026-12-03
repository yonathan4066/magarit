import { SignArt } from "@/components/visualizer/SignArt";
import type { SignStyle } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

/** איור מייצג של סוג שלט. תמיד מסומן "המחשה" — אין כאן צילום של עבודה אמיתית (D-008). */
export function ProductArt({
  style,
  lit,
  className,
  caption = true,
}: {
  style: SignStyle;
  lit?: boolean;
  className?: string;
  caption?: boolean;
}) {
  return (
    <div className={cn("relative aspect-[8/5] overflow-hidden rounded-sm bg-mist/60", className)}>
      <SignArt style={style} lit={lit} className="absolute inset-0 size-full object-cover" />
      {caption ? (
        <span className={cn("absolute bottom-2 end-2 rounded-xs px-1.5 py-0.5 text-[0.6875rem] tracking-wide", lit ? "bg-black/50 text-aluminium" : "bg-chalk/80 text-graphite")}>
          המחשה
        </span>
      ) : null}
    </div>
  );
}
