import type { Metadata } from "next";
import { SceneSvg } from "@/components/visualizer/SceneSvg";
import { projectToScene } from "@/lib/visualizer";
import { emptyProject, type ProjectSpec } from "@/lib/agent/types";

export const metadata: Metadata = { title: "QA scenes", robots: { index: false, follow: false } };

const P = (o: Partial<ProjectSpec>): ProjectSpec => ({ ...emptyProject("qa", "2026-01-01T00:00:00Z"), ...o });
const CASES: [string, ProjectSpec][] = [
  ["store channel", P({ journey: "store-sign", style: "channel-letters", text: "קפה לוטם", widthCm: 300, heightCm: 60, lighting: "front" })],
  ["store lightbox", P({ journey: "store-sign", style: "lightbox", text: "מספרת שירן", widthCm: 350, heightCm: 90, colors: { foreground: "#ffffff", background: "#c8102e" } })],
  ["banner fence", P({ journey: "banner", style: "banner", text: "בקרוב: פרויקט מגורים", subtext: "למכירה 054-0000000", widthCm: 400, heightCm: 150 })],
  ["banner facade", P({ journey: "banner", style: "banner", text: "מכירה כללית", widthCm: 800, heightCm: 300, colors: { foreground: "#ffffff", background: "#111113" } })],
  ["parking 1x1", P({ journey: "parking", style: "parking-sign", text: "יציאה", arrow: "left", widthCm: 100, heightCm: 100 })],
  ["parking outdoor", P({ journey: "parking", style: "parking-sign", text: "חניה", arrow: "up", widthCm: 60, heightCm: 90, environment: "outdoor" })],
  ["lobby halo", P({ journey: "general", style: "halo-letters", text: "אלפא הנדסה", widthCm: 220, heightCm: 45 })],
  ["lobby glass", P({ journey: "general", style: "glass-spacers", text: "משרד עו״ד כהן", widthCm: 90, heightCm: 60 })],
  ["store neon", P({ journey: "store-sign", style: "neon-flex", text: "בר יין", widthCm: 150, heightCm: 60 })],
  ["store panel", P({ journey: "store-sign", style: "panel", text: "אופטיקה", widthCm: 400, heightCm: 100, lighting: "front" })],
];

export default function Page() {
  return (
    <div className="mx-auto grid max-w-[1500px] gap-3 p-4 md:grid-cols-2">
      {CASES.flatMap(([name, p], i) =>
        [false, true].map((night) => (
          <figure key={name + night} className="overflow-hidden rounded-md bg-ink">
            <SceneSvg scene={projectToScene(p)} night={night} idPrefix={`q${i}${night ? "n" : "d"}`} className="w-full" />
            <figcaption className="p-1 text-xs text-mist">{name} {night ? "night" : "day"}</figcaption>
          </figure>
        )),
      )}
    </div>
  );
}
