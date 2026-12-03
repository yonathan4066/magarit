import { Hammer, Layers, Palette, Upload } from "lucide-react";
import type { ChoiceOption, SignStyle } from "@/lib/agent/types";
import { SignArt } from "@/components/visualizer/SignArt";
import { cn } from "@/lib/utils";

/** Sign illustrations for choice cards: Agent C's SignArt for sign styles, quiet line icons for the rest. */
export function ArtSlot({ visual, lit = true, className, text }: { visual: NonNullable<ChoiceOption["visual"]>; lit?: boolean; className?: string; text?: string }) {
  const icon = "size-6 text-aluminium";
  // "לא בטוחים — תמליצו": SignArt's quiet typographic tile, not a "?" icon
  if (visual === "unknown")
    return <SignArt style={"unknown" as SignStyle} lit text="נבחר יחד" className={cn("block aspect-[16/10] w-full rounded-sm", className)} />;
  const Icon = { material: Layers, color: Palette, install: Hammer, upload: Upload }[visual as string] as
    | typeof Layers
    | undefined;
  if (Icon)
    return (
      <div aria-hidden className={cn("brushed grid aspect-[16/10] w-full place-items-center rounded-sm", className)}>
        <Icon className={icon} strokeWidth={1.25} />
      </div>
    );
  return (
    <SignArt
      style={visual as Parameters<typeof SignArt>[0]["style"]}
      lit={lit}
      text={text}
      className={cn("block aspect-[16/10] w-full rounded-sm", className)}
    />
  );
}
