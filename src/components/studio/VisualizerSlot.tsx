"use client";

import dynamic from "next/dynamic";
import type { ProjectSpec } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

/** Agent C's visualizer is heavy (canvas, scenes) — load it only on the client, only when shown. */
const SignVisualizer = dynamic(() => import("@/components/visualizer/SignVisualizer").then((m) => m.SignVisualizer), {
  ssr: false,
  loading: () => <VisualizerSkeleton />,
});

export function VisualizerSlot({
  project,
  onPatch,
  onSnapshot,
  onReplaceFile,
  variant = "panel",
  className,
}: {
  project: ProjectSpec;
  onPatch?: (p: Partial<ProjectSpec>) => void;
  onSnapshot?: (png: string) => void;
  /** the customer swaps their print file from the visualizer (m4) */
  onReplaceFile?: (file: File) => Promise<string | null>;
  variant?: "panel" | "full" | "compact";
  className?: string;
}) {
  return <SignVisualizer project={project} onPatch={onPatch} onSnapshot={onSnapshot} onReplaceFile={onReplaceFile} variant={variant} className={className} />;
}

export function VisualizerSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-md bg-graphite", className)} aria-busy="true" aria-label="טוען הדמיה">
      <div className="h-[1px] w-1/2 bg-iron">
        <div className="h-full w-1/3 animate-[shimmer_1.4s_ease-in-out_infinite] bg-amber/70 motion-reduce:animate-none" />
      </div>
      <style>{`@keyframes shimmer{0%{transform:translateX(150%)}100%{transform:translateX(-250%)}}`}</style>
    </div>
  );
}
