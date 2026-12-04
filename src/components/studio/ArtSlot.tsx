import { Hammer, Handshake, Layers, Palette, Upload } from "lucide-react";
import type { ChoiceOption, DecalType, SignStyle } from "@/lib/agent/types";
import { SignArt } from "@/components/visualizer/SignArt";
import { cn } from "@/lib/utils";

/** Sign illustrations for choice cards: Agent C's SignArt for sign styles, quiet line icons for the rest. */
export function ArtSlot({
  visual,
  lit = true,
  className,
  text,
  size = "tile",
  decal,
}: {
  visual: NonNullable<ChoiceOption["visual"]>;
  lit?: boolean;
  className?: string;
  text?: string;
  /** "icon": the 44px square of a compact row — too small for typography */
  size?: "tile" | "icon";
  /** window-decal cards: the film to show (drawn by day — that is how the films differ most) */
  decal?: DecalType;
}) {
  const icon = "size-6 text-aluminium";
  // "לא בטוחים — תמליצו": SignArt's quiet typographic tile (never a "?" icon)
  if (visual === "unknown" && size === "tile")
    return <SignArt style={"unknown" as SignStyle} lit text="נבחר יחד" className={cn("block aspect-[16/10] w-full rounded-sm", className)} />;
  const Icon = { material: Layers, color: Palette, install: Hammer, upload: Upload, unknown: Handshake }[visual as string] as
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
      lit={visual === "window-decal" ? false : lit}
      text={text}
      decal={decal}
      className={cn("block aspect-[16/10] w-full rounded-sm", className)}
    />
  );
}
