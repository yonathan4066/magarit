import type { Arrow, DecalType, LightingMode, ProjectSpec, SignStyle } from "@/lib/agent/types";
import { FRAME_CM } from "@/lib/visualizer/decal";
import { signFromProject } from "@/lib/visualizer/scene";
import { fitText } from "@/lib/visualizer/text";
import type { SignRender } from "@/lib/visualizer/types";
import { SIGN_FONT, SignBody } from "./SignBody";

/**
 * Art-directed "product shots" of sign types — pure SVG, no hooks, Server-Component safe.
 * Original illustrations (never a photo of a real job) — see DECISIONS D-008.
 *
 * `variant` picks a silhouette (blade, pylon, canopy, rooftop, vehicle…); without it the sign
 * sits flat on a wall, exactly as before. Visual language: hairlines, brushed metal, warm
 * neutrals; LED amber appears only on parts that are actually lit (night + `lit`).
 */

export type ArtVariant =
  | "wall"
  | "blade"
  | "pylon"
  | "canopy"
  | "fascia"
  | "push-through"
  | "rooftop"
  | "slim-frame"
  | "seg"
  | "contour"
  | "menu"
  | "display-case"
  | "ceiling"
  | "plaque"
  | "door"
  | "vehicle"
  | "pole"
  | "post-panel"
  | "hoarding"
  | "flag"
  | "window"
  | "rollup"
  | "marquee"
  | "split"
  | "pictos"
  | "lockers"
  | "survey"
  | "frames"
  | "board"
  | "easel"
  | "row"
  | "retrofit"
  | "qr";

/** "garage" = concrete with hazard stripes at the floor (parking) */
export type ArtWall = "plaster" | "fence" | "concrete" | "garage" | "stone" | "brick" | "slats";

/** variant-specific options */
export type ArtMode =
  | "indoor"
  | "steel"
  | "brass"
  | "black"
  | "wire"
  | "permit"
  | "directory"
  | "hours"
  | "vacant"
  | "compliance"
  | "teardrop"
  | "mesh"
  | "facemount"
  | "planner"
  | "removal";

export interface SignArtProps {
  /** sign type; an unknown value renders a quiet typographic tile instead of an empty box */
  style: SignStyle;
  /** night "product shot": the sign is switched on (or lit by wall-wash lamps when it has no own light) */
  lit?: boolean;
  className?: string;
  /** accessible name → <title>; when absent the art is decorative (aria-hidden) */
  title?: string;
  /** text on the sign (default: a neutral word — "שם העסק") */
  text?: string;
  /** second line, where the silhouette has room for one */
  subtext?: string;
  /** silhouette / scene (default "wall") */
  variant?: ArtVariant;
  /** wall material behind the sign (default per style) */
  wall?: ArtWall;
  arrow?: Arrow;
  mode?: ArtMode;
  /** deterministic variety (e.g. a product id): door finish, plate tone, window pattern… */
  seed?: number;
  /** face colour of letters / panel (default per style) */
  face?: string;
  /** window decals: which film the shot shows (default cut vinyl) */
  decal?: DecalType;
}

const VB_W = 320;
const VB_H = 200;
/** wall bleed beyond the viewBox: fills any container aspect (meet), so the sign is never cropped */
const BLEED = { x: -640, y: -400, width: 1600, height: 1000 };
const BX1 = BLEED.x + BLEED.width;
const BY1 = BLEED.y + BLEED.height;

/** LED 3000K — only for what is lit */
const AMBER = "#ffb547";
const LED = "#fff4e2";
const INK = "#1b1b1e";
const CHALK = "#f4f2ee";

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
  wall: ArtWall;
  /** fraction of the frame width the sign occupies */
  fill: number;
}

const NEUTRAL = "שם העסק";

const SHOTS: Record<SignStyle, Shot> = {
  "channel-letters": { w: 260, h: 60, text: NEUTRAL, litMode: "front", wall: "stone", fill: 0.78 },
  "halo-letters": { w: 240, h: 56, text: NEUTRAL, litMode: "halo", wall: "stone", fill: 0.76 },
  "flat-letters": { w: 240, h: 56, text: NEUTRAL, fg: INK, litMode: "front", wall: "plaster", fill: 0.74 },
  lightbox: { w: 220, h: 70, text: NEUTRAL, litMode: "internal", wall: "stone", fill: 0.72 },
  panel: { w: 220, h: 70, text: NEUTRAL, litMode: "front", wall: "plaster", fill: 0.7 },
  banner: {
    w: 300,
    h: 100,
    text: "פתיחה חגיגית",
    subtext: "בקרוב בסניף החדש",
    litMode: "front",
    wall: "fence",
    fill: 0.8,
  },
  "glass-spacers": { w: 90, h: 50, text: NEUTRAL, litMode: "halo", wall: "plaster", fill: 0.66 },
  "neon-flex": { w: 120, h: 45, text: NEUTRAL, litMode: "internal", wall: "stone", fill: 0.72 },
  "parking-sign": { w: 100, h: 100, text: "יציאה", arrow: "left", litMode: "internal", wall: "garage", fill: 0.42 },
  "window-decal": { w: 170, h: 200, text: NEUTRAL, litMode: "none", wall: "stone", fill: 0.7 },
};

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** small deterministic PRNG (mulberry32) — used for pattern noise only */
function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────────── context & shared parts ───────────────────────────── */

interface Ctx {
  id: string;
  night: boolean;
  style: SignStyle;
  text: string;
  subtext?: string;
  arrow?: Arrow;
  wall: ArtWall;
  mode?: ArtMode;
  seed: number;
  face?: string;
  decal?: DecalType;
}

interface SignOpts {
  style?: SignStyle;
  text?: string;
  subtext?: string;
  w: number;
  h: number;
  lit?: boolean;
  arrow?: Arrow;
  fg?: string;
  bg?: string;
  accent?: string;
  lighting?: LightingMode;
}

function mkSign(c: Ctx, o: SignOpts): SignRender {
  const style = o.style ?? c.style;
  const shot = SHOTS[style];
  const lit = o.lit ?? c.night;
  return signFromProject({
    id: "art",
    createdAt: "",
    updatedAt: "",
    journey: "general",
    stage: "visualize",
    attachments: [],
    style,
    text: o.text ?? c.text,
    subtext: o.subtext,
    arrow: o.arrow,
    widthCm: o.w,
    heightCm: o.h,
    lighting: lit ? (o.lighting ?? shot.litMode) : "none",
    colorTemperatureK: style === "parking-sign" || style === "glass-spacers" ? 4000 : 3000,
    colors:
      o.fg || o.bg || shot.fg || shot.bg
        ? { foreground: o.fg ?? shot.fg ?? "#ffffff", background: o.bg ?? shot.bg ?? INK, accent: o.accent ?? shot.accent }
        : undefined,
    decal: style === "window-decal" ? { type: c.decal ?? "cut-vinyl", side: c.decal === "perforated" ? "outside" : "inside" } : undefined,
  });
}

/** a SignBody (drawn in cm, centred at 0,0) placed at (x, y) with an on-screen width */
function Place({ sign, x, y, w, night, id }: { sign: SignRender; x: number; y: number; w: number; night: boolean; id: string }) {
  const s = w / sign.widthCm;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <SignBody sign={sign} night={night} id={id} quality="thumb" />
    </g>
  );
}

/** fitted single-line text, centred on (x, cy) */
function Label({
  text,
  x,
  cy,
  w,
  h,
  fill,
  weight = 800,
  stroke,
  strokeWidth,
  opacity,
  filter,
}: {
  text: string;
  x: number;
  cy: number;
  w: number;
  h: number;
  fill?: string;
  weight?: number;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  filter?: string;
}) {
  const f = fitText(text, w, h, weight);
  return (
    <text
      x={x}
      y={cy + f.baseline}
      fontSize={f.size}
      fontFamily={SIGN_FONT}
      fontWeight={weight}
      textAnchor="middle"
      direction="rtl"
      fill={fill ?? "none"}
      stroke={stroke}
      strokeWidth={strokeWidth}
      opacity={opacity}
      filter={filter}
      letterSpacing={-f.size * 0.01}
    >
      {text}
    </text>
  );
}

/** placeholder copy lines (never real text) */
function Bars({ x, y, widths, gap = 5, h = 1.6, fill, opacity = 0.55, align = "end" }: { x: number; y: number; widths: number[]; gap?: number; h?: number; fill: string; opacity?: number; align?: "end" | "center" }) {
  return (
    <g fill={fill} opacity={opacity}>
      {widths.map((w, i) => (
        <rect key={i} x={align === "end" ? x - w : x - w / 2} y={y + i * gap} width={w} height={h} rx={h / 2} />
      ))}
    </g>
  );
}

/** dimension line — the brand's signature motif */
function DimH({ x1, x2, y, night }: { x1: number; x2: number; y: number; night: boolean }) {
  return (
    <g opacity={night ? 0.32 : 0.38} stroke={night ? "#b9bcc2" : "#3a3a40"} strokeWidth={0.6} fill="none">
      <path d={`M${x1} ${y}H${x2}M${x1} ${y - 4}v8M${x2} ${y - 4}v8M${x1 - 2} ${y + 2}l4 -4M${x2 - 2} ${y + 2}l4 -4`} />
    </g>
  );
}

function DimV({ x, y1, y2, night }: { x: number; y1: number; y2: number; night: boolean }) {
  return (
    <g opacity={night ? 0.32 : 0.38} stroke={night ? "#b9bcc2" : "#3a3a40"} strokeWidth={0.6} fill="none">
      <path d={`M${x} ${y1}V${y2}M${x - 4} ${y1}h8M${x - 4} ${y2}h8M${x - 2} ${y1 + 2}l4 -4M${x - 2} ${y2 + 2}l4 -4`} />
    </g>
  );
}

function Defs({ id, night }: { id: string; night: boolean }) {
  return (
    <defs>
      <filter id={`${id}-g1`} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation={2.4} />
      </filter>
      <filter id={`${id}-g2`} x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation={9} />
      </filter>
      <filter id={`${id}-sh`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation={1.8} />
      </filter>
      <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={night ? "#050506" : "#e6e3dd"} />
        <stop offset="1" stopColor={night ? "#17171a" : "#f3f1ec"} />
      </linearGradient>
      <linearGradient id={`${id}-brush`} x1="0" y1="0" x2="0" y2="1">
        {(night
          ? ["#4a4b50", "#2a2a2f", "#3a3b40", "#232327", "#34353a"]
          : ["#eceef0", "#b9bcc2", "#d9dbde", "#9a9da4", "#cfd1d5"]
        ).map((c, i) => (
          <stop key={i} offset={i / 4} stopColor={c} />
        ))}
      </linearGradient>
      <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="0" y2="1">
        {(night
          ? ["#5b4a2c", "#3b2f1b", "#4d3e24", "#2e2415"]
          : ["#e6d3a3", "#b8955a", "#dcc38c", "#9c7a43"]
        ).map((c, i) => (
          <stop key={i} offset={i / 3} stopColor={c} />
        ))}
      </linearGradient>
      <linearGradient id={`${id}-chr`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={night ? "#6b6e75" : "#f2f3f5"} />
        <stop offset="0.5" stopColor={night ? "#2a2a2f" : "#9a9da4"} />
        <stop offset="1" stopColor={night ? "#4a4b50" : "#dfe1e4"} />
      </linearGradient>
      <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stopColor={night ? "#141518" : "#cfd0cc"} />
        <stop offset="1" stopColor={night ? "#0d0e10" : "#b3b5b1"} />
      </linearGradient>
      <linearGradient id={`${id}-streak`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity={0} />
        <stop offset="0.5" stopColor="#fff" stopOpacity={night ? 0.06 : 0.42} />
        <stop offset="1" stopColor="#fff" stopOpacity={0} />
      </linearGradient>
      <radialGradient id={`${id}-pool`}>
        <stop offset="0" stopColor={AMBER} stopOpacity={0.42} />
        <stop offset="0.5" stopColor={AMBER} stopOpacity={0.12} />
        <stop offset="1" stopColor={AMBER} stopOpacity={0} />
      </radialGradient>
      <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={AMBER} stopOpacity={0.5} />
        <stop offset="1" stopColor={AMBER} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

/* ───────────────────────────── backgrounds ───────────────────────────── */

const WALL_TONE: Record<ArtWall, [day: string, night: string]> = {
  plaster: ["#ece8e1", "#18181b"],
  fence: ["#dcdad5", "#17181a"],
  concrete: ["#d3d0ca", "#1a1a1c"],
  garage: ["#d3d0ca", "#1a1a1c"],
  stone: ["#e4e0d8", "#151517"],
  brick: ["#e6e0d7", "#171618"],
  slats: ["#cfc0a7", "#17140f"],
};

function Wall({ kind, night, id }: { kind: ArtWall; night: boolean; id: string }) {
  const base = WALL_TONE[kind][night ? 1 : 0];
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-wl`} gradientUnits="userSpaceOnUse" cx={112} cy={-20} r={360}>
          <stop offset="0" stopColor="#ffffff" stopOpacity={night ? 0.05 : 0.5} />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity={0} />
          <stop offset="1" stopColor="#000000" stopOpacity={night ? 0.5 : 0.12} />
        </radialGradient>
        {kind === "fence" ? (
          <pattern id={`${id}-corr`} width={9} height={10} patternUnits="userSpaceOnUse">
            <rect width={4.5} height={10} fill="#fff" opacity={night ? 0.02 : 0.28} />
            <rect x={4.5} width={4.5} height={10} fill="#000" opacity={night ? 0.15 : 0.07} />
          </pattern>
        ) : null}
        {kind === "stone" ? (
          <pattern id={`${id}-stone`} width={80} height={26} patternUnits="userSpaceOnUse">
            <path d="M0 25.5H80M40 0V13M0 13H80M10 13V26" stroke="#000" strokeOpacity={night ? 0.35 : 0.06} strokeWidth={0.6} fill="none" />
          </pattern>
        ) : null}
        {kind === "brick" ? (
          <pattern id={`${id}-brick`} width={28} height={16} patternUnits="userSpaceOnUse">
            <path d="M0 7.75H28M0 15.75H28M14 0V8M0 8V16M28 8V16" stroke="#000" strokeOpacity={night ? 0.4 : 0.09} strokeWidth={0.5} fill="none" />
            <rect x={1} y={1} width={11} height={5.5} fill="#fff" opacity={night ? 0.01 : 0.12} />
          </pattern>
        ) : null}
        {kind === "slats" ? (
          <pattern id={`${id}-slats`} width={7} height={20} patternUnits="userSpaceOnUse">
            <rect width={5.6} height={20} fill="#fff" opacity={night ? 0.015 : 0.1} />
            <rect x={5.6} width={1.4} height={20} fill="#000" opacity={night ? 0.5 : 0.16} />
          </pattern>
        ) : null}
      </defs>
      <rect {...BLEED} fill={base} />
      {kind === "fence" || kind === "stone" || kind === "brick" || kind === "slats" ? (
        <rect {...BLEED} fill={`url(#${id}-${kind === "fence" ? "corr" : kind})`} />
      ) : null}
      {kind === "garage" ? (
        <g>
          <path d={`M${BLEED.x} ${VB_H - 18}H${BX1}`} stroke="#000" strokeOpacity={0.15} />
          {Array.from({ length: 54 }, (_, i) => (
            <path
              key={i}
              d={`M${i * 30 - 650} ${VB_H}l12 -16h14l-12 16z`}
              fill={i % 2 ? (night ? "#2a2412" : "#f2c230") : night ? "#0c0c0d" : INK}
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

/** street: sky + pavement from groundY */
function Outdoor({ c, gy = 178, bays = false }: { c: Ctx; gy?: number; bays?: boolean }) {
  const n = c.night;
  return (
    <g>
      <rect {...BLEED} fill={`url(#${c.id}-sky)`} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0b0b0c" : "#d6d2cb"} />
      <path d={`M${BLEED.x} ${gy}H${BX1}`} stroke={n ? "#2a2a2f" : "#aeaaa3"} strokeWidth={0.8} />
      <path d={`M${BLEED.x} ${gy + 7}H${BX1}`} stroke={n ? "#1b1b1e" : "#c4c0b9"} strokeWidth={0.5} />
      {bays
        ? Array.from({ length: 30 }, (_, i) => (
            <path key={i} d={`M${i * 46 - 380} ${gy + 9}l-16 40`} stroke={n ? "#3a3a40" : CHALK} strokeWidth={1.4} />
          ))
        : null}
    </g>
  );
}

/** interior: wall + floor */
function Room({ c, fy = 184, wall }: { c: Ctx; fy?: number; wall?: ArtWall }) {
  const n = c.night;
  return (
    <g>
      <Wall kind={wall ?? (c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall)} night={n} id={c.id} />
      <rect x={BLEED.x} y={fy} width={BLEED.width} height={BY1 - fy} fill={n ? "#0e0e10" : "#d9d4cc"} />
      <path d={`M${BLEED.x} ${fy}H${BX1}`} stroke={n ? "#2a2a2f" : "#b5b0a8"} strokeWidth={0.8} />
      <path d={`M${BLEED.x} ${fy - 3}H${BX1}`} stroke={n ? "#1b1b1e" : "#cfc9c0"} strokeWidth={1.2} />
    </g>
  );
}

/** shopfront glazing with mullions, a door and soft reflections */
function Glazing({ c, x, y, w, h, panes = 4, door = true }: { c: Ctx; x: number; y: number; w: number; h: number; panes?: number; door?: boolean }) {
  const n = c.night;
  const frame = n ? "#2e2e33" : "#7d8087";
  const xs = Array.from({ length: panes - 1 }, (_, i) => x + (w * (i + 1)) / panes);
  const pw = w / panes;
  const dx = x + pw * Math.floor(panes / 2);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${c.id}-glass)`} />
      {/* interior hint: shelves */}
      <g stroke={n ? "#26241f" : "#9fa19d"} strokeWidth={0.8} opacity={n ? 0.9 : 0.5}>
        <path d={`M${x} ${y + h * 0.42}H${x + w}M${x} ${y + h * 0.7}H${x + w}`} />
      </g>
      <defs>
        <clipPath id={`${c.id}-gz${Math.round(x)}-${Math.round(y)}`}>
          <rect x={x} y={y} width={w} height={h} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${c.id}-gz${Math.round(x)}-${Math.round(y)})`}>
        {[0.12, 0.58].map((t) => (
          <path key={t} d={`M${x + w * t} ${y}h${w * 0.07}l${-h * 0.4} ${h}h${-w * 0.07}z`} fill={`url(#${c.id}-streak)`} />
        ))}
      </g>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={frame} strokeWidth={1.8} />
      <path d={xs.map((m) => `M${m} ${y}V${y + h}`).join("")} stroke={frame} strokeWidth={1.4} />
      {door ? (
        <g>
          <rect x={dx + pw * 0.5 - 1.6} y={y + h * 0.42} width={1.4} height={h * 0.22} rx={0.7} fill={n ? "#4a4b50" : "#c9ccd1"} />
          <rect x={dx + pw * 0.5 + 0.2} y={y + h * 0.42} width={1.4} height={h * 0.22} rx={0.7} fill={n ? "#4a4b50" : "#c9ccd1"} />
          <path d={`M${dx + pw * 0.5} ${y}V${y + h}`} stroke={frame} strokeWidth={0.8} />
        </g>
      ) : null}
      <rect x={x} y={y + h - 5} width={w} height={5} fill={frame} opacity={0.7} />
    </g>
  );
}

/* ───────────────────────────── variants ───────────────────────────── */

/** a display-window pane in its frame, over a stall riser — the film the card is about on the glass */
function DecalShot(c: Ctx) {
  const shot = SHOTS["window-decal"];
  const sign = mkSign(c, { w: shot.w, h: shot.h, fg: c.face });
  const n = c.night;
  const gy = VB_H - 12;
  const s = (VB_H * 0.8) / (sign.heightCm + FRAME_CM * 2);
  const cy = 12 + ((sign.heightCm + FRAME_CM * 2) * s) / 2;
  const fb = cy + ((sign.heightCm + FRAME_CM * 2) * s) / 2;
  const half = ((sign.widthCm + FRAME_CM * 2) * s) / 2;
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      <rect x={VB_W / 2 - half - 8} y={4} width={half * 2 + 16} height={5} fill={n ? "#18171a" : "#cfc8bb"} />
      <rect x={VB_W / 2 - half - 3} y={fb} width={half * 2 + 6} height={gy - fb} fill={n ? "#121113" : "#8f897f"} />
      <rect x={VB_W / 2 - half - 5} y={fb - 1} width={half * 2 + 10} height={2.2} fill={n ? "#1d1c1f" : "#d8d2c7"} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0f0f11" : "#cfcac1"} />
      <g transform={`translate(${VB_W / 2} ${cy}) scale(${s})`}>
        <SignBody sign={sign} night={n} id={c.id} quality="thumb" />
      </g>
    </>
  );
}

function WallShot(c: Ctx) {
  if (c.style === "window-decal") return DecalShot(c);
  const shot = SHOTS[c.style];
  const sign = mkSign(c, { w: shot.w, h: shot.h, subtext: c.subtext ?? (c.text === shot.text ? shot.subtext : undefined), arrow: c.arrow ?? shot.arrow, fg: c.face });
  const s = Math.min((VB_W * shot.fill) / sign.widthCm, (VB_H * 0.58) / sign.heightCm);
  const cy = c.style === "parking-sign" ? VB_H * 0.46 : VB_H * 0.5;
  const half = (sign.widthCm * s) / 2;
  const y = Math.min(VB_H - 14, cy + (sign.heightCm * s) / 2 + 16);
  return (
    <>
      <Wall kind={c.wall} night={c.night} id={c.id} />
      <g transform={`translate(${VB_W / 2} ${cy}) scale(${s})`}>
        <SignBody sign={sign} night={c.night} id={c.id} quality="thumb" />
      </g>
      <DimH x1={VB_W / 2 - half} x2={VB_W / 2 + half} y={y} night={c.night} />
    </>
  );
}

function Blade(c: Ctx) {
  const n = c.night;
  const wx = 248;
  const ay = 44;
  const box = c.style === "lightbox" || c.style === "panel" ? c.style : "lightbox";
  const sign = mkSign(c, { style: box, w: 100, h: 72, lit: box === "lightbox" ? n : false, fg: box === "panel" ? CHALK : undefined, bg: box === "panel" ? INK : undefined });
  const sw = 104;
  const sx = 168;
  const sy = ay + 22 + (sw * 0.72) / 2;
  const wallC = WALL_TONE[c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "stone" : c.wall][n ? 1 : 0];
  const metal = n ? "#3a3b40" : "#2a2a2f";
  return (
    <>
      <Outdoor c={c} gy={182} />
      {/* facade, seen along the street */}
      <rect x={wx} y={BLEED.y} width={BX1 - wx} height={182 - BLEED.y} fill={wallC} />
      <g stroke="#000" strokeOpacity={n ? 0.35 : 0.07} strokeWidth={0.6}>
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M${wx} ${i * 14}H${BX1}`} />
        ))}
      </g>
      <rect x={wx} y={BLEED.y} width={4} height={182 - BLEED.y} fill="#000" opacity={n ? 0.4 : 0.1} />
      <Glazing c={c} x={wx + 16} y={112} w={70} h={70} panes={2} door={false} />
      {/* bracket */}
      {n && box === "lightbox" ? <ellipse cx={sx} cy={sy} rx={90} ry={70} fill={`url(#${c.id}-pool)`} /> : null}
      <rect x={wx - 4} y={ay - 12} width={4} height={34} fill={metal} />
      <rect x={sx - sw / 2 - 8} y={ay - 1.6} width={wx - 4 - (sx - sw / 2 - 8)} height={3.2} fill={metal} />
      <path d={`M${wx - 4} ${ay + 18}L${wx - 44} ${ay + 1.6}`} stroke={metal} strokeWidth={1.6} />
      <circle cx={sx - sw / 2 - 8} cy={ay} r={2.4} fill={metal} />
      <path d={`M${sx - sw * 0.34} ${ay + 1.6}V${sy - (sw * 0.72) / 2}M${sx + sw * 0.34} ${ay + 1.6}V${sy - (sw * 0.72) / 2}`} stroke={metal} strokeWidth={1.2} />
      <Place sign={sign} x={sx} y={sy} w={sw} night={n} id={`${c.id}a`} />
      <DimH x1={sx - sw / 2} x2={wx} y={sy + (sw * 0.72) / 2 + 18} night={n} />
    </>
  );
}

function Pylon(c: Ctx) {
  const n = c.night;
  const indoor = c.mode === "indoor";
  const gy = indoor ? 184 : 178;
  const x0 = indoor ? 134 : 122;
  const x1 = indoor ? 186 : 198;
  const top = indoor ? 34 : 22;
  const w = x1 - x0;
  const body = n ? "#141416" : "#2a2a2f";
  const side = n ? "#0c0c0e" : "#1b1b1e";
  const hdrY = top + 6;
  const hdrH = indoor ? 30 : 38;
  const faceDay = CHALK;
  const lit = n;
  const rows = indoor ? 4 : 3;
  return (
    <>
      {indoor ? <Room c={c} fy={gy} /> : <Outdoor c={c} gy={gy} />}
      {lit ? <ellipse cx={(x0 + x1) / 2} cy={hdrY + 30} rx={110} ry={90} fill={`url(#${c.id}-pool)`} /> : null}
      {/* day shadow on the ground */}
      {!n ? <ellipse cx={(x0 + x1) / 2 + 12} cy={gy + 2} rx={w * 0.8} ry={3} fill="#000" opacity={0.18} filter={`url(#${c.id}-sh)`} /> : null}
      {/* side return */}
      <path d={`M${x1} ${top}L${x1 + 7} ${top - 4}V${gy - 4}L${x1} ${gy}Z`} fill={side} />
      <rect x={x0} y={top} width={w} height={gy - top} fill={body} />
      <path d={`M${x0} ${top}H${x1}`} stroke={n ? "#4a4b50" : "#8b8e95"} strokeWidth={0.8} />
      {/* header */}
      {lit ? <rect x={x0 + 4} y={hdrY} width={w - 8} height={hdrH} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.55} /> : null}
      <rect x={x0 + 4} y={hdrY} width={w - 8} height={hdrH} fill={lit ? LED : faceDay} />
      <Label text={c.text} x={(x0 + x1) / 2} cy={hdrY + hdrH / 2} w={w - 16} h={hdrH * 0.5} fill={INK} />
      {/* tenant / directory panels (no invented names: bars only) */}
      {Array.from({ length: rows }, (_, i) => {
        const y = hdrY + hdrH + 6 + i * (indoor ? 17 : 20);
        const ph = indoor ? 13 : 15;
        return (
          <g key={i}>
            <rect x={x0 + 4} y={y} width={w - 8} height={ph} fill={lit ? "#efe6d6" : n ? "#2a2a2f" : "#d9dbde"} opacity={lit ? 0.85 : 1} />
            {indoor ? (
              <path
                d={`M${x0 + 10} ${y + ph / 2}h6m-2.5 -2.5l2.5 2.5l-2.5 2.5`}
                stroke={INK}
                strokeWidth={1}
                fill="none"
                transform={i % 2 ? `rotate(180 ${x0 + 13} ${y + ph / 2})` : undefined}
              />
            ) : null}
            <rect x={x1 - 8 - (w - 26) * (0.55 + ((i * 37) % 30) / 100)} y={y + ph / 2 - 1} width={(w - 26) * (0.55 + ((i * 37) % 30) / 100)} height={2} rx={1} fill={INK} opacity={0.55} />
          </g>
        );
      })}
      {/* plinth */}
      <rect x={x0 - 6} y={gy - 9} width={w + 12} height={9} fill={n ? "#202024" : "#bdb8b0"} />
      <path d={`M${x0 - 6} ${gy - 9}H${x1 + 6}`} stroke={n ? "#3a3a40" : "#e9e5de"} strokeWidth={0.6} />
      <DimV x={x0 - 18} y1={top} y2={gy} night={n} />
    </>
  );
}

function Canopy(c: Ctx) {
  const n = c.night;
  const gy = 182;
  const sign = mkSign(c, { style: "channel-letters", w: 160, h: 40, lit: n, fg: n ? undefined : c.face });
  const cx0 = 92;
  const cx1 = 228;
  const fy = 82;
  return (
    <>
      <Wall kind={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "stone" : c.wall} night={n} id={c.id} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0b0b0c" : "#d6d2cb"} />
      <path d={`M${BLEED.x} ${gy}H${BX1}`} stroke={n ? "#2a2a2f" : "#aeaaa3"} strokeWidth={0.8} />
      <Glazing c={c} x={30} y={108} w={58} h={gy - 108} panes={2} door={false} />
      <Glazing c={c} x={232} y={108} w={58} h={gy - 108} panes={2} door={false} />
      <Glazing c={c} x={124} y={106} w={72} h={gy - 106} panes={2} door />
      {/* downlights */}
      {n
        ? [130, 160, 190].map((x) => (
            <path key={x} d={`M${x - 3} ${fy + 22}L${x - 22} ${gy}H${x + 22}L${x + 3} ${fy + 22}Z`} fill={`url(#${c.id}-cone)`} opacity={0.5} />
          ))
        : null}
      {/* tie rods */}
      <path d={`M${cx0 + 3} ${fy + 2}L${cx0 + 14} ${fy - 50}M${cx1 - 3} ${fy + 2}L${cx1 - 14} ${fy - 50}`} stroke={n ? "#4a4b50" : "#5f6269"} strokeWidth={1} />
      <rect x={cx0 + 11} y={fy - 53} width={6} height={4} fill={n ? "#4a4b50" : "#5f6269"} />
      <rect x={cx1 - 17} y={fy - 53} width={6} height={4} fill={n ? "#4a4b50" : "#5f6269"} />
      {/* canopy slab: underside + fascia */}
      <path d={`M${cx0} ${fy + 14}H${cx1}L${cx1 - 10} ${fy + 21}H${cx0 + 10}Z`} fill={n ? "#0c0c0e" : "#8b8e95"} />
      <rect x={cx0} y={fy} width={cx1 - cx0} height={14} fill={`url(#${c.id}-brush)`} />
      <path d={`M${cx0} ${fy}H${cx1}`} stroke={n ? "#5b5e65" : "#f4f5f6"} strokeWidth={0.6} />
      {n ? [130, 160, 190].map((x) => <ellipse key={x} cx={x} cy={fy + 18} rx={3} ry={1} fill={LED} />) : null}
      <Place sign={sign} x={160} y={fy - 1 - (120 * 40) / 160 / 2} w={120} night={n} id={`${c.id}a`} />
    </>
  );
}

function Fascia(c: Ctx) {
  const n = c.night;
  const gy = 182;
  const box = c.style === "lightbox" || c.style === "panel" ? c.style : "lightbox";
  const sign = mkSign(c, { style: box, w: 560, h: 70, lit: box === "lightbox" ? n : false });
  const w = 264;
  return (
    <>
      <Wall kind={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} night={n} id={c.id} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0b0b0c" : "#d6d2cb"} />
      <path d={`M${BLEED.x} ${gy}H${BX1}`} stroke={n ? "#2a2a2f" : "#aeaaa3"} strokeWidth={0.8} />
      {n ? <ellipse cx={160} cy={74} rx={190} ry={60} fill={`url(#${c.id}-pool)`} /> : null}
      <Place sign={sign} x={160} y={74} w={w} night={n} id={`${c.id}a`} />
      <Glazing c={c} x={28} y={100} w={w} h={gy - 100} panes={4} door />
      <DimH x1={160 - w / 2} x2={160 + w / 2} y={44} night={n} />
    </>
  );
}

/** routed aluminium face, only the letters glow (push-through acrylic) */
function PushThrough(c: Ctx) {
  const n = c.night;
  const x = 52;
  const y = 62;
  const w = 216;
  const h = 76;
  const d = 6;
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      {n ? <ellipse cx={160} cy={y + h / 2} rx={150} ry={70} fill={`url(#${c.id}-pool)`} /> : null}
      {!n ? <rect x={x + 4} y={y + 6} width={w} height={h} fill="#000" opacity={0.28} filter={`url(#${c.id}-sh)`} /> : null}
      <path d={`M${x + w} ${y}l${d * 0.6} ${d}V${y + h + d}l${-d * 0.6} ${-d}Z`} fill={n ? "#050506" : "#111113"} />
      <path d={`M${x} ${y + h}H${x + w}l${d * 0.6} ${d}H${x + d * 0.6}Z`} fill={n ? "#08080a" : "#1b1b1e"} />
      <rect x={x} y={y} width={w} height={h} fill={n ? "#18181b" : `url(#${c.id}-brush)`} />
      <rect x={x} y={y} width={w} height={h} fill={INK} opacity={n ? 0.4 : 0.78} />
      <path d={`M${x} ${y + 0.5}H${x + w}`} stroke="#fff" strokeOpacity={n ? 0.08 : 0.25} strokeWidth={0.6} />
      {n ? <Label text={c.text} x={160} cy={y + h / 2} w={w - 56} h={h - 34} fill={AMBER} filter={`url(#${c.id}-g1)`} /> : null}
      {!n ? (
        <g transform="translate(1.2 1.6)">
          <Label text={c.text} x={160} cy={y + h / 2} w={w - 56} h={h - 34} fill="#000" opacity={0.45} />
        </g>
      ) : null}
      <Label text={c.text} x={160} cy={y + h / 2} w={w - 56} h={h - 34} fill={n ? LED : "#f4f2ee"} />
      <DimH x1={x} x2={x + w} y={y + h + d + 16} night={n} />
    </>
  );
}

function Rooftop(c: Ctx) {
  const n = c.night;
  const letters = c.style !== "lightbox";
  const sign = letters
    ? mkSign(c, { style: "channel-letters", w: 600, h: 120, lit: n, fg: n ? undefined : (c.face ?? INK) })
    : mkSign(c, { style: "lightbox", w: 600, h: 150, lit: n });
  const sw = 196;
  const sh = (sw * sign.heightCm) / sign.widthCm;
  const roof = 104;
  const trussTop = roof - 24;
  const r = rng(c.seed + 7);
  return (
    <>
      <rect {...BLEED} fill={`url(#${c.id}-sky)`} />
      {n ? <ellipse cx={160} cy={trussTop - sh / 2} rx={170} ry={80} fill={`url(#${c.id}-pool)`} /> : null}
      {/* building */}
      <rect x={34} y={roof} width={252} height={BY1 - roof} fill={n ? "#111113" : "#d9d5ce"} />
      <rect x={30} y={roof - 4} width={260} height={6} fill={n ? "#1b1b1e" : "#bfbab2"} />
      {Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 9 }, (_, col) => {
          const on = n && r() > 0.72;
          return <rect key={`${row}-${col}`} x={46 + col * 26.5} y={roof + 12 + row * 24} width={18} height={13} fill={on ? "#38332b" : n ? "#0a0a0b" : "#b9bbb7"} />;
        }),
      )}
      {/* steel frame */}
      <g stroke={n ? "#3a3b40" : "#5f6269"} strokeWidth={0.9} fill="none">
        <path d={`M70 ${trussTop}H250M70 ${roof - 4}H250`} />
        <path d={Array.from({ length: 15 }, (_, i) => `M${70 + i * 12} ${roof - 4}L${76 + i * 12} ${trussTop}L${82 + i * 12} ${roof - 4}`).join("")} />
      </g>
      <Place sign={sign} x={160} y={trussTop - sh / 2 - 1} w={sw} night={n} id={`${c.id}a`} />
      <DimH x1={160 - sw / 2} x2={160 + sw / 2} y={trussTop - sh - 14} night={n} />
    </>
  );
}

function SlimFrame(c: Ctx) {
  const n = c.night;
  const x = 116;
  const y = 24;
  const w = 88;
  const h = 144;
  const p = 3.2;
  const face = n ? LED : "#f7f4ef";
  return (
    <>
      <Room c={c} fy={190} />
      {n ? <rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.5} /> : null}
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.22} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} fill={`url(#${c.id}-brush)`} />
      <rect x={x + p} y={y + p} width={w - 2 * p} height={h - 2 * p} fill={face} />
      {/* poster graphic */}
      <circle cx={160} cy={y + 50} r={24} fill={INK} />
      <circle cx={170} cy={y + 42} r={9} fill={n ? "#efe3cc" : "#d9d7d2"} />
      <Label text={c.text} x={160} cy={y + 96} w={w - 20} h={16} fill={INK} />
      <Bars x={160} y={y + 112} widths={[52, 38]} fill={INK} align="center" />
      {/* mitred corners */}
      <path d={`M${x} ${y}l${p} ${p}M${x + w} ${y}l${-p} ${p}M${x} ${y + h}l${p} ${-p}M${x + w} ${y + h}l${-p} ${-p}`} stroke="#000" strokeOpacity={0.35} strokeWidth={0.4} />
      <DimV x={x + w + 16} y1={y} y2={y + h} night={n} />
    </>
  );
}

function Seg(c: Ctx) {
  const n = c.night;
  const x = 44;
  const y = 28;
  const w = 232;
  const h = 132;
  const lift = n ? 0.12 : 0;
  return (
    <>
      <Room c={c} fy={186} wall={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "slats" : c.wall} />
      <defs>
        <linearGradient id={`${c.id}-dune`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={n ? "#fff3df" : "#ece2d3"} />
          <stop offset="1" stopColor={n ? "#f4cf98" : "#cdb293"} />
        </linearGradient>
        <clipPath id={`${c.id}-segc`}>
          <rect x={x} y={y} width={w} height={h} />
        </clipPath>
      </defs>
      {n ? <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.45} /> : null}
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.2} filter={`url(#${c.id}-sh)`} /> : null}
      <g clipPath={`url(#${c.id}-segc)`}>
        <rect x={x} y={y} width={w} height={h} fill={`url(#${c.id}-dune)`} />
        <circle cx={x + 58} cy={y + 40} r={16} fill={n ? "#ffffff" : "#f6efe4"} />
        <path d={`M${x} ${y + 92}Q${x + 70} ${y + 66} ${x + 140} ${y + 86}T${x + w} ${y + 78}V${y + h}H${x}Z`} fill={n ? "#e2a868" : "#ad8a66"} opacity={0.9 + lift} />
        <path d={`M${x} ${y + 112}Q${x + 90} ${y + 92} ${x + 170} ${y + 108}T${x + w} ${y + 104}V${y + h}H${x}Z`} fill={n ? "#b9783f" : "#7d5f44"} />
        <Label text={c.text} x={x + w - 64} cy={y + 34} w={100} h={22} fill={INK} />
        <Bars x={x + w - 14} y={y + 52} widths={[70, 50]} fill={INK} />
      </g>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={n ? "#5b4a33" : "#2a2a2f"} strokeWidth={0.7} />
      <DimH x1={x} x2={x + w} y={y + h + 14} night={n} />
    </>
  );
}

function Contour(c: Ctx) {
  const n = c.night;
  const cx = 160;
  const cy = 94;
  const r = 58;
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      {n ? <circle cx={cx} cy={cy} r={r + 6} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.6} /> : null}
      {!n ? <circle cx={cx + 6} cy={cy + 8} r={r} fill="#000" opacity={0.26} filter={`url(#${c.id}-sh)`} /> : null}
      <circle cx={cx + 4} cy={cy + 6} r={r} fill={n ? "#0c0c0e" : "#141416"} />
      <circle cx={cx} cy={cy} r={r} fill={n ? "#2a2a2f" : "#26262a"} />
      <circle cx={cx} cy={cy} r={r - 5} fill={n ? LED : CHALK} />
      <circle cx={cx} cy={cy} r={r - 11} fill="none" stroke={INK} strokeWidth={1.2} opacity={0.8} />
      <Label text={c.text} x={cx} cy={cy - 3} w={74} h={28} fill={INK} />
      <Bars x={cx} y={cy + 20} widths={[36]} fill={INK} align="center" />
      <DimH x1={cx - r} x2={cx + r} y={cy + r + 16} night={n} />
    </>
  );
}

function Menu(c: Ctx) {
  const n = c.night;
  const lightbox = c.style === "lightbox";
  const lit = n && lightbox;
  const x = 52;
  const y = 32;
  const w = 216;
  const h = 128;
  const face = lit ? LED : n ? "#202024" : CHALK;
  const ink = n && !lit ? "#d9d7d2" : INK;
  const mode = c.mode;
  const cols = [x + w - 40, x + w / 2, x + 40];
  return (
    <>
      {mode === "hours" || mode === "directory" ? <Room c={c} fy={192} /> : <Wall kind={c.wall} night={n} id={c.id} />}
      {lit ? <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.5} /> : null}
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.24} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} fill={mode ? `url(#${c.id}-brush)` : "#26262a"} />
      <rect x={x + 4} y={y + 4} width={w - 8} height={h - 8} fill={face} />
      <Label text={c.text} x={160} cy={y + 18} w={120} h={14} fill={ink} />
      <path d={`M${x + 16} ${y + 30}H${x + w - 16}`} stroke={ink} strokeWidth={0.6} opacity={0.6} />
      {mode === "directory" || mode === "hours"
        ? Array.from({ length: 6 }, (_, i) => {
            const ry = y + 42 + i * 13;
            return (
              <g key={i}>
                <rect x={x + w - 26} y={ry - 3} width={6} height={6} fill={ink} opacity={mode === "hours" ? 0 : 0.85} />
                <rect x={x + w - (mode === "hours" ? 20 : 34) - (40 + ((i * 23) % 30))} y={ry - 1} width={40 + ((i * 23) % 30)} height={2} rx={1} fill={ink} opacity={0.6} />
                <rect x={x + 20} y={ry - 1} width={mode === "hours" ? 34 : 14} height={2} rx={1} fill={ink} opacity={0.6} />
              </g>
            );
          })
        : cols.map((cx, k) => (
            <g key={k}>
              <rect x={cx - 26} y={y + 38} width={52} height={28} fill={INK} />
              <ellipse cx={cx} cy={y + 52} rx={12} ry={9} fill={CHALK} />
              <ellipse cx={cx + 1} cy={y + 52} rx={6.5} ry={4.6} fill={k === 1 ? "#a8744a" : k === 2 ? "#6f7a4c" : "#c49a62"} />
              {Array.from({ length: 4 }, (_, i) => (
                <g key={i} fill={ink} opacity={0.62}>
                  <rect x={cx + 26 - (22 + ((i * 7 + k * 5) % 12))} y={y + 76 + i * 10} width={22 + ((i * 7 + k * 5) % 12)} height={2} rx={1} />
                  <rect x={cx - 26} y={y + 76 + i * 10} width={7} height={2} rx={1} />
                </g>
              ))}
            </g>
          ))}
      <DimH x1={x} x2={x + w} y={y + h + 14} night={n} />
    </>
  );
}

function DisplayCase(c: Ctx) {
  const n = c.night;
  const lit = n;
  const x = 94;
  const y = 30;
  const w = 132;
  const h = 138;
  const back = lit ? "#efe6d6" : "#cfc7bb";
  const sheets = [
    [112, 62, -2.5],
    [150, 60, 1.8],
    [188, 64, -1],
    [118, 112, 1.5],
    [160, 110, -2],
  ] as const;
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      {lit ? <rect x={x} y={y} width={w} height={h} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.35} /> : null}
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.24} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} fill={`url(#${c.id}-brush)`} />
      <rect x={x + 5} y={y + 5} width={w - 10} height={16} fill={INK} />
      <Label text={c.text} x={160} cy={y + 13} w={90} h={8} fill={lit ? LED : CHALK} />
      <rect x={x + 5} y={y + 23} width={w - 10} height={h - 28} fill={back} />
      {sheets.map(([sx, sy, rot], i) => (
        <g key={i} transform={`rotate(${rot} ${sx + 14} ${sy + 18})`}>
          <rect x={sx} y={sy} width={30} height={40} fill={lit ? "#ffffff" : "#fbfaf8"} />
          <Bars x={sx + 26} y={sy + 7} widths={[20, 22, 16, 22, 12]} gap={5} h={1.3} fill={INK} opacity={0.45} />
          <circle cx={sx + 15} cy={sy + 2.5} r={1.4} fill={INK} opacity={0.7} />
        </g>
      ))}
      {/* glass */}
      <path d={`M${x + 30} ${y + 23}h18l-40 ${h - 28}h-18z`} fill={`url(#${c.id}-streak)`} opacity={0.9} transform={`translate(${x / 4} 0)`} />
      <rect x={x + 5} y={y + 23} width={w - 10} height={h - 28} fill="#fff" opacity={n ? 0.03 : 0.08} />
      {/* lock + hinges */}
      <rect x={x + 1} y={y + h / 2 - 5} width={3} height={10} rx={1} fill={n ? "#6b6e75" : "#3a3a40"} />
      <rect x={x + w - 4} y={y + 34} width={3} height={8} fill={n ? "#6b6e75" : "#5f6269"} />
      <rect x={x + w - 4} y={y + h - 30} width={3} height={8} fill={n ? "#6b6e75" : "#5f6269"} />
    </>
  );
}

function Ceiling(c: Ctx) {
  const n = c.night;
  const style = c.style === "lightbox" || c.style === "panel" || c.style === "banner" ? c.style : "panel";
  const isBanner = style === "banner";
  const sign = mkSign(c, {
    style,
    w: isBanner ? 200 : 180,
    h: isBanner ? 90 : 50,
    lit: style === "lightbox" ? n : false,
    fg: style === "panel" ? CHALK : undefined,
    bg: style === "panel" ? INK : undefined,
  });
  const sw = isBanner ? 150 : 172;
  const sh = (sw * sign.heightCm) / sign.widthCm;
  const cy = isBanner ? 96 : 90;
  const ceil = 18;
  return (
    <>
      <Room c={c} fy={188} />
      <rect x={BLEED.x} y={BLEED.y} width={BLEED.width} height={ceil - BLEED.y} fill={n ? "#0b0b0d" : "#dfdad2"} />
      <path d={`M${BLEED.x} ${ceil}H${BX1}`} stroke={n ? "#2a2a2f" : "#b5b0a8"} strokeWidth={0.8} />
      <g stroke={n ? "#1b1b1e" : "#cbc5bc"} strokeWidth={0.6}>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={`M${i * 40 - 60} ${ceil - 26}V${ceil}`} />
        ))}
      </g>
      {n && style === "lightbox" ? <ellipse cx={160} cy={cy} rx={130} ry={70} fill={`url(#${c.id}-pool)`} /> : null}
      <path d={`M${160 - sw * 0.36} ${ceil}V${cy - sh / 2}M${160 + sw * 0.36} ${ceil}V${cy - sh / 2}`} stroke={n ? "#6b6e75" : "#5f6269"} strokeWidth={0.7} />
      {isBanner ? <rect x={160 - sw / 2 - 3} y={cy - sh / 2 - 2} width={sw + 6} height={3} fill={n ? "#3a3b40" : "#5f6269"} /> : null}
      <Place sign={sign} x={160} y={cy} w={sw} night={n} id={`${c.id}a`} />
      <DimV x={160 + sw / 2 + 16} y1={ceil} y2={cy - sh / 2} night={n} />
    </>
  );
}

function Plaque(c: Ctx) {
  const n = c.night;
  const finish = c.mode === "brass" || c.mode === "black" || c.mode === "steel" ? c.mode : (["steel", "brass", "black"] as const)[c.seed % 3];
  const x = 92;
  const y = 58;
  const w = 136;
  const h = 76;
  const fill = finish === "brass" ? `url(#${c.id}-brass)` : finish === "black" ? (n ? "#111113" : "#1f1f22") : `url(#${c.id}-brush)`;
  const ink = finish === "black" ? "#d9d7d2" : n ? "#0a0a0b" : "#26262a";
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      <defs>
        <pattern id={`${c.id}-hair`} width={40} height={1.6} patternUnits="userSpaceOnUse">
          <path d="M0 0.4H40" stroke="#fff" strokeOpacity={finish === "black" ? 0.04 : 0.22} strokeWidth={0.4} />
          <path d="M0 1.2H40" stroke="#000" strokeOpacity={0.05} strokeWidth={0.4} />
        </pattern>
      </defs>
      {n ? <rect x={x} y={y} width={w} height={h} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.35} /> : null}
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.25} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} rx={2} fill={fill} />
      <rect x={x} y={y} width={w} height={h} rx={2} fill={`url(#${c.id}-hair)`} />
      <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={1.6} fill="none" stroke="#fff" strokeOpacity={finish === "black" ? 0.12 : 0.6} strokeWidth={0.6} />
      {/* engraved text: dark fill + light lower lip */}
      <g transform="translate(0.6 0.7)">
        <Label text={c.text} x={160} cy={y + 32} w={w - 36} h={24} fill="#fff" opacity={finish === "black" ? 0.08 : 0.55} />
      </g>
      <Label text={c.text} x={160} cy={y + 32} w={w - 36} h={24} fill={ink} />
      {c.subtext ? (
        <Label text={c.subtext} x={160} cy={y + 56} w={w - 50} h={7} fill={ink} weight={500} opacity={0.85} />
      ) : (
        <Bars x={160} y={y + 52} widths={[64, 44]} gap={6} fill={ink} align="center" opacity={0.5} />
      )}
      {[
        [x + 8, y + 8],
        [x + w - 8, y + 8],
        [x + 8, y + h - 8],
        [x + w - 8, y + h - 8],
      ].map(([sx, sy]) => (
        <g key={`${sx}${sy}`}>
          <circle cx={sx} cy={sy} r={3} fill={`url(#${c.id}-chr)`} stroke={n ? "#000" : "#6b6e75"} strokeWidth={0.4} />
          <path d={`M${sx - 1.6} ${sy + 1.2}l3.2 -2.4`} stroke="#3a3a40" strokeWidth={0.5} />
        </g>
      ))}
      <DimH x1={x} x2={x + w} y={y + h + 16} night={n} />
    </>
  );
}

function Door(c: Ctx) {
  const n = c.night;
  const fy = 190;
  const leaf = c.seed % 2 ? (n ? "#2b2620" : "#c3a987") : n ? "#1b1b1e" : "#3a3a40";
  const px = 64;
  const py = 86;
  const pw = 96;
  const ph = 34;
  const vacant = c.mode === "vacant";
  return (
    <>
      <Room c={c} fy={fy} wall={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" || c.wall === "brick" ? "plaster" : c.wall} />
      {/* door + casing */}
      <rect x={172} y={26} width={76} height={fy - 26} fill={n ? "#26262a" : "#d9d4cc"} />
      <rect x={177} y={31} width={66} height={fy - 31} fill={leaf} />
      <path d={`M177 31h66`} stroke="#000" strokeOpacity={0.25} strokeWidth={0.6} />
      <rect x={182} y={112} width={14} height={2.6} rx={1.3} fill={`url(#${c.id}-chr)`} />
      <circle cx={194} cy={113.3} r={2.4} fill={`url(#${c.id}-chr)`} />
      {/* door sign */}
      {!n ? <rect x={px + 2} y={py + 3} width={pw} height={ph} fill="#000" opacity={0.2} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={px} y={py} width={pw} height={ph} rx={1} fill={`url(#${c.id}-brush)`} />
      <rect x={px + 3} y={py + 4} width={pw - 6} height={ph - 8} fill={n ? "#d9d7d2" : "#fbfaf8"} />
      <Label text={c.text} x={px + pw / 2} cy={py + ph / 2} w={pw - 16} h={13} fill={INK} />
      {vacant ? (
        <g>
          <rect x={px + pw / 2 - 24} y={py + ph + 5} width={48} height={14} rx={1} fill={`url(#${c.id}-brush)`} />
          <rect x={px + pw / 2 - 1} y={py + ph + 7} width={23} height={10} fill={n ? "#d9d7d2" : "#fbfaf8"} />
          <Label text="פנוי" x={px + pw / 2 + 10.5} cy={py + ph + 12} w={17} h={5.5} fill={INK} weight={700} />
          <circle cx={px + pw / 2 - 12} cy={py + ph + 12} r={2.6} fill="#1f7a4d" />
        </g>
      ) : null}
      <DimV x={px - 14} y1={py + ph / 2} y2={fy} night={n} />
    </>
  );
}

function Vehicle(c: Ctx) {
  const n = c.night;
  const gy = 172;
  const body = n ? "#1c1c1f" : "#f7f6f3";
  const line = n ? "#5b5e65" : "#3a3a40";
  const wrap = n ? "#2e2e33" : INK;
  const van = "M278 60H112Q100 60 96 70L84 108Q60 112 46 118Q36 122 36 132V152Q36 158 42 158H278Q284 158 284 152V66Q284 60 278 60Z";
  return (
    <>
      <Wall kind={c.wall === "concrete" || c.wall === "fence" ? c.wall : "plaster"} night={n} id={c.id} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0b0b0c" : "#cfcbc4"} />
      <path d={`M${BLEED.x} ${gy}H${BX1}`} stroke={n ? "#2a2a2f" : "#aeaaa3"} strokeWidth={0.8} />
      <ellipse cx={160} cy={gy + 2} rx={130} ry={5} fill="#000" opacity={n ? 0.6 : 0.2} filter={`url(#${c.id}-sh)`} />
      <defs>
        <clipPath id={`${c.id}-van`}>
          <path d={van} />
        </clipPath>
      </defs>
      <path d={van} fill={body} />
      <g clipPath={`url(#${c.id}-van)`}>
        <path d="M120 158C170 132 220 140 290 104V170H110Z" fill={wrap} />
        <path d="M150 158C190 140 230 142 290 120" stroke={n ? "#4a4b50" : "#8b8e95"} strokeWidth={2} fill="none" />
      </g>
      <path d={van} fill="none" stroke={line} strokeWidth={0.9} />
      {/* windows, doors */}
      <path d="M90 104L100 72Q102 68 108 68H128V104Z" fill={`url(#${c.id}-glass)`} stroke={line} strokeWidth={0.6} />
      <path d="M132 64V156M206 64V156" stroke={line} strokeWidth={0.6} opacity={0.6} />
      <rect x={136} y={128} width={8} height={2} rx={1} fill={line} />
      <rect x={38} y={124} width={8} height={5} rx={1} fill={n ? LED : "#d9d7d2"} />
      <path d="M92 98h-7v6h5" fill={body} stroke={line} strokeWidth={0.6} />
      <Label text={c.text} x={216} cy={92} w={116} h={30} fill={n ? "#e9e7e3" : INK} />
      <Bars x={274} y={112} widths={[64, 44]} gap={5} fill={n ? "#e9e7e3" : INK} opacity={0.5} />
      {/* wheels */}
      {[78, 238].map((x) => (
        <g key={x}>
          <circle cx={x} cy={158} r={16} fill={n ? "#050506" : "#1b1b1e"} />
          <circle cx={x} cy={158} r={7.5} fill={`url(#${c.id}-chr)`} />
          <circle cx={x} cy={158} r={2} fill={n ? "#111113" : "#3a3a40"} />
        </g>
      ))}
    </>
  );
}

function Pole(c: Ctx) {
  const n = c.night;
  const gy = 178;
  const parking = c.style === "parking-sign";
  const portrait = parking && !c.subtext;
  const sign = parking
    ? mkSign(c, { style: "parking-sign", w: 100, h: portrait ? 100 : 70, lit: false, arrow: c.arrow ?? (portrait ? "left" : undefined), subtext: c.subtext })
    : mkSign(c, { style: "panel", w: 100, h: 60, lit: false, fg: CHALK, bg: INK, arrow: c.arrow });
  const sw = portrait ? 96 : 132;
  const sh = (sw * sign.heightCm) / sign.widthCm;
  const cy = 18 + sh / 2;
  return (
    <>
      {parking ? <Outdoor c={c} gy={gy} bays /> : <Room c={c} fy={gy} />}
      {!n ? <ellipse cx={170} cy={gy + 2} rx={22} ry={2.5} fill="#000" opacity={0.18} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={157} y={cy} width={6} height={gy - cy} fill={`url(#${c.id}-chr)`} />
      <rect x={152} y={gy - 2} width={16} height={3} rx={1} fill={n ? "#3a3b40" : "#8b8e95"} />
      <Place sign={sign} x={160} y={cy} w={sw} night={n} id={`${c.id}a`} />
      <DimV x={160 - sw / 2 - 18} y1={cy + sh / 2} y2={gy} night={n} />
    </>
  );
}

function PostPanel(c: Ctx) {
  const n = c.night;
  const gy = 178;
  const wire = c.mode === "wire";
  const permit = c.mode === "permit";
  const post = n ? "#3a3b40" : "#5f6269";
  if (wire) {
    const sign = mkSign(c, { style: "panel", w: 60, h: 40, lit: false, fg: INK, bg: "#fbfaf8" });
    const sw = 104;
    const sh = (sw * 40) / 60;
    const cy = 118;
    return (
      <>
        <Outdoor c={c} gy={gy} />
        <path d={`M${160 - sw * 0.3} ${cy}V${gy + 6}M${160 + sw * 0.3} ${cy}V${gy + 6}`} stroke={post} strokeWidth={1.1} />
        <Place sign={sign} x={160} y={cy} w={sw} night={n} id={`${c.id}a`} />
        <DimV x={160 - sw / 2 - 16} y1={cy - sh / 2} y2={gy} night={n} />
      </>
    );
  }
  const style = c.style === "banner" ? "banner" : "panel";
  const sign = mkSign(c, {
    style,
    w: style === "banner" ? 200 : 180,
    h: style === "banner" ? 100 : 80,
    lit: false,
    subtext: c.subtext,
    fg: style === "panel" ? (c.seed % 2 ? CHALK : INK) : undefined,
    bg: style === "panel" ? (c.seed % 2 ? "#26262a" : "#e9e7e3") : undefined,
  });
  const sw = 158;
  const sh = (sw * sign.heightCm) / sign.widthCm;
  const cy = permit ? 84 : 80;
  const px = [160 - sw / 2 + 10, 160 + sw / 2 - 10];
  return (
    <>
      <Outdoor c={c} gy={gy} />
      {!n ? <ellipse cx={172} cy={gy + 2} rx={sw * 0.6} ry={3} fill="#000" opacity={0.16} filter={`url(#${c.id}-sh)`} /> : null}
      {px.map((x) => (
        <g key={x}>
          <rect x={x - 2.6} y={cy - sh / 2 - 6} width={5.2} height={gy - cy + sh / 2 + 6} fill={post} />
          <rect x={x - 3.4} y={cy - sh / 2 - 8} width={6.8} height={2.4} fill={post} />
        </g>
      ))}
      {permit ? (
        <g>
          {!n ? <rect x={160 - sw / 2 + 2} y={cy - sh / 2 + 3} width={sw} height={sh} fill="#000" opacity={0.2} filter={`url(#${c.id}-sh)`} /> : null}
          <rect x={160 - sw / 2} y={cy - sh / 2} width={sw} height={sh} fill={n ? "#1c1c1f" : "#fbfaf8"} stroke={n ? "#3a3a40" : "#8b8e95"} strokeWidth={0.6} />
          <rect x={160 - sw / 2} y={cy - sh / 2} width={sw} height={20} fill={INK} />
          <Label text={c.text} x={160} cy={cy - sh / 2 + 10} w={sw - 30} h={10} fill={CHALK} />
          {Array.from({ length: 5 }, (_, i) => (
            <g key={i}>
              <Bars x={160 + sw / 2 - 10} y={cy - sh / 2 + 30 + i * 9} widths={[30]} fill={n ? "#d9d7d2" : INK} opacity={0.75} />
              <Bars x={160 + sw / 2 - 48} y={cy - sh / 2 + 30 + i * 9} widths={[50 + ((i * 17) % 30)]} fill={n ? "#d9d7d2" : INK} opacity={0.4} />
            </g>
          ))}
        </g>
      ) : (
        <Place sign={sign} x={160} y={cy} w={sw} night={n} id={`${c.id}a`} />
      )}
      <DimH x1={160 - sw / 2} x2={160 + sw / 2} y={cy - sh / 2 - 18} night={n} />
    </>
  );
}

function Hoarding(c: Ctx) {
  const n = c.night;
  const gy = 182;
  const top = 70;
  const mesh = c.mode === "mesh";
  const print = n ? "#1c1c1f" : "#f6f4ef";
  const ink = n ? "#d9d7d2" : INK;
  const line = n ? "#5b5e65" : "#3a3a40";
  if (mesh) {
    // perforated mesh banner over a scaffolded façade
    const bx = 52;
    const bw = 216;
    const by = 26;
    const bh = 120;
    return (
      <>
        <Outdoor c={c} gy={gy} />
        <defs>
          <pattern id={`${c.id}-mesh`} width={3} height={3} patternUnits="userSpaceOnUse">
            <circle cx={1.5} cy={1.5} r={0.6} fill="#000" opacity={0.3} />
          </pattern>
        </defs>
        <rect x={30} y={8} width={260} height={gy - 8} fill={n ? "#141416" : "#d9d5ce"} />
        {Array.from({ length: 6 }, (_, r) =>
          Array.from({ length: 8 }, (_, k) => <rect key={`${r}-${k}`} x={40 + k * 31} y={14 + r * 28} width={18} height={14} fill={n ? "#0a0a0b" : "#b9bbb7"} />),
        )}
        <g stroke={line} strokeWidth={0.8} opacity={0.7}>
          <path d={`M36 8V${gy}M284 8V${gy}${Array.from({ length: 6 }, (_, i) => `M36 ${20 + i * 28}H284`).join("")}`} />
          <path d={Array.from({ length: 8 }, (_, i) => `M${36 + i * 31} ${gy}L${67 + i * 31} ${gy - 28}`).join("")} opacity={0.6} />
        </g>
        {!n ? <rect x={bx + 2} y={by + 3} width={bw} height={bh} fill="#000" opacity={0.18} filter={`url(#${c.id}-sh)`} /> : null}
        <rect x={bx} y={by} width={bw} height={bh} fill={print} />
        <Label text={c.text} x={160} cy={by + 44} w={160} h={38} fill={ink} />
        <Bars x={160} y={by + 74} widths={[120, 84]} gap={8} fill={ink} align="center" />
        <rect x={bx} y={by + bh - 22} width={bw} height={22} fill={INK} opacity={n ? 0.8 : 0.92} />
        <rect x={bx} y={by} width={bw} height={bh} fill={`url(#${c.id}-mesh)`} />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}>
            <circle cx={bx + 4 + (i * (bw - 8)) / 8} cy={by + 4} r={1.4} fill={`url(#${c.id}-chr)`} />
            <circle cx={bx + 4 + (i * (bw - 8)) / 8} cy={by + bh - 4} r={1.4} fill={`url(#${c.id}-chr)`} />
          </g>
        ))}
        <DimH x1={bx} x2={bx + bw} y={by + bh + 16} night={n} />
      </>
    );
  }
  return (
    <>
      <Outdoor c={c} gy={gy} />
      {/* crane — hairline */}
      <g stroke={line} strokeWidth={0.7} fill="none" opacity={0.55}>
        <path d="M74 70V16M80 70V16M74 16H80" />
        <path d={Array.from({ length: 9 }, (_, i) => `M74 ${70 - i * 6}L80 ${64 - i * 6}`).join("")} />
        <path d="M30 16H170M30 20H170M60 16L77 6L170 16M150 20V44" />
        <rect x={146} y={44} width={8} height={5} />
      </g>
      <rect x={BLEED.x} y={top} width={BLEED.width} height={gy - top} fill={print} />
      <g stroke="#000" strokeOpacity={n ? 0.5 : 0.12} strokeWidth={0.6}>
        {Array.from({ length: 30 }, (_, i) => (
          <path key={i} d={`M${i * 64 - 640} ${top}V${gy}`} />
        ))}
      </g>
      <rect x={BLEED.x} y={top - 3} width={BLEED.width} height={3} fill={n ? "#3a3b40" : "#8b8e95"} />
      {/* hairline building drawing, printed on the hoarding */}
      <g stroke={ink} strokeWidth={0.7} fill="none" opacity={0.7}>
        <path d="M36 172V104H70V172M70 172V86H104V172M104 172V122H128V172" />
        <path d={Array.from({ length: 5 }, (_, i) => `M40 ${112 + i * 12}h26M74 ${94 + i * 14}h26`).join("")} />
      </g>
      <Label text={c.text} x={216} cy={112} w={140} h={34} fill={ink} />
      <rect x={146} y={136} width={140} height={1} fill={ink} opacity={0.5} />
      <Bars x={286} y={144} widths={[96, 70]} gap={7} fill={ink} />
      <rect x={BLEED.x} y={164} width={BLEED.width} height={18} fill={INK} opacity={n ? 0.8 : 0.92} />
      <Bars x={300} y={172} widths={[60]} fill={CHALK} opacity={0.7} />
    </>
  );
}

function Flag(c: Ctx) {
  const n = c.night;
  const gy = 180;
  const tear = c.mode === "teardrop";
  const pole = n ? "#5b5e65" : "#5f6269";
  const main = tear
    ? "M168 40C130 30 104 64 110 112C114 140 140 156 168 152Z"
    : "M168 28Q168 18 158 18C134 18 120 30 118 50L114 160Q142 156 168 158Z";
  const small = "M246 74C220 66 202 90 206 124C209 144 226 156 246 152Z";
  return (
    <>
      <Outdoor c={c} gy={gy} />
      <defs>
        <clipPath id={`${c.id}-flag`}>
          <path d={main} />
        </clipPath>
      </defs>
      {!n ? <ellipse cx={176} cy={gy + 1} rx={26} ry={2.6} fill="#000" opacity={0.18} filter={`url(#${c.id}-sh)`} /> : null}
      {/* second flag, behind */}
      <path d="M246 70V180" stroke={pole} strokeWidth={1.4} />
      <path d={small} fill={n ? "#2a2a2f" : "#d9d7d2"} />
      <path d={`M168 ${tear ? 36 : 22}V180`} stroke={pole} strokeWidth={2} />
      <path d={main} fill={n ? "#1c1c1f" : INK} />
      <g clipPath={`url(#${c.id}-flag)`}>
        <path d="M100 150L180 118V170H100Z" fill={n ? "#3a3a40" : "#d9d7d2"} />
      </g>
      <g transform={`rotate(-90 ${tear ? 138 : 142} ${tear ? 92 : 88})`}>
        <Label text={c.text} x={tear ? 138 : 142} cy={tear ? 92 : 88} w={tear ? 82 : 104} h={tear ? 30 : 30} fill={CHALK} />
      </g>
      <path d={`M156 ${gy}L168 ${gy - 8}L180 ${gy}`} stroke={pole} strokeWidth={1.4} fill="none" />
      <path d={`M236 ${gy}L246 ${gy - 6}L256 ${gy}`} stroke={pole} strokeWidth={1.1} fill="none" />
    </>
  );
}

function Window(c: Ctx) {
  const n = c.night;
  const gy = 184;
  const x = 26;
  const y = 34;
  const w = 268;
  const h = gy - y;
  const vinyl = n ? "#efe9df" : INK;
  return (
    <>
      <Wall kind={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} night={n} id={c.id} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0b0b0c" : "#d6d2cb"} />
      <Glazing c={c} x={x} y={y} w={w} h={h} panes={2} door={false} />
      {n ? <rect x={x} y={y} width={w} height={h} fill="#2a251d" opacity={0.35} /> : null}
      {/* cut vinyl */}
      <rect x={x + 12} y={y + 12} width={w - 24} height={h - 24} fill="none" stroke={vinyl} strokeWidth={0.7} opacity={0.7} />
      <Label text={c.text} x={160} cy={y + 48} w={196} h={42} fill={vinyl} />
      <Bars x={160} y={y + 80} widths={[110, 76]} gap={7} fill={vinyl} align="center" opacity={0.75} />
      {/* frosted privacy band */}
      <rect x={x + 2} y={y + 104} width={w - 4} height={18} fill="#fff" opacity={n ? 0.07 : 0.45} />
      <path d={`M${x + 2} ${y + 104}H${x + w - 2}M${x + 2} ${y + 122}H${x + w - 2}`} stroke="#fff" strokeOpacity={n ? 0.1 : 0.7} strokeWidth={0.5} />
    </>
  );
}

function Rollup(c: Ctx) {
  const n = c.night;
  const fy = 184;
  const panel = (x: number, y: number, w: number, dark: boolean, text: string | null, k: string) => {
    const h = fy - 8 - y;
    const bg = dark ? INK : "#fbfaf8";
    const fg = dark ? CHALK : INK;
    return (
      <g key={k}>
        <ellipse cx={x + w / 2 + 6} cy={fy - 1} rx={w * 0.6} ry={2.2} fill="#000" opacity={n ? 0.5 : 0.18} filter={`url(#${c.id}-sh)`} />
        <defs>
          <clipPath id={`${c.id}-r${k}`}>
            <rect x={x} y={y} width={w} height={h} />
          </clipPath>
        </defs>
        <rect x={x} y={y} width={w} height={h} fill={bg} />
        <g clipPath={`url(#${c.id}-r${k})`}>
          <circle cx={x + w * 0.25} cy={y + h * 0.82} r={w * 0.78} fill={dark ? "#3a3a40" : INK} />
          {text ? <Label text={text} x={x + w / 2} cy={y + 22} w={w - 14} h={16} fill={fg} /> : <rect x={x + 8} y={y + 14} width={w - 16} height={6} fill={fg} opacity={0.8} />}
          <Bars x={x + w - 8} y={y + 40} widths={[w * 0.6, w * 0.45]} gap={6} fill={fg} />
          <Bars x={x + w - 8} y={y + h - 26} widths={[w * 0.5, w * 0.3]} gap={6} fill={CHALK} opacity={0.75} />
        </g>
        <rect x={x - 5} y={fy - 9} width={w + 10} height={7} rx={2} fill={`url(#${c.id}-brush)`} />
        <path d={`M${x - 3} ${fy - 2}h4M${x + w - 1} ${fy - 2}h4`} stroke={n ? "#5b5e65" : "#3a3a40"} strokeWidth={1.2} />
      </g>
    );
  };
  return (
    <>
      <Room c={c} fy={fy} />
      {panel(52, 44, 52, true, null, "b")}
      {panel(122, 18, 76, false, c.text, "a")}
      <DimV x={214} y1={18} y2={fy - 2} night={n} />
    </>
  );
}

function Marquee(c: Ctx) {
  const n = c.night;
  const x = 54;
  const y = 50;
  const w = 212;
  const h = 96;
  const inset = 9;
  const bulbs: [number, number][] = [];
  const nx = 17;
  const ny = 7;
  for (let i = 0; i < nx; i++) {
    const bx = x + inset + ((w - 2 * inset) * i) / (nx - 1);
    bulbs.push([bx, y + inset], [bx, y + h - inset]);
  }
  for (let j = 1; j < ny - 1; j++) {
    const by = y + inset + ((h - 2 * inset) * j) / (ny - 1);
    bulbs.push([x + inset, by], [x + w - inset, by]);
  }
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.26} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} fill={n ? "#141416" : "#1b1b1e"} />
      <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} fill="none" stroke={n ? "#3a3a40" : "#5f6269"} strokeWidth={0.6} />
      {n ? (
        <g filter={`url(#${c.id}-g1)`}>
          {bulbs.map(([bx, by]) => (
            <circle key={`${bx}-${by}`} cx={bx} cy={by} r={4.4} fill={AMBER} />
          ))}
        </g>
      ) : null}
      {bulbs.map(([bx, by]) => (
        <circle key={`${bx}:${by}`} cx={bx} cy={by} r={2.6} fill={n ? LED : "#e8e4dc"} stroke={n ? "none" : "#8b8e95"} strokeWidth={0.4} />
      ))}
      {n ? <Label text={c.text} x={160} cy={y + h / 2} w={w - 56} h={h - 46} fill={AMBER} filter={`url(#${c.id}-g1)`} /> : null}
      <Label text={c.text} x={160} cy={y + h / 2} w={w - 56} h={h - 46} fill={n ? LED : "#efe9df"} />
      <DimH x1={x} x2={x + w} y={y + h + 16} night={n} />
    </>
  );
}

function Split(c: Ctx) {
  const shot = SHOTS["channel-letters"];
  const s = Math.min((VB_W * shot.fill) / shot.w, (VB_H * 0.58) / shot.h);
  const day = mkSign({ ...c, night: false }, { style: "channel-letters", w: shot.w, h: shot.h, lit: false, fg: INK });
  const night = mkSign({ ...c, night: true }, { style: "channel-letters", w: shot.w, h: shot.h, lit: true, fg: "#ffffff" });
  const half = (shot.w * s) / 2;
  return (
    <>
      <defs>
        <clipPath id={`${c.id}-left`}>
          <rect x={BLEED.x} y={BLEED.y} width={160 - BLEED.x} height={BLEED.height} />
        </clipPath>
      </defs>
      <Wall kind={c.wall} night={false} id={`${c.id}d`} />
      <g transform={`translate(160 100) scale(${s})`}>
        <SignBody sign={day} night={false} id={`${c.id}d`} quality="thumb" />
      </g>
      <g clipPath={`url(#${c.id}-left)`}>
        <Wall kind={c.wall} night id={`${c.id}n`} />
        <g transform={`translate(160 100) scale(${s})`}>
          <SignBody sign={night} night id={`${c.id}n`} quality="thumb" />
        </g>
      </g>
      <path d={`M160 ${BLEED.y}V${BY1}`} stroke={CHALK} strokeOpacity={0.7} strokeWidth={0.8} />
      <text x={240} y={24} fontSize={11} fontFamily={SIGN_FONT} fontWeight={600} textAnchor="middle" direction="rtl" fill={INK} opacity={0.7}>
        יום
      </text>
      <text x={80} y={24} fontSize={11} fontFamily={SIGN_FONT} fontWeight={600} textAnchor="middle" direction="rtl" fill="#d9d7d2" opacity={0.8}>
        לילה
      </text>
      <DimH x1={160 - half} x2={160 + half} y={150} night={false} />
    </>
  );
}

function Pictos(c: Ctx) {
  const n = c.night;
  const dark = c.seed % 2 === 1;
  const plate = dark ? (n ? "#111113" : "#26262a") : `url(#${c.id}-brush)`;
  const ink = dark ? "#e9e7e3" : INK;
  const compliance = c.mode === "compliance";
  const icons = compliance
    ? [
        // wheelchair
        "M2 -11a2.6 2.6 0 1 1 0.01 0M1 -7v8h7l3 7M1 -2h6M-2 -3a8 8 0 1 0 9 10",
        // no smoking
        "M-11 0a11 11 0 1 0 22 0a11 11 0 1 0 -22 0M-7.8 -7.8l15.6 15.6M-7 1h11v3h-11zM6 1v3",
        // extinguisher
        "M-4 -6h8v17a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2zM-2 -6v-3h4v3M2 -9h5l2 3M-4 0h8",
      ]
    : [
        // two figures
        "M-6 -12a2.4 2.4 0 1 1 0.01 0M6 -12a2.4 2.4 0 1 1 0.01 0M-9 -6h6v8h-1v8h-4v-8h-1zM3 -6h6l3 10h-4v6h-4v-6h-4z",
        // cup + steam
        "M-9 -2h15v5a7 7 0 0 1 -7 7h-1a7 7 0 0 1 -7 -7zM6 0h2a3 3 0 0 1 0 6h-2M-5 -10q2 2 0 4M0 -11q2 2 0 4M-10 13h18",
        // wifi
        "M-11 -3a16 16 0 0 1 22 0M-7.5 1a11 11 0 0 1 15 0M-4 5a6 6 0 0 1 8 0M0 10a0.5 0.5 0 1 1 0.01 0",
      ];
  return (
    <>
      <Room c={c} fy={190} wall={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} />
      {[78, 160, 242].map((x, i) => (
        <g key={x}>
          {!n ? <rect x={x - 34 + 2} y={60 + 3} width={68} height={68} fill="#000" opacity={0.22} filter={`url(#${c.id}-sh)`} /> : null}
          <rect x={x - 34} y={60} width={68} height={68} rx={3} fill={plate} />
          <g transform={`translate(${x} 94) scale(1.45)`}>
            <path d={icons[i]} fill="none" stroke={ink} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      ))}
      <DimH x1={44} x2={276} y={146} night={n} />
    </>
  );
}

function Lockers(c: Ctx) {
  const n = c.night;
  const gy = 180;
  const x = 58;
  const w = 204;
  const top = 30;
  const cols = 6;
  const rows = 4;
  const cw = w / cols;
  const gridTop = top + 26;
  const rh = (gy - 6 - gridTop) / rows;
  const door = n ? "#202024" : "#e9e7e3";
  return (
    <>
      <Outdoor c={c} gy={gy} />
      {n ? <rect x={x} y={top} width={w} height={24} fill={AMBER} filter={`url(#${c.id}-g2)`} opacity={0.45} /> : null}
      {!n ? <ellipse cx={160 + 10} cy={gy + 2} rx={120} ry={3} fill="#000" opacity={0.16} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x - 3} y={top} width={w + 6} height={gy - top} fill={n ? "#0f0f11" : "#5f6269"} />
      <rect x={x} y={top + 3} width={w} height={20} fill={n ? LED : INK} />
      <Label text={c.text} x={160} cy={top + 13} w={w - 60} h={10} fill={n ? INK : CHALK} />
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, k) => {
          const dx = x + k * cw + 1;
          const dy = gridTop + r * rh + 1;
          if (k === 2 && (r === 1 || r === 2)) {
            return r === 1 ? (
              <g key={`${r}${k}`}>
                <rect x={dx} y={dy} width={cw - 2} height={rh * 2 - 2} fill={n ? "#26262a" : "#d9dbde"} />
                <rect x={dx + 5} y={dy + 6} width={cw - 12} height={rh - 4} fill={n ? "#3a3a40" : INK} />
                <rect x={dx + 10} y={dy + rh + 8} width={cw - 22} height={3} rx={1.5} fill={n ? "#5b5e65" : "#8b8e95"} />
              </g>
            ) : null;
          }
          return (
            <g key={`${r}${k}`}>
              <rect x={dx} y={dy} width={cw - 2} height={rh - 2} fill={door} />
              <rect x={dx + 3} y={dy + rh / 2 - 3} width={1.6} height={5} rx={0.8} fill={n ? "#5b5e65" : "#8b8e95"} />
            </g>
          );
        }),
      )}
    </>
  );
}

function Survey(c: Ctx) {
  const n = c.night;
  const gy = 182;
  const removal = c.mode === "removal";
  const fx = 56;
  const fw = 208;
  const fyy = 54;
  const fh = 42;
  const ink = n ? "#d9d7d2" : INK;
  return (
    <>
      <Wall kind={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} night={n} id={c.id} />
      <rect x={BLEED.x} y={gy} width={BLEED.width} height={BY1 - gy} fill={n ? "#0b0b0c" : "#d6d2cb"} />
      <Glazing c={c} x={36} y={112} w={248} h={gy - 112} panes={4} door />
      {removal ? <rect x={fx} y={fyy} width={fw} height={fh} fill="#fff" opacity={n ? 0.03 : 0.35} /> : null}
      <rect x={fx} y={fyy} width={fw} height={fh} fill="none" stroke={ink} strokeWidth={0.9} strokeDasharray="4 3" opacity={0.85} />
      {removal ? (
        [fx + 8, fx + fw / 2, fx + fw - 8].flatMap((x) => [fyy + 7, fyy + fh - 7].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r={1.3} fill={ink} opacity={0.7} />))
      ) : (
        <Label text={c.text} x={160} cy={fyy + fh / 2} w={fw - 50} h={fh - 18} stroke={ink} strokeWidth={0.6} />
      )}
      <DimH x1={fx} x2={fx + fw} y={fyy - 14} night={n} />
      <DimV x={fx + fw + 14} y1={fyy} y2={fyy + fh} night={n} />
      {/* viewfinder */}
      <path
        d="M14 22V12H24M296 12H306V22M306 178V188H296M24 188H14V178M156 100h8M160 96v8"
        stroke={ink}
        strokeWidth={0.9}
        fill="none"
        opacity={0.6}
      />
    </>
  );
}

function Frames(c: Ctx) {
  const n = c.night;
  const facemount = c.mode === "facemount";
  const frame = n ? "#0a0a0b" : INK;
  const mat = n ? "#2a2a2f" : "#fbfaf8";
  const art = (x: number, y: number, w: number, h: number, k: number) => (
    <g key={k}>
      {!n ? <rect x={x + 2} y={y + 3} width={w} height={h} fill="#000" opacity={0.22} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} fill={frame} />
      <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} fill={mat} />
      <rect x={x + 8} y={y + 8} width={w - 16} height={h - 16} fill={k === 1 ? "#d9d7d2" : k === 2 ? "#c9b49a" : "#e9e5de"} />
      {k === 0 ? <circle cx={x + w / 2} cy={y + h * 0.42} r={w * 0.22} fill={INK} /> : null}
      {k === 1 ? <path d={`M${x + 8} ${y + h - 8}L${x + w / 2} ${y + h * 0.35}L${x + w - 8} ${y + h - 8}Z`} fill="#8b8e95" /> : null}
      {k === 2 ? <rect x={x + 8} y={y + h * 0.55} width={w - 16} height={h * 0.45 - 8} fill="#7d5f44" /> : null}
    </g>
  );
  return (
    <>
      <Room c={c} fy={190} wall={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} />
      {facemount ? (
        <g>
          <defs>
            <linearGradient id={`${c.id}-fm`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e9e1d4" />
              <stop offset="1" stopColor="#b89a78" />
            </linearGradient>
            <clipPath id={`${c.id}-fmc`}>
              <rect x={66} y={36} width={188} height={118} />
            </clipPath>
          </defs>
          {!n ? <rect x={71} y={42} width={188} height={118} fill="#000" opacity={0.26} filter={`url(#${c.id}-sh)`} /> : null}
          <g clipPath={`url(#${c.id}-fmc)`} opacity={n ? 0.55 : 1}>
            <rect x={66} y={36} width={188} height={118} fill={`url(#${c.id}-fm)`} />
            <circle cx={204} cy={70} r={14} fill="#f7f1e7" />
            <path d="M66 118Q120 92 170 110T254 100V154H66Z" fill="#8f6e4f" />
            <path d="M66 136Q140 118 200 132T254 128V154H66Z" fill="#5f4836" />
            <path d="M100 36h30l-60 118h-30z" fill="#fff" opacity={0.28} />
          </g>
          <rect x={66} y={36} width={188} height={118} fill="none" stroke="#fff" strokeOpacity={n ? 0.1 : 0.7} strokeWidth={0.6} />
          <DimH x1={66} x2={254} y={170} night={n} />
        </g>
      ) : (
        <g>
          {art(122, 34, 76, 98, 0)}
          {art(56, 58, 52, 64, 1)}
          {art(212, 52, 52, 72, 2)}
          <DimH x1={56} x2={264} y={152} night={n} />
        </g>
      )}
    </>
  );
}

function Board(c: Ctx) {
  const n = c.night;
  const planner = c.mode === "planner";
  const x = 50;
  const y = 34;
  const w = 220;
  const h = 124;
  const ink = INK;
  return (
    <>
      <Room c={c} fy={190} wall={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} />
      {!n ? <rect x={x + 3} y={y + 4} width={w} height={h} fill="#000" opacity={0.2} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill={n ? "#d9d7d2" : "#fbfaf8"} stroke={planner ? "#8b8e95" : "#e3e0da"} strokeWidth={planner ? 2 : 0.8} />
      {planner ? (
        <g>
          <rect x={x + 1} y={y + 1} width={w - 2} height={16} fill={ink} />
          <Label text={c.text} x={160} cy={y + 9} w={100} h={8} fill={CHALK} />
          <g stroke={ink} strokeWidth={0.5} opacity={0.5}>
            {Array.from({ length: 4 }, (_, i) => (
              <path key={`v${i}`} d={`M${x + ((i + 1) * w) / 5} ${y + 17}V${y + h}`} />
            ))}
            {Array.from({ length: 4 }, (_, i) => (
              <path key={`h${i}`} d={`M${x} ${y + 17 + ((i + 1) * (h - 17)) / 5}H${x + w}`} />
            ))}
          </g>
          {[
            [1, 0],
            [3, 1],
            [0, 2],
            [2, 3],
            [4, 1],
            [1, 4],
            [3, 3],
          ].map(([cx, cy], i) => (
            <rect key={i} x={x + cx * (w / 5) + 9} y={y + 21 + cy * ((h - 17) / 5)} width={w / 5 - 18} height={11} rx={1.5} fill={i % 3 === 0 ? "#8a4b00" : i % 3 === 1 ? INK : "#8b8e95"} opacity={0.85} />
          ))}
        </g>
      ) : (
        <g>
          <Label text={c.text} x={x + w - 34} cy={y + 14} w={48} h={9} fill={ink} />
          <g stroke={ink} strokeWidth={1.1} fill="none" strokeLinecap="round" opacity={0.8}>
            <rect x={x + 120} y={y + 42} width={60} height={30} rx={2} />
            <rect x={x + 30} y={y + 42} width={60} height={30} rx={2} />
            <path d={`M${x + 118} ${y + 57}H${x + 94}m4 -4l-4 4l4 4`} />
            <path d={`M${x + 30} ${y + 92}q20 -8 40 0t40 0t40 0`} />
            <path d={`M${x + 30} ${y + 104}q16 -6 32 0t32 0`} />
          </g>
          {[
            [x + 6, y + 6],
            [x + w - 6, y + 6],
            [x + 6, y + h - 6],
            [x + w - 6, y + h - 6],
          ].map(([sx, sy]) => (
            <circle key={`${sx}${sy}`} cx={sx} cy={sy} r={2.4} fill={`url(#${c.id}-chr)`} />
          ))}
          <path d={`M${x + 40} ${y}h22l-40 ${h}h-22z`} fill="#fff" opacity={0.35} />
        </g>
      )}
      <DimH x1={x} x2={x + w} y={y + h + 16} night={n} />
    </>
  );
}

function Easel(c: Ctx) {
  const n = c.night;
  const fy = 186;
  const wood = n ? "#3b2f22" : "#9c7650";
  const words = c.text.split(" ");
  const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [c.text];
  return (
    <>
      <Room c={c} fy={fy} />
      <path d={`M160 28L122 ${fy}M160 28L198 ${fy}M160 40L168 ${fy}`} stroke={wood} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M160 40L168 186" stroke="#000" strokeOpacity={0.25} strokeWidth={2.4} />
      {!n ? <rect x={103 + 3} y={36 + 4} width={114} height={116} fill="#000" opacity={0.22} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={102} y={36} width={116} height={116} fill={wood} />
      <rect x={106} y={40} width={108} height={108} fill={n ? "#d9d7d2" : "#fbfaf8"} />
      <path d="M126 56h68M126 132h68" stroke={INK} strokeWidth={0.5} opacity={0.6} />
      {lines.map((t, i) => (
        <Label key={i} text={t} x={160} cy={(lines.length > 1 ? 78 : 88) + i * 22} w={88} h={17} fill={INK} />
      ))}
      <path d="M152 120h16m-5 -5l5 5l-5 5" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <rect x={98} y={152} width={124} height={4} fill={wood} />
    </>
  );
}

function Row(c: Ctx) {
  const n = c.night;
  const gy = 182;
  const xs = [20, 114, 208];
  const mw = 92;
  return (
    <>
      <Outdoor c={c} gy={gy} />
      {xs.map((x, i) => {
        const sign = mkSign(c, { style: "lightbox", w: 300, h: 60, lit: n });
        const tone = WALL_TONE[(["plaster", "stone", "brick"] as const)[i]][n ? 1 : 0];
        return (
          <g key={x}>
            <rect x={x} y={62} width={mw} height={gy - 62} fill={tone} />
            <rect x={x} y={62} width={mw} height={2} fill="#000" opacity={0.12} />
            {n ? <ellipse cx={x + mw / 2} cy={88} rx={60} ry={34} fill={`url(#${c.id}-pool)`} /> : null}
            <Place sign={sign} x={x + mw / 2} y={88} w={mw - 12} night={n} id={`${c.id}${i}`} />
            <Glazing c={c} x={x + 6} y={108} w={mw - 12} h={gy - 108} panes={2} door={false} />
          </g>
        );
      })}
      <g opacity={n ? 0.32 : 0.38} stroke={n ? "#b9bcc2" : "#3a3a40"} strokeWidth={0.6} fill="none">
        <path d={`M20 44H302${[20, 112, 114, 206, 208, 300, 302].map((x) => `M${x} 40v8`).join("")}`} />
      </g>
    </>
  );
}

function Retrofit(c: Ctx) {
  const n = c.night;
  const x = 58;
  const y = 44;
  const w = 204;
  const h = 92;
  return (
    <>
      <Wall kind={c.wall} night={n} id={c.id} />
      {!n ? <rect x={x + 4} y={y + 5} width={w} height={h} fill="#000" opacity={0.26} filter={`url(#${c.id}-sh)`} /> : null}
      <rect x={x} y={y} width={w} height={h} fill={n ? "#0e0e10" : "#26262a"} />
      <rect x={x + 6} y={y + 6} width={w - 12} height={h - 12} fill={n ? "#1b1b1e" : "#e9e7e3"} />
      <g stroke={n ? "#3a3a40" : "#8b8e95"} strokeWidth={0.5}>
        {[0, 1, 2].map((r) => (
          <path key={r} d={`M${x + 16} ${y + 24 + r * 22}H${x + w - 16}`} />
        ))}
      </g>
      {n ? (
        <g filter={`url(#${c.id}-g1)`}>
          {[0, 1, 2].flatMap((r) => Array.from({ length: 9 }, (_, k) => <circle key={`${r}-${k}`} cx={x + 22 + k * 20} cy={y + 24 + r * 22} r={3.6} fill={AMBER} />))}
        </g>
      ) : null}
      {[0, 1, 2].flatMap((r) =>
        Array.from({ length: 9 }, (_, k) => (
          <g key={`${r}:${k}`}>
            <rect x={x + 16 + k * 20} y={y + 21 + r * 22} width={12} height={6} rx={1} fill={n ? "#2a2a2f" : "#5f6269"} />
            <circle cx={x + 22 + k * 20} cy={y + 24 + r * 22} r={1.5} fill={n ? LED : "#f4f2ee"} />
          </g>
        )),
      )}
      {/* removed face, leaning on the wall */}
      <g transform={`translate(196 150) rotate(-6)`}>
        <rect x={-58} y={-26} width={116} height={40} fill={n ? "#2a2a2f" : CHALK} stroke={n ? "#3a3a40" : "#b9bcc2"} strokeWidth={0.6} />
        <Label text={c.text} x={0} cy={-6} w={84} h={18} fill={n ? "#8b8e95" : INK} />
      </g>
      <DimH x1={x} x2={x + w} y={y - 14} night={n} />
    </>
  );
}

function Qr(c: Ctx) {
  const n = c.night;
  const top = 150;
  const r = rng(c.seed + 31);
  const N = 21;
  const qx = 136;
  const qy = 68;
  const cs = 48 / N;
  const finder = (i: number, j: number) => (i < 7 && j < 7) || (i < 7 && j >= N - 7) || (i >= N - 7 && j < 7);
  const cells: [number, number][] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!finder(i, j) && r() > 0.52) cells.push([i, j]);
  return (
    <>
      <Wall kind={c.wall === "fence" || c.wall === "concrete" || c.wall === "garage" ? "plaster" : c.wall} night={n} id={c.id} />
      <rect x={BLEED.x} y={top} width={BLEED.width} height={BY1 - top} fill={n ? "#141416" : "#d9d4cb"} />
      <path d={`M${BLEED.x} ${top}H${BX1}`} stroke={n ? "#3a3a40" : "#f4f2ee"} strokeWidth={1} />
      <ellipse cx={164} cy={top + 3} rx={44} ry={3} fill="#000" opacity={n ? 0.5 : 0.18} filter={`url(#${c.id}-sh)`} />
      <rect x={120} y={38} width={80} height={top - 36} rx={2} fill={n ? "#202024" : "#fbfaf8"} stroke={n ? "#3a3a40" : "#d9d7d2"} strokeWidth={0.8} />
      <Label text={c.text} x={160} cy={54} w={60} h={12} fill={n ? "#d9d7d2" : INK} />
      <rect x={qx - 3} y={qy - 3} width={54} height={54} fill="#fff" />
      <g fill={INK}>
        {cells.map(([i, j]) => (
          <rect key={`${i}-${j}`} x={qx + j * cs} y={qy + i * cs} width={cs + 0.05} height={cs + 0.05} />
        ))}
        {[
          [0, 0],
          [0, N - 7],
          [N - 7, 0],
        ].map(([i, j]) => (
          <g key={`${i}${j}`}>
            <rect x={qx + j * cs} y={qy + i * cs} width={7 * cs} height={7 * cs} />
            <rect x={qx + (j + 1) * cs} y={qy + (i + 1) * cs} width={5 * cs} height={5 * cs} fill="#fff" />
            <rect x={qx + (j + 2) * cs} y={qy + (i + 2) * cs} width={3 * cs} height={3 * cs} />
          </g>
        ))}
      </g>
      <Bars x={160} y={128} widths={[50]} fill={n ? "#d9d7d2" : INK} align="center" />
      <path d="M124 40h10l-12 108h-2z" fill="#fff" opacity={n ? 0.05 : 0.5} />
    </>
  );
}

const VARIANTS: Record<Exclude<ArtVariant, "wall">, (c: Ctx) => React.ReactNode> = {
  blade: Blade,
  pylon: Pylon,
  canopy: Canopy,
  fascia: Fascia,
  "push-through": PushThrough,
  rooftop: Rooftop,
  "slim-frame": SlimFrame,
  seg: Seg,
  contour: Contour,
  menu: Menu,
  "display-case": DisplayCase,
  ceiling: Ceiling,
  plaque: Plaque,
  door: Door,
  vehicle: Vehicle,
  pole: Pole,
  "post-panel": PostPanel,
  hoarding: Hoarding,
  flag: Flag,
  window: Window,
  rollup: Rollup,
  marquee: Marquee,
  split: Split,
  pictos: Pictos,
  lockers: Lockers,
  survey: Survey,
  frames: Frames,
  board: Board,
  easel: Easel,
  row: Row,
  retrofit: Retrofit,
  qr: Qr,
};

/** typographic tile for an unknown / undecided sign type (e.g. "לא בטוחים — תמליצו") */
function Unknown({ id, night, text }: { id: string; night: boolean; text: string }) {
  const ink = night ? "#e9e7e3" : INK;
  return (
    <>
      <rect {...BLEED} fill={night ? "#141416" : "#ece8e1"} />
      <rect {...BLEED} fill={`url(#${id}-brush)`} opacity={night ? 0.25 : 0.2} />
      <Label text={text} x={160} cy={92} w={200} h={40} fill={ink} />
      <DimH x1={70} x2={250} y={132} night={night} />
      <circle cx={160} cy={150} r={2.6} fill={night ? AMBER : "#8a4b00"} />
    </>
  );
}

export function SignArt({ style, lit = false, className, title, text, subtext, variant = "wall", wall, arrow, mode, seed = 0, face, decal }: SignArtProps) {
  const known = Object.prototype.hasOwnProperty.call(SHOTS, style);
  const shot = known ? SHOTS[style] : SHOTS.panel;
  const id = `sa${hash(`${style}|${lit}|${text ?? ""}|${subtext ?? ""}|${title ?? ""}|${variant}|${wall ?? ""}|${arrow ?? ""}|${mode ?? ""}|${seed}|${face ?? ""}|${decal ?? ""}`)}`;
  const c: Ctx = {
    id,
    night: lit,
    style: known ? style : "panel",
    text: text?.trim() || shot.text,
    subtext: subtext?.trim() || undefined,
    arrow,
    wall: wall ?? shot.wall,
    mode,
    seed: Math.abs(Math.round(seed)),
    face,
    decal,
  };
  const draw = variant === "wall" ? WallShot : VARIANTS[variant] ?? WallShot;
  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      preserveAspectRatio="xMidYMid meet"
      overflow="hidden"
      data-sign-art={known ? style : "unknown"}
      data-variant={known ? variant : undefined}
    >
      {title ? <title>{title}</title> : null}
      <Defs id={id} night={lit} />
      {known ? draw(c) : <Unknown id={id} night={lit} text={text?.trim() || "נבחר יחד"} />}
    </svg>
  );
}

export default SignArt;
