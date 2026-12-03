import type { ChoiceOption } from "@/lib/agent/types";
import { StyleArt } from "./StyleArt";

/**
 * Single integration point for sign illustrations in the studio.
 * Swap to Agent C's `SignArt` here once src/components/visualizer/SignArt.tsx is available.
 */
export function ArtSlot({ visual, lit = true, className }: { visual: NonNullable<ChoiceOption["visual"]>; lit?: boolean; className?: string }) {
  return <StyleArt visual={visual} lit={lit} className={className} />;
}
