import type { ReactNode } from "react";
import { isLight, mix, shade, tint } from "@/lib/visualizer/color";
import {
  FRAME_CM,
  MULLION_CM,
  decalEnvelope,
  decalLayout,
  decalSillCm,
  paneRects,
  type DecalLayout,
  type Rect,
} from "@/lib/visualizer/decal";
import { fitText } from "@/lib/visualizer/text";
import type { SignDecal, SignRender } from "@/lib/visualizer/types";

/**
 * Window decals on shop glass — pure SVG in real centimetres, the glazing group centred at (0, 0). No hooks, so it
 * renders inside the client visualizer and inside Server-Component SignArt alike.
 *
 * Layer order (front of the glass faces the viewer, who stands in the street):
 *   frame → shop interior (illustrated, or the customer's photo) → glass tint → film stuck on the INSIDE →
 *   reflections on the glass → film stuck on the OUTSIDE → frame lines.
 * Each film behaves as it does in reality: cut vinyl is crisp opaque lettering; a full print covers the pane;
 * frosted (sandblast-look) film diffuses whatever is behind it, with clear letters cut out of it; perforated
 * (One Way Vision) film is a print full of tiny holes — from the street you see the graphic, through the holes the
 * dim interior, and at night, when the shop is lit, the holes glow.
 */

/** = SIGN_FONT in SignBody (which imports this module) */
const FONT = "Heebo, 'Heebo Fallback', Arial, sans-serif";

/** a neutral generated graphic for prints when the customer's file is not in yet (an illustration only) */
const PRINT_INK = "#ffffff";

export interface DecalPhoto {
  url: string;
  width: number;
  height: number;
  /** where the glazing group sits on the photo (photo px) and how many px one cm is */
  signX: number;
  signY: number;
  scale: number;
}

export interface DecalGlazingProps {
  sign: SignRender;
  night: boolean;
  /** unique id prefix for defs */
  id: string;
  quality?: "full" | "thumb";
  /** on a customer photo: the photo already shows the glass and the shop — draw only the films */
  photo?: DecalPhoto;
  /** hole pitch of perforated film in sign cm, tuned so the dots stay visible at the output size */
  dotPitch?: number;
}

const FALLBACK_DECAL: SignDecal = {
  type: "cut-vinyl",
  side: "inside",
  panes: 1,
  drawnPanes: 1,
  plain: false,
  assumedType: true,
  assumedSide: true,
  mullionCm: MULLION_CM,
};

/** small deterministic PRNG (mulberry32) */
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

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function DecalGlazing({ sign, night, id, quality = "full", photo, dotPitch }: DecalGlazingProps) {
  const d = sign.decal ?? FALLBACK_DECAL;
  const geo = { widthCm: sign.widthCm, heightCm: sign.heightCm, decal: d };
  const env = decalEnvelope(geo);
  const panes = paneRects(geo);
  const W = sign.widthCm;
  const H = sign.heightCm;
  const GW = env.widthCm;
  const k = Math.min(W, H);
  const thumb = quality === "thumb";
  const framed = !photo;
  const printed = d.type === "full-print" || d.type === "perforated";
  const text = d.plain || (printed && sign.artwork) ? "" : sign.text;
  const L = decalLayout(d.type, W, H, text, sign.logoUrl ? { aspect: sign.logoAspect, only: !text.trim() } : undefined);
  const pitch = Math.max(dotPitch ?? k / 60, thumb ? k / 34 : 0.6);
  const blurSd = clamp(k * 0.035, 2.5, 14);
  const ids = {
    panes: `${id}-dp`,
    blur: `${id}-db`,
    frost: `${id}-dm`,
    holes: `${id}-dh`,
    perf: `${id}-dpm`,
    refl: `${id}-dr`,
    sky: `${id}-ds`,
    wall: `${id}-dw`,
    pool: `${id}-dl`,
    lamp: `${id}-dlg`,
    frostFill: `${id}-df`,
    printBg: `${id}-dg`,
    paneLocal: `${id}-dc`,
  };
  const frameC = night ? "#141416" : "#2f3034";

  /* the shop behind the glass: illustrated, or the customer's own photo (inverse of the group transform) */
  const interior = (soft: boolean): ReactNode =>
    photo ? (
      <image
        href={photo.url}
        x={-photo.signX / photo.scale}
        y={-photo.signY / photo.scale}
        width={photo.width / photo.scale}
        height={photo.height / photo.scale}
        preserveAspectRatio="xMidYMid slice"
        filter={soft ? `url(#${ids.blur})` : undefined}
      />
    ) : (
      <ShopInterior
        gw={GW}
        h={H}
        night={night}
        thumb={thumb}
        ids={soft ? { wall: `${ids.wall}s`, pool: `${ids.pool}s`, lamp: `${ids.lamp}s` } : ids}
        filter={soft ? `url(#${ids.blur})` : undefined}
      />
    );

  const paneClip = (
    <clipPath id={ids.panes}>
      {panes.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} />
      ))}
    </clipPath>
  );

  /* ── one pane's film, pane-local (pane centre = 0, 0) ── */
  const film = (p: Rect, i: number): ReactNode => {
    const at = `translate(${p.x + p.w / 2} ${p.y + p.h / 2})`;
    switch (d.type) {
      case "cut-vinyl":
        return (
          <g key={i} transform={at}>
            <CutVinyl sign={sign} L={L} W={W} H={H} night={night} onPhoto={!!photo} />
          </g>
        );
      case "full-print":
        return (
          <g key={i} transform={at}>
            <g clipPath={`url(#${ids.paneLocal})`}>
              <PrintFace sign={sign} L={L} W={W} H={H} gradId={ids.printBg} />
            </g>
            {night ? <rect x={-W / 2} y={-H / 2} width={W} height={H} fill="#07080d" opacity={0.5} /> : null}
          </g>
        );
      default:
        return null;
    }
  };

  /* frosted film over the whole group, letters / logo cut out per pane (mask in group coordinates) */
  const frosted =
    d.type === "frosted" ? (
      <g mask={`url(#${ids.frost})`}>
        <g clipPath={`url(#${ids.panes})`}>
          {interior(true)}
          {night && photo ? <rect x={-GW / 2} y={-H / 2} width={GW} height={H} fill="#ffcf8f" opacity={0.3} /> : null}
          <rect x={-GW / 2} y={-H / 2} width={GW} height={H} fill={`url(#${ids.frostFill})`} />
        </g>
      </g>
    ) : null;
  /* the cut edge of the film around clear letters catches the light — it is what makes them read from the street */
  const frostEdges =
    d.type === "frosted" && L.text && text.trim()
      ? panes.map((p, i) => (
          <g key={`e${i}`} transform={`translate(${p.x + p.w / 2} ${p.y + p.h / 2})`} pointerEvents="none">
            <text
              x={L.text!.x}
              y={L.text!.y}
              fontSize={L.text!.size}
              fontFamily={FONT}
              fontWeight={800}
              textAnchor="middle"
              direction="rtl"
              letterSpacing={-L.text!.size * 0.01}
              fill="none"
              stroke={night ? "#5a4029" : "#ffffff"}
              strokeOpacity={night ? 0.55 : 0.7}
              strokeWidth={Math.max(0.15, L.text!.size * (night ? 0.03 : 0.018))}
            >
              {text}
            </text>
          </g>
        ))
      : null;

  /* perforated: the print per pane, punched with a hole pattern so the interior shows through */
  const perforated =
    d.type === "perforated" ? (
      <g mask={`url(#${ids.perf})`}>
        {panes.map((p, i) => (
          <g key={i} transform={`translate(${p.x + p.w / 2} ${p.y + p.h / 2})`} clipPath={`url(#${ids.paneLocal})`}>
            <PrintFace sign={sign} L={L} W={W} H={H} gradId={ids.printBg} />
            {/* by night the street side of the print is in shadow; the lit shop shines through the holes */}
            {night ? <rect x={-W / 2} y={-H / 2} width={W} height={H} fill="#07080d" opacity={0.55} /> : null}
          </g>
        ))}
      </g>
    ) : null;

  const films = (
    <>
      {frosted}
      {frostEdges}
      {perforated}
      {panes.map(film)}
      {d.type === "frosted" && sign.artwork ? panes.map((p, i) => <FrostArtwork key={i} p={p} sign={sign} W={W} H={H} />) : null}
    </>
  );
  const outside = d.side === "outside";

  return (
    <g data-decal={d.type} data-decal-side={d.side}>
      <defs>
        {paneClip}
        <clipPath id={ids.paneLocal}>
          <rect x={-W / 2} y={-H / 2} width={W} height={H} />
        </clipPath>
        <filter id={ids.blur} x="-5%" y="-5%" width="110%" height="110%" filterUnits="objectBoundingBox">
          <feGaussianBlur stdDeviation={blurSd} />
        </filter>
        <linearGradient id={ids.refl} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={night ? 0.05 : 0.3} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#9aa7c7" : "#f4f7f8"} stopOpacity={night ? 0.05 : 0.34} />
          <stop offset="0.42" stopColor="#ffffff" stopOpacity={0} />
          <stop offset="0.82" stopColor="#000" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={night ? 0.05 : 0.14} />
        </linearGradient>
        <linearGradient id={ids.frostFill} x1="0" y1="0" x2="0" y2="1">
          {night ? (
            <>
              {/* the film scatters the shop's light toward the street: it glows brighter than the room behind it */}
              <stop offset="0" stopColor="#fff4e2" stopOpacity={0.74} />
              <stop offset="1" stopColor="#ffe2bb" stopOpacity={0.66} />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#f7f9fa" stopOpacity={0.84} />
              <stop offset="1" stopColor="#e6ebed" stopOpacity={0.76} />
            </>
          )}
        </linearGradient>
        <linearGradient id={ids.printBg} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={tint(sign.bg === "transparent" ? "#173a44" : sign.bg, 0.08)} />
          <stop offset="1" stopColor={shade(sign.bg === "transparent" ? "#173a44" : sign.bg, 0.32)} />
        </linearGradient>
        {d.type === "frosted" ? (
          <mask id={ids.frost} maskUnits="userSpaceOnUse" x={-GW / 2} y={-H / 2} width={GW} height={H}>
            {panes.map((p, i) => (
              <g key={i}>
                <rect x={p.x} y={p.y} width={p.w} height={p.h} fill="#fff" />
                <g transform={`translate(${p.x + p.w / 2} ${p.y + p.h / 2})`}>
                  <DecalText L={L} text={text} fill="#000" />
                  {L.logo && sign.logoUrl ? (
                    <image href={sign.logoUrl} x={L.logo.x} y={L.logo.y} width={L.logo.w} height={L.logo.h} preserveAspectRatio="xMidYMid meet" />
                  ) : null}
                </g>
              </g>
            ))}
          </mask>
        ) : null}
        {d.type === "perforated" ? (
          <>
            <pattern id={ids.holes} width={pitch} height={pitch} patternUnits="userSpaceOnUse" x={-GW / 2} y={-H / 2}>
              <circle cx={pitch / 4} cy={pitch / 4} r={pitch * 0.215} fill="#000" />
              <circle cx={(pitch * 3) / 4} cy={(pitch * 3) / 4} r={pitch * 0.215} fill="#000" />
            </pattern>
            <mask id={ids.perf} maskUnits="userSpaceOnUse" x={-GW / 2} y={-H / 2} width={GW} height={H}>
              {panes.map((p, i) => (
                <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill="#fff" />
              ))}
              <rect x={-GW / 2} y={-H / 2} width={GW} height={H} fill={`url(#${ids.holes})`} />
            </mask>
          </>
        ) : null}
      </defs>

      {framed ? (
        <rect x={-GW / 2 - FRAME_CM} y={-H / 2 - FRAME_CM} width={GW + FRAME_CM * 2} height={H + FRAME_CM * 2} fill={frameC} />
      ) : null}

      <g clipPath={`url(#${ids.panes})`}>
        {framed ? interior(false) : null}
        {/* by day the shop is far darker than the street: the glass reads dim, tinted, behind its reflections */}
        {framed && !night ? <rect x={-GW / 2} y={-H / 2} width={GW} height={H} fill="#0b0d10" opacity={0.36} /> : null}
        {framed ? <rect x={-GW / 2} y={-H / 2} width={GW} height={H} fill={night ? "#0e0b08" : "#a9bec6"} opacity={night ? 0.1 : 0.14} /> : null}
      </g>

      {!outside ? films : null}

      {framed ? (
        <g clipPath={`url(#${ids.panes})`} pointerEvents="none">
          <rect x={-GW / 2} y={-H / 2} width={GW} height={H} fill={`url(#${ids.sky})`} />
          {panes.map((p, i) => (
            <g key={i}>
              <path
                d={`M${p.x + p.w * 0.5} ${p.y}h${p.w * 0.2}l${-p.h * 0.42} ${p.h}h${-p.w * 0.2}z`}
                fill={`url(#${ids.refl})`}
              />
              <path
                d={`M${p.x + p.w * 0.78} ${p.y}h${p.w * 0.06}l${-p.h * 0.42} ${p.h}h${-p.w * 0.06}z`}
                fill={`url(#${ids.refl})`}
                opacity={0.8}
              />
            </g>
          ))}
        </g>
      ) : null}

      {outside ? films : null}

      {framed ? (
        <g pointerEvents="none">
          {panes.map((p, i) => (
            <rect
              key={i}
              x={p.x}
              y={p.y}
              width={p.w}
              height={p.h}
              fill="none"
              stroke="#000"
              strokeOpacity={night ? 0.6 : 0.4}
              strokeWidth={Math.max(0.4, k * 0.004)}
            />
          ))}
          {/* a highlight along the top rail and the mullions */}
          <rect x={-GW / 2 - FRAME_CM} y={-H / 2 - FRAME_CM} width={GW + FRAME_CM * 2} height={1.2} fill="#fff" opacity={night ? 0.06 : 0.22} />
          {panes.slice(1).map((p, i) => (
            <rect key={i} x={p.x - d.mullionCm} y={p.y} width={1} height={p.h} fill="#fff" opacity={night ? 0.05 : 0.16} />
          ))}
        </g>
      ) : (
        <PhotoOutlines panes={panes} night={night} k={k} type={d.type} />
      )}
    </g>
  );
}

/* ───────────────────────────── films ───────────────────────────── */

function DecalText({ L, text, fill, opacity }: { L: DecalLayout; text: string; fill: string; opacity?: number }) {
  if (!L.text || !text.trim()) return null;
  return (
    <text
      x={L.text.x}
      y={L.text.y}
      fontSize={L.text.size}
      fontFamily={FONT}
      fontWeight={800}
      textAnchor="middle"
      direction="rtl"
      fill={fill}
      opacity={opacity}
      letterSpacing={-L.text.size * 0.01}
    >
      {text}
    </text>
  );
}

/** cut vinyl: crisp opaque lettering; at night a silhouette against the lit shop */
function CutVinyl({ sign, L, W, H, night, onPhoto }: { sign: SignRender; L: DecalLayout; W: number; H: number; night: boolean; onPhoto: boolean }) {
  // by night opaque vinyl is a silhouette against the lit shop (lit only faintly by the street); on a photo we do not
  // know whether the shop is lit, so the letters simply take the night's light like the rest of the picture
  const fill = night ? (onPhoto ? mix(sign.fg, "#0b0e1c", 0.5) : mix(sign.fg, "#120f0c", 0.74)) : sign.fg;
  if (sign.artwork) return <ArtworkBox sign={sign} box={{ x: -W * 0.4, y: -H * 0.3, w: W * 0.8, h: H * 0.42 }} night={night} />;
  return (
    <>
      <DecalText L={L} text={sign.text} fill={fill} />
      {L.logo && sign.logoUrl ? (
        <image
          href={sign.logoUrl}
          x={L.logo.x}
          y={L.logo.y}
          width={L.logo.w}
          height={L.logo.h}
          preserveAspectRatio="xMidYMid meet"
          opacity={night ? 0.55 : 1}
        />
      ) : null}
    </>
  );
}

/**
 * A printed face covering the whole pane: the customer's file, or — until it arrives — a neutral example graphic
 * (title, a diagonal accent band, two placeholder copy lines; never invented copy).
 */
function PrintFace({ sign, L, W, H, gradId }: { sign: SignRender; L: DecalLayout; W: number; H: number; gradId: string }) {
  const x = -W / 2;
  const y = -H / 2;
  const a = sign.artwork;
  if (a?.kind === "image")
    return (
      <g>
        <rect x={x} y={y} width={W} height={H} fill="#f4f2ee" />
        <image href={a.url} x={x} y={y} width={W} height={H} preserveAspectRatio="xMidYMid meet" />
      </g>
    );
  if (a) return <Placard name={a.name} box={{ x, y, w: W, h: H }} />;
  const bg = sign.bg === "transparent" ? "#173a44" : sign.bg;
  const ink = isLight(bg) ? "#1b1b1e" : PRINT_INK;
  const accent = sign.accent;
  const onAccent = isLight(accent) ? "#1b1b1e" : "#ffffff";
  const k = Math.min(W, H);
  const b1 = y + H * 0.7;
  const b2 = y + H * 0.56;
  return (
    <g>
      <rect x={x} y={y} width={W} height={H} fill={`url(#${gradId})`} />
      <circle cx={x + W * 0.86} cy={y + H * 0.1} r={k * 0.34} fill={tint(bg, 0.12)} opacity={0.5} />
      <path d={`M${x} ${b1}L${x + W} ${b2}V${y + H}H${x}Z`} fill={accent} />
      <path d={`M${x} ${b1 - H * 0.03}L${x + W} ${b2 - H * 0.03}`} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={Math.max(0.3, k * 0.008)} />
      <g fill={onAccent} opacity={0.5}>
        <rect x={-W * 0.26} y={y + H * 0.8} width={W * 0.52} height={Math.max(0.8, H * 0.022)} rx={H * 0.011} />
        <rect x={-W * 0.18} y={y + H * 0.86} width={W * 0.36} height={Math.max(0.8, H * 0.022)} rx={H * 0.011} />
      </g>
      <DecalText L={L} text={sign.text} fill={ink} />
      {L.logo && sign.logoUrl ? (
        <image href={sign.logoUrl} x={L.logo.x} y={L.logo.y} width={L.logo.w} height={L.logo.h} preserveAspectRatio="xMidYMid meet" />
      ) : null}
    </g>
  );
}

/** a print-ready file we cannot draw (PDF / AI…): "העיצוב שלכם" + the file name, never a made-up design */
function Placard({ name, box }: { name?: string; box: Rect }) {
  const main = "העיצוב שלכם";
  const sub = name ?? "לפי הקובץ להדפסה";
  const big = fitText(main, box.w * 0.8, box.h * 0.16);
  const small = fitText(sub, box.w * 0.8, box.h * 0.07, 500);
  const k = Math.min(box.w, box.h);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const pad = k * 0.06;
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#f4f2ee" />
      <rect
        x={box.x + pad}
        y={box.y + pad}
        width={box.w - pad * 2}
        height={box.h - pad * 2}
        fill="none"
        stroke="#8b8e95"
        strokeWidth={Math.max(0.3, k * 0.01)}
        strokeDasharray={`${k * 0.04} ${k * 0.03}`}
      />
      <text x={cx} y={cy - big.size * 0.1} fontSize={big.size} fontFamily={FONT} fontWeight={800} textAnchor="middle" direction="rtl" fill="#1b1b1e">
        {main}
      </text>
      <text x={cx} y={cy + big.size * 0.25 + small.size * 0.9} fontSize={small.size} fontFamily={FONT} fontWeight={500} textAnchor="middle" fill="#5f6269">
        {sub}
      </text>
    </g>
  );
}

/** cut-vinyl artwork (the customer's file) inside a box on the glass */
function ArtworkBox({ sign, box, night }: { sign: SignRender; box: Rect; night: boolean }) {
  const a = sign.artwork;
  if (!a) return null;
  if (a.kind === "image")
    return (
      <image href={a.url} x={box.x} y={box.y} width={box.w} height={box.h} preserveAspectRatio="xMidYMid meet" opacity={night ? 0.6 : 1} />
    );
  return <Placard name={a.name} box={box} />;
}

/** frosted film with the customer's own file: the file sits on the frosted pane, centred */
function FrostArtwork({ p, sign, W, H }: { p: Rect; sign: SignRender; W: number; H: number }) {
  return (
    <g transform={`translate(${p.x + p.w / 2} ${p.y + p.h / 2})`}>
      <ArtworkBox sign={sign} box={{ x: -W * 0.36, y: -H * 0.22, w: W * 0.72, h: H * 0.36 }} night={false} />
    </g>
  );
}

/** on a photo: thin dashed edges of the assumed panes (cut lettering alone would not show where the glass is) */
function PhotoOutlines({ panes, night, k, type }: { panes: Rect[]; night: boolean; k: number; type: SignDecal["type"] }) {
  if (type !== "cut-vinyl") return null;
  const sw = Math.max(0.3, k * 0.006);
  return (
    <g fill="none" pointerEvents="none" aria-hidden>
      {panes.map((p, i) => (
        <g key={i}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} stroke="#000" strokeOpacity={0.35} strokeWidth={sw * 2} />
          <rect
            x={p.x}
            y={p.y}
            width={p.w}
            height={p.h}
            stroke={night ? "#ffd7a0" : "#ffffff"}
            strokeOpacity={0.85}
            strokeWidth={sw}
            strokeDasharray={`${k * 0.03} ${k * 0.02}`}
          />
        </g>
      ))}
    </g>
  );
}

/* ───────────────────────────── the shop behind the glass ───────────────────────────── */

const GOODS_DAY = ["#6f5340", "#a58a4a", "#56656f", "#7d3a31", "#b9b2a4", "#3e5144", "#7a5f74", "#948f86"];
const GOODS_NIGHT = ["#c9824c", "#f0c766", "#8fb0c7", "#e0644a", "#fbf1dd", "#6fa37c", "#d29ac2", "#ece0c8"];

/**
 * A generic, original shop interior (shelving along the back wall, pendant lamps, a few display pieces on the window
 * platform), drawn across the whole glazing group in cm. The shop floor is `decalSillCm` below the glass.
 */
function ShopInterior({
  gw,
  h,
  night,
  thumb,
  ids,
  filter,
}: {
  gw: number;
  h: number;
  night: boolean;
  thumb: boolean;
  ids: { wall: string; pool: string; lamp: string };
  filter?: string;
}) {
  const sill = decalSillCm(h);
  const floor = h / 2 + sill;
  const x0 = -gw / 2 - 30;
  const x1 = gw / 2 + 30;
  const top = -h / 2 - 30;
  const r = rng(Math.round(gw * 7 + h * 13));
  const goods = night ? GOODS_NIGHT : GOODS_DAY;
  const units = Math.max(1, Math.min(24, Math.round((x1 - x0) / 150)));
  const step = (x1 - x0) / units;
  const uw = step * 0.8;
  const shelfYs = [34, 76, 118, 160, 202].map((s) => floor - s);
  const upright = night ? "#3b2a1b" : "#1f1d1a";
  const board = night ? "#5a422c" : "#4a463f";
  const lampY = Math.max(floor - 262, -h / 2 + Math.min(26, h * 0.1));
  const lamps = Math.max(1, Math.min(12, Math.round(gw / 170)));
  const lampXs = Array.from({ length: lamps }, (_, i) => -gw / 2 + (gw * (i + 0.5)) / lamps);
  const props = Math.max(1, Math.min(8, Math.round(gw / 130)));

  return (
    <g filter={filter} aria-hidden>
      <defs>
        <linearGradient id={ids.wall} x1="0" y1="0" x2="0" y2="1">
          {night ? (
            <>
              <stop offset="0" stopColor="#b58a5a" />
              <stop offset="0.5" stopColor="#d9b58a" />
              <stop offset="1" stopColor="#9c7448" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#4c4944" />
              <stop offset="1" stopColor="#2b2926" />
            </>
          )}
        </linearGradient>
        <radialGradient id={ids.pool} cx="0.5" cy="0.2" r="0.7">
          <stop offset="0" stopColor="#fff1d6" stopOpacity={night ? 0.75 : 0.12} />
          <stop offset="1" stopColor="#fff1d6" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={ids.lamp}>
          <stop offset="0" stopColor="#fff6e6" stopOpacity={0.95} />
          <stop offset="1" stopColor="#ffd9a0" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={x0} y={top} width={x1 - x0} height={floor - top} fill={`url(#${ids.wall})`} />
      {/* light pools of the pendants on the back wall */}
      {lampXs.map((x) => (
        <ellipse key={`p${x}`} cx={x} cy={lampY + 80} rx={95} ry={130} fill={`url(#${ids.pool})`} />
      ))}
      {/* shelving */}
      {Array.from({ length: units }, (_, u) => {
        const ux = x0 + u * step + (step - uw) / 2;
        return (
          <g key={`u${u}`}>
            <rect x={ux} y={floor - 214} width={uw} height={214} fill="#000" opacity={night ? 0.12 : 0.22} />
            <rect x={ux - 2} y={floor - 214} width={3} height={214} fill={upright} />
            <rect x={ux + uw - 1} y={floor - 214} width={3} height={214} fill={upright} />
            {shelfYs.map((sy, si) => {
              const items: ReactNode[] = [];
              {
                let x = ux + 4;
                let n = 0;
                while (x < ux + uw - 8 && n < (thumb ? 6 : 9)) {
                  const w = 7 + r() * 12;
                  const ih = 12 + r() * 20;
                  if (x + w > ux + uw - 3) break;
                  items.push(
                    <rect
                      key={n}
                      x={x}
                      y={sy - ih}
                      width={w}
                      height={ih}
                      rx={r() < 0.3 ? w / 2.5 : 0.6}
                      fill={goods[Math.floor(r() * goods.length)]}
                      opacity={night ? 0.95 : 0.85}
                    />,
                  );
                  x += w + 2 + r() * 5;
                  n++;
                }
              }
              return (
                <g key={si}>
                  {items}
                  <rect x={ux} y={sy} width={uw} height={2.6} fill={board} />
                </g>
              );
            })}
          </g>
        );
      })}
      {/* pendant lamps */}
      {lampXs.map((x) => (
        <g key={`l${x}`}>
          <path d={`M${x} ${top}V${lampY}`} stroke={night ? "#3a2a1c" : "#151412"} strokeWidth={0.8} />
          <path d={`M${x - 17} ${lampY + 15}Q${x} ${lampY - 6} ${x + 17} ${lampY + 15}Z`} fill={night ? "#2c2118" : "#1a1917"} />
          {night ? (
            <>
              <ellipse cx={x} cy={lampY + 17} rx={24} ry={9} fill={`url(#${ids.lamp})`} />
              <ellipse cx={x} cy={lampY + 15} rx={9} ry={2.4} fill="#fff8ea" />
            </>
          ) : (
            <ellipse cx={x} cy={lampY + 15} rx={9} ry={2} fill="#c9c2b3" opacity={0.5} />
          )}
        </g>
      ))}
      {/* the window platform and a few display pieces just behind the glass */}
      <rect x={x0} y={h / 2 - 3} width={x1 - x0} height={3 + sill} fill={night ? "#5b412a" : "#24221f"} />
      {thumb
        ? null
        : Array.from({ length: props }, (_, i) => {
            const cx = -gw / 2 + (gw * (i + 0.5)) / props + (r() - 0.5) * 30;
            const kind = (i + Math.floor(r() * 3)) % 3;
            const base = h / 2 - 3;
            const c1 = goods[Math.floor(r() * goods.length)];
            const plinth = night ? "#e9dcc6" : "#3d3a35";
            if (kind === 0) {
              const ph = clamp(h * 0.14, 18, 42);
              return (
                <g key={`d${i}`}>
                  <rect x={cx - 22} y={base - ph} width={44} height={ph} fill={plinth} />
                  <path
                    d={`M${cx - 11} ${base - ph}l2 -26h18l2 26z`}
                    fill={c1}
                  />
                  <path d={`M${cx - 5} ${base - ph - 26}q5 -10 10 0`} stroke={c1} strokeWidth={1.4} fill="none" />
                </g>
              );
            }
            if (kind === 1) {
              return (
                <g key={`d${i}`}>
                  <rect x={cx - 26} y={base - 16} width={52} height={16} fill={plinth} />
                  <rect x={cx - 20} y={base - 30} width={24} height={14} fill={c1} />
                  <rect x={cx - 10} y={base - 42} width={20} height={12} fill={goods[(i + 3) % goods.length]} />
                </g>
              );
            }
            const vh = clamp(h * 0.12, 16, 34);
            return (
              <g key={`d${i}`}>
                <path d={`M${cx - 7} ${base}c-6 -${vh * 0.5} -6 -${vh * 0.7} 0 -${vh}h14c6 ${vh * 0.3} 6 ${vh * 0.5} 0 ${vh}z`} fill={c1} />
                <path d={`M${cx} ${base - vh}c-8 -12 -14 -14 -20 -12M${cx} ${base - vh}c6 -14 12 -18 20 -16M${cx} ${base - vh}v-18`} stroke={night ? "#6fa37c" : "#3e5144"} strokeWidth={2} fill="none" />
              </g>
            );
          })}
    </g>
  );
}
