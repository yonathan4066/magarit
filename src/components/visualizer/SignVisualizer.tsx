"use client";
import type { ProjectSpec } from "@/lib/agent/types";
import { SignArt } from "./SignArt";

export interface SignVisualizerProps {
  project: ProjectSpec;
  onPatch?: (p: Partial<ProjectSpec>) => void;
  onSnapshot?: (pngDataUrl: string) => void;
  variant?: "panel" | "full" | "compact";
  className?: string;
}

/** Placeholder — full engine in progress (Agent C). */
export function SignVisualizer({ project, className }: SignVisualizerProps) {
  return (
    <div className={className}>
      <SignArt style={project.style ?? "channel-letters"} lit text={project.text || "מאגרית"} className="w-full" />
      <p className="mt-2 text-xs text-steel">הדמיה רעיונית · אינה התחייבות לתוצאה סופית · המידות בקירוב</p>
    </div>
  );
}

export default SignVisualizer;
