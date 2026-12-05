import { SignArt } from "@/components/visualizer/SignArt";
import { cn } from "@/lib/utils";
import type { ArtSpec } from "./sign-style";

/** איור מייצג של סוג שלט. תמיד מסומן "המחשה" — אין כאן צילום של עבודה אמיתית (D-008). */
export function ProductArt({
  art,
  className,
  caption = true,
  captionClassName,
}: {
  art: ArtSpec;
  className?: string;
  caption?: boolean;
  captionClassName?: string;
}) {
  const dark = Boolean(art.lit);
  return (
    <div className={cn("relative aspect-[8/5] overflow-hidden rounded-sm", dark ? "bg-graphite" : "bg-mist/60", className)}>
      <SignArt {...art} className="absolute inset-0 size-full" />
      {caption ? (
        <span
          className={cn(
            "absolute bottom-2 end-2 rounded-xs px-1.5 py-0.5 text-[0.6875rem] leading-none tracking-wide",
            dark ? "bg-black/55 text-aluminium" : "bg-chalk/85 text-graphite",
            captionClassName,
          )}
        >
          המחשה
        </span>
      ) : null}
    </div>
  );
}
