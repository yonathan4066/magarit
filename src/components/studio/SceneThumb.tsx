"use client";

import { useMemo } from "react";
import type { ProjectSpec } from "@/lib/agent/types";
import { projectToScene } from "@/lib/visualizer/scene";
import { SceneSvg } from "@/components/visualizer/SceneSvg";

/**
 * A light, non-interactive render of the current visual (same scene engine as the workspace, thumb quality).
 * Loaded lazily by the chat preview card so the scene artwork stays out of the main studio chunk.
 */
export default function SceneThumb({
  project,
  id,
  className,
  focus,
}: {
  project: ProjectSpec;
  id: string;
  className?: string;
  /** "sign": small comparison tiles — never crop the sign off a facade photo (letterbox instead) */
  focus?: "sign";
}) {
  const scene = useMemo(() => projectToScene(project, { aspect: 16 / 9 }), [project]);
  const night = !scene.photo && scene.sign.lighting !== "none";
  const fit = focus === "sign" && scene.photo ? "meet" : "slice";
  return (
    <SceneSvg
      scene={scene}
      night={night}
      idPrefix={`th${id}`}
      quality="thumb"
      showDims={false}
      fit={fit}
      title={`הדמיה רעיונית: ${scene.sign.text}`}
      className={className}
    />
  );
}
