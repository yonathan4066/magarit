import type { LightingMode, ProjectSpec, SignStyle } from "@/lib/agent/types";
import { signFromProject } from "@/lib/visualizer/scene";
import { SignBody } from "./SignBody";

export interface SignArtProps {
  style: SignStyle;
  /** night "product shot": the sign is switched on (or lit by wall-wash lamps when it has no own light) */
  lit?: boolean;
  className?: string;
  /** accessible name → <title>; when absent the art is decorative (aria-hidden) */
  title?: string;
  /** text on the sign (default: a neutral word per style) */
  text?: string;
}

const VB_W = 320;
const VB_H = 200;
/** wall bleed beyond the viewBox: fills any container aspect (meet), so the sign is never cropped */
const BLEED = { x: -640, y: -400, width: 1600, height: 1000 };

interface Shot {
  w: number;
  h: number;
  text: string;
  subtext?: string;
  arrow?: ProjectSpec["arrow"];
  fg?: string;
  bg?: string;
  accent?: string;
  litMode: LightingMode;
  wall: "plaster" | "fence" | "concrete" | "stone";
  /** fraction of the frame width the sign occupies */
  fill: number;
}

const SHOTS: Record<SignStyle, Shot> = {
  "channel-letters": {
    w: 260,
    h: 60,
    text: "מאגרית",
    litMode: "front",
    wall: "stone",
    fill: 0.78,
  },
  "halo-letters": {
    w: 240,
    h: 56,
    text: "מאגרית",
    litMode: "halo",
    wall: "stone",
    fill: 0.76,
  },
  "flat-letters": {
    w: 240,
    h: 56,
    text: "מאגרית",
    fg: "#1b1b1e",
    litMode: "front",
    wall: "plaster",
    fill: 0.74,
  },
  lightbox: {
    w: 220,
    h: 70,
    text: "מאגרית",
    litMode: "internal",
    wall: "stone",
    fill: 0.72,
  },
  panel: {
    w: 220,
    h: 70,
    text: "מאגרית",
    litMode: "front",
    wall: "plaster",
    fill: 0.7,
  },
  banner: {
    w: 300,
    h: 100,
    text: "פתיחה חגיגית",
    subtext: "בקרוב בסניף החדש",
    litMode: "front",
    wall: "fence",
    fill: 0.8,
  },
  "glass-spacers": {
    w: 90,
    h: 50,
    text: "מאגרית",
    litMode: "halo",
    wall: "plaster",
    fill: 0.66,
  },
  "neon-flex": {
    w: 120,
    h: 45,
    text: "מאגרית",
    litMode: "internal",
    wall: "stone",
    fill: 0.72,
  },
  "parking-sign": {
    w: 100,
    h: 100,
    text: "יציאה",
    arrow: "left",
    litMode: "internal",
    wall: "concrete",
    fill: 0.42,
  },
};

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/**
 * Art-directed "product shot" of a sign type — pure SVG, Server-Component safe.
 * Original illustration (not a photo of a real job) — see DECISIONS D-008.
 */
export function SignArt({
  style,
  lit = false,
  className,
  title,
  text,
}: SignArtProps) {
  const shot = SHOTS[style];
  const id = `sa${hash(`${style}|${lit}|${text ?? ""}|${title ?? ""}`)}`;
  const project: ProjectSpec = {
    id: "art",
    createdAt: "",
    updatedAt: "",
    journey: "general",
    stage: "visualize",
    attachments: [],
    style,
    text: text?.trim() || shot.text,
    subtext: text?.trim() ? undefined : shot.subtext,
    arrow: shot.arrow,
    widthCm: shot.w,
    heightCm: shot.h,
    lighting: lit ? shot.litMode : "none",
    colorTemperatureK: style === "parking-sign" || style === "glass-spacers" ? 4000 : 3000,
    colors:
      shot.fg || shot.bg
        ? {
            foreground: shot.fg ?? "#ffffff",
            background: shot.bg ?? "#1b1b1e",
            accent: shot.accent,
          }
        : undefined,
  };
  const sign = signFromProject(project);
  const s = Math.min(
    (VB_W * shot.fill) / sign.widthCm,
    (VB_H * 0.58) / sign.heightCm,
  );
  const cy = style === "parking-sign" ? VB_H * 0.46 : VB_H * 0.5;
  const night = lit;

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      preserveAspectRatio="xMidYMid meet"
      overflow="hidden"
      data-sign-art={style}
    >
      {title ? <title>{title}</title> : null}
      <Wall kind={shot.wall} night={night} id={id} />
      <g transform={`translate(${VB_W / 2} ${cy}) scale(${s})`}>
        <SignBody sign={sign} night={night} id={id} quality="thumb" />
      </g>
      {/* dimension-line motif (brand signature) */}
      <g
        opacity={night ? 0.32 : 0.38}
        stroke={night ? "#b9bcc2" : "#3a3a40"}
        strokeWidth={0.6}
        fill="none"
      >
        {(() => {
          const half = (sign.widthCm * s) / 2;
          const y = Math.min(VB_H - 14, cy + (sign.heightCm * s) / 2 + 16);
          return (
            <>
              <path d={`M${VB_W / 2 - half} ${y}H${VB_W / 2 + half}`} />
              <path
                d={`M${VB_W / 2 - half} ${y - 4}v8M${VB_W / 2 + half} ${y - 4}v8`}
              />
              <path
                d={`M${VB_W / 2 - half - 2} ${y + 2}l4 -4M${VB_W / 2 + half - 2} ${y + 2}l4 -4`}
              />
            </>
          );
        })()}
      </g>
    </svg>
  );
}

function Wall({
  kind,
  night,
  id,
}: {
  kind: Shot["wall"];
  night: boolean;
  id: string;
}) {
  const base = night
    ? {
        plaster: "#18181b",
        fence: "#17181a",
        concrete: "#1a1a1c",
        stone: "#151517",
      }[kind]
    : {
        plaster: "#ece8e1",
        fence: "#dcdad5",
        concrete: "#d3d0ca",
        stone: "#e4e0d8",
      }[kind];
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-wl`} gradientUnits="userSpaceOnUse" cx={112} cy={-20} r={360}>
          <stop
            offset="0"
            stopColor="#ffffff"
            stopOpacity={night ? 0.05 : 0.5}
          />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity={0} />
          <stop
            offset="1"
            stopColor="#000000"
            stopOpacity={night ? 0.5 : 0.12}
          />
        </radialGradient>
        {kind === "fence" ? (
          <pattern
            id={`${id}-corr`}
            width={9}
            height={10}
            patternUnits="userSpaceOnUse"
          >
            <rect
              width={4.5}
              height={10}
              fill="#fff"
              opacity={night ? 0.02 : 0.28}
            />
            <rect
              x={4.5}
              width={4.5}
              height={10}
              fill="#000"
              opacity={night ? 0.15 : 0.07}
            />
          </pattern>
        ) : null}
        {kind === "stone" ? (
          <pattern
            id={`${id}-stone`}
            width={80}
            height={26}
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 25.5H80M40 0V13M0 13H80M10 13V26"
              stroke={night ? "#000" : "#000"}
              strokeOpacity={night ? 0.35 : 0.06}
              strokeWidth={0.6}
              fill="none"
            />
          </pattern>
        ) : null}
      </defs>
      <rect {...BLEED} fill={base} />
      {kind === "fence" ? (
        <rect {...BLEED} fill={`url(#${id}-corr)`} />
      ) : null}
      {kind === "stone" ? (
        <rect {...BLEED} fill={`url(#${id}-stone)`} />
      ) : null}
      {kind === "concrete" ? (
        <g>
          <path
            d={`M${BLEED.x} ${VB_H - 18}H${BLEED.x + BLEED.width}`}
            stroke={night ? "#000" : "#000"}
            strokeOpacity={0.15}
          />
          {Array.from({ length: 54 }, (_, i) => (
            <path
              key={i}
              d={`M${i * 30 - 650} ${VB_H}l12 -16h14l-12 16z`}
              fill={
                i % 2
                  ? night
                    ? "#2a2412"
                    : "#f2c230"
                  : night
                    ? "#0c0c0d"
                    : "#1b1b1e"
              }
              opacity={night ? 0.8 : 0.95}
            />
          ))}
          <rect x={BLEED.x} y={VB_H} width={BLEED.width} height={600} fill={night ? "#0c0c0d" : "#7d7a74"} />
        </g>
      ) : null}
      <rect {...BLEED} fill={`url(#${id}-wl)`} />
    </g>
  );
}

export default SignArt;
