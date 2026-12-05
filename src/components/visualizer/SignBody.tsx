import type { Arrow } from "@/lib/agent/types";
import { isLight, luminance, mix, shade, tint } from "@/lib/visualizer/color";
import { isLetterStyle, layoutSign, type Box } from "@/lib/visualizer/scene";
import { fitText } from "@/lib/visualizer/text";
import type { SignRender } from "@/lib/visualizer/types";
import { DecalGlazing } from "./DecalGlass";

/**
 * Pure SVG renderer of ONE sign in real centimetres, centred at (0,0).
 * No hooks → usable from Server Components (SignArt) and from the client visualizer.
 * Visual language: oblique returns (depth), wall shadows by day, emitted light by night.
 */

export const SIGN_FONT = "Heebo, 'Heebo Fallback', Arial, sans-serif";

export interface SignBodyProps {
  sign: SignRender;
  night: boolean;
  /** unique id prefix for defs (gradients / filters) */
  id: string;
  /** lighter render for thumbnails */
  quality?: "full" | "thumb";
  /** draw the light spill on the wall (off when the caller draws it under other layers) */
  spill?: boolean;
}

const ARROW_PATH = "M0 0.37H0.52V0.1L1 0.5L0.52 0.9V0.63H0Z";
const ARROW_ROT: Record<Exclude<Arrow, "none">, number> = {
  right: 0,
  left: 180,
  up: -90,
  down: 90,
  "up-right": -45,
  "up-left": -135,
};

function ArrowGlyph({
  box,
  fill,
  extra,
}: {
  box: Box & { dir: Arrow };
  fill?: string;
  extra?: React.SVGProps<SVGPathElement>;
}) {
  if (box.dir === "none") return null;
  const rot = ARROW_ROT[box.dir];
  const diag = rot % 90 !== 0;
  const s = diag ? box.w * 0.82 : box.w;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return (
    <path
      d={ARROW_PATH}
      fill={fill}
      transform={`translate(${cx} ${cy}) rotate(${rot}) translate(${-s / 2} ${-s / 2}) scale(${s})`}
      {...extra}
    />
  );
}

/** oblique projection offset for a given physical depth (cm) — viewer slightly below-left */
const oblique = (depth: number) => ({ dx: depth * 0.28, dy: depth * 0.5 });

export function SignBody({
  sign,
  night,
  id,
  quality = "full",
  spill = true,
}: SignBodyProps) {
  // a window film is drawn on its glazing (panes, interior, reflections) — not as a sign body
  if (sign.style === "window-decal") return <DecalGlazing sign={sign} night={night} id={id} quality={quality} />;
  const L = layoutSign(sign);
  const { widthCm: w, heightCm: h } = sign;
  const lit = night && sign.lighting !== "none";
  const thumb = quality === "thumb";
  const letters = isLetterStyle(sign.style);
  const k = Math.min(w, h);

  const spillLayer =
    spill && lit ? (
      <ellipse
        cx={0}
        cy={sign.lighting === "front" && !letters ? -h * 0.1 : 0}
        rx={w * 0.62 + k * 0.9}
        ry={h * 0.95 + k * 0.8}
        fill={`url(#${id}-spill)`}
        style={{ mixBlendMode: "screen" }}
      />
    ) : null;

  const spillOpacity =
    sign.style === "glass-spacers"
      ? 0.22
      : sign.lighting === "halo"
        ? 0.5
        : sign.style === "neon-flex"
          ? 0.55
          : sign.lighting === "internal"
            ? 0.42
            : 0.34;

  return (
    <g data-sign-style={sign.style}>
      <defs>
        <radialGradient id={`${id}-spill`}>
          <stop offset="0" stopColor={sign.glow} stopOpacity={spillOpacity} />
          <stop
            offset="0.45"
            stopColor={sign.glow}
            stopOpacity={spillOpacity * 0.35}
          />
          <stop offset="1" stopColor={sign.glow} stopOpacity={0} />
        </radialGradient>
        <filter id={`${id}-soft`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={Math.max(0.4, k * 0.025)} />
        </filter>
        <filter id={`${id}-glow1`} x="-40%" y="-80%" width="180%" height="260%">
          <feGaussianBlur
            stdDeviation={Math.max(0.6, (letters ? L.textSize : k) * 0.05)}
          />
        </filter>
        <filter
          id={`${id}-glow2`}
          x="-60%"
          y="-120%"
          width="220%"
          height="340%"
        >
          <feGaussianBlur
            stdDeviation={Math.max(1.5, (letters ? L.textSize : k) * 0.2)}
          />
        </filter>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tint(sign.fg, 0.45)} />
          <stop offset="0.42" stopColor={sign.fg} />
          <stop offset="0.52" stopColor={shade(sign.fg, 0.22)} />
          <stop offset="1" stopColor={tint(sign.fg, 0.18)} />
        </linearGradient>
        <linearGradient id={`${id}-chrome`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2f3f5" />
          <stop offset="0.5" stopColor="#9a9da4" />
          <stop offset="1" stopColor="#dfe1e4" />
        </linearGradient>
      </defs>
      {spillLayer}
      {letters && sign.artwork ? (
        <Artwork
          sign={sign}
          box={{ x: -w / 2, y: -h / 2, w, h }}
          night={night}
          lit={lit}
          backing
        />
      ) : letters ? (
        <Letters
          sign={sign}
          L={L}
          night={night}
          lit={lit}
          id={id}
          thumb={thumb}
        />
      ) : sign.style === "glass-spacers" ? (
        <Glass sign={sign} L={L} night={night} lit={lit} id={id} />
      ) : sign.style === "banner" ? (
        <Banner
          sign={sign}
          L={L}
          night={night}
          lit={lit}
          id={id}
          thumb={thumb}
        />
      ) : (
        <Plate sign={sign} L={L} night={night} lit={lit} id={id} />
      )}
    </g>
  );
}

/* ───────────────────────────── shared bits ───────────────────────────── */

interface PartProps {
  sign: SignRender;
  L: ReturnType<typeof layoutSign>;
  night: boolean;
  lit: boolean;
  id: string;
  thumb?: boolean;
}

function TextContent({
  sign,
  L,
  fill,
  weight,
  extra,
}: {
  sign: SignRender;
  L: PartProps["L"];
  fill?: string;
  weight?: number;
  extra?: React.SVGProps<SVGTextElement>;
}) {
  return (
    <>
      <text
        x={L.textX}
        y={L.textY}
        fontSize={L.textSize}
        fontFamily={SIGN_FONT}
        fontWeight={weight ?? sign.font.weight}
        textAnchor="middle"
        direction="rtl"
        fill={fill}
        letterSpacing={-L.textSize * 0.01}
        {...extra}
      >
        {sign.text}
      </text>
      {L.sub && sign.subtext ? (
        <text
          x={L.sub.x}
          y={L.sub.y}
          fontSize={L.sub.size}
          fontFamily={SIGN_FONT}
          fontWeight={500}
          textAnchor="middle"
          direction="rtl"
          fill={fill}
          {...extra}
        >
          {sign.subtext}
        </text>
      ) : null}
    </>
  );
}

function Logo({
  sign,
  box,
  night,
  lit,
}: {
  sign: SignRender;
  box?: Box;
  night: boolean;
  lit: boolean;
}) {
  if (!box || !sign.logoUrl) return null;
  return (
    <image
      href={sign.logoUrl}
      x={box.x}
      y={box.y}
      width={box.w}
      height={box.h}
      preserveAspectRatio="xMidYMid meet"
      opacity={night && !lit ? 0.35 : 1}
    />
  );
}

/** What is printed on a face: the customer's own artwork, or text + arrow + logo. */
function FaceContent({
  sign,
  L,
  fill,
  night,
  lit,
  inset = 0,
}: {
  sign: SignRender;
  L: PartProps["L"];
  fill: string;
  night: boolean;
  lit: boolean;
  inset?: number;
}) {
  if (sign.artwork) {
    const f = L.face;
    const k = Math.min(f.w, f.h) * 0.04 + inset;
    return (
      <Artwork
        sign={sign}
        box={{ x: f.x + k, y: f.y + k, w: f.w - 2 * k, h: f.h - 2 * k }}
        night={night}
        lit={lit}
      />
    );
  }
  return (
    <>
      <TextContent sign={sign} L={L} fill={fill} />
      {L.arrow ? <ArrowGlyph box={L.arrow} fill={fill} /> : null}
      <Logo sign={sign} box={L.logo} night={night} lit={lit} />
    </>
  );
}

/**
 * The customer's print file on the face. An image is drawn as-is (scaled to fit, never cropped);
 * any other file is a neutral placard — "העיצוב שלכם" + the file name — never a made-up design.
 */
function Artwork({
  sign,
  box,
  night,
  lit,
  backing,
}: {
  sign: SignRender;
  box: Box;
  night: boolean;
  lit: boolean;
  /** letter styles have no face of their own: draw a thin backing plate */
  backing?: boolean;
}) {
  const a = sign.artwork;
  if (!a || box.w <= 0 || box.h <= 0) return null;
  const dim = night && !lit ? 0.4 : 1;
  const k = Math.min(box.w, box.h);
  if (a.kind === "image")
    return (
      <g opacity={dim}>
        {backing ? (
          <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#f4f2ee" opacity={0.92} />
        ) : null}
        <image
          href={a.url}
          x={box.x}
          y={box.y}
          width={box.w}
          height={box.h}
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
    );
  const main = "העיצוב שלכם";
  const name = a.name ?? "לפי הקובץ להדפסה";
  const tw = box.w * 0.82;
  const big = fitText(main, tw, box.h * (name ? 0.34 : 0.5));
  const small = fitText(name, tw, box.h * 0.16, 500);
  const gap = big.size * 0.28;
  const total = big.size * 0.75 + gap + small.size * 0.75;
  const top = box.y + (box.h - total) / 2;
  const pad = k * 0.07;
  return (
    <g opacity={dim}>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#f4f2ee" />
      <rect
        x={box.x + pad}
        y={box.y + pad}
        width={box.w - 2 * pad}
        height={box.h - 2 * pad}
        fill="none"
        stroke="#8b8e95"
        strokeWidth={Math.max(0.3, k * 0.012)}
        strokeDasharray={`${k * 0.05} ${k * 0.035}`}
      />
      <text
        x={box.x + box.w / 2}
        y={top + big.size * 0.75}
        fontSize={big.size}
        fontFamily={SIGN_FONT}
        fontWeight={800}
        textAnchor="middle"
        direction="rtl"
        fill="#1b1b1e"
      >
        {main}
      </text>
      <text
        x={box.x + box.w / 2}
        y={top + big.size * 0.75 + gap + small.size * 0.75}
        fontSize={small.size}
        fontFamily={SIGN_FONT}
        fontWeight={500}
        textAnchor="middle"
        fill="#5f6269"
      >
        {name}
      </text>
    </g>
  );
}

/** Gooseneck / linear wall-wash lamps above a non-illuminated sign ("תאורה חזיתית") */
function WashLamps({
  w,
  h,
  glow,
  id,
  on,
}: {
  w: number;
  h: number;
  glow: string;
  id: string;
  on: boolean;
}) {
  const n = w > 260 ? 3 : 2;
  const k = Math.min(w, h);
  const arm = Math.max(14, k * 0.35);
  const xs = Array.from({ length: n }, (_, i) => -w / 2 + (w * (i + 0.5)) / n);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={glow} stopOpacity={0.75} />
          <stop offset="1" stopColor={glow} stopOpacity={0} />
        </linearGradient>
      </defs>
      {on
        ? xs.map((x) => (
            <path
              key={`c${x}`}
              d={`M${x - 2} ${-h / 2 - arm * 0.55}L${x - w / n / 1.6} ${h / 2 + 4}H${x + w / n / 1.6}L${x + 2} ${-h / 2 - arm * 0.55}Z`}
              fill={`url(#${id}-cone)`}
              opacity={0.55}
              style={{ mixBlendMode: "screen" }}
            />
          ))
        : null}
      {xs.map((x) => (
        <g key={x}>
          <path
            d={`M${x} ${-h / 2 - 1}V${-h / 2 - arm}H${x + 0.01}`}
            stroke="#2a2a2f"
            strokeWidth={Math.max(0.8, k * 0.012)}
            fill="none"
          />
          <path
            d={`M${x} ${-h / 2 - arm}q${arm * 0.15} ${-arm * 0.12} ${arm * 0.2} ${arm * 0.25}`}
            stroke="#2a2a2f"
            strokeWidth={Math.max(0.8, k * 0.012)}
            fill="none"
          />
          <rect
            x={x + arm * 0.12}
            y={-h / 2 - arm * 0.72}
            width={arm * 0.2}
            height={arm * 0.12}
            rx={arm * 0.03}
            fill="#1b1b1e"
            transform={`rotate(20 ${x + arm * 0.2} ${-h / 2 - arm * 0.66})`}
          />
          {on ? (
            <ellipse
              cx={x + arm * 0.2}
              cy={-h / 2 - arm * 0.56}
              rx={arm * 0.12}
              ry={arm * 0.05}
              fill={tint(glow, 0.6)}
            />
          ) : null}
        </g>
      ))}
    </g>
  );
}

/* ───────────────────────────── 3D letters / neon ───────────────────────────── */

function Letters({ sign, L, night, lit, id, thumb }: PartProps) {
  const size = L.textSize;
  const neon = sign.style === "neon-flex";
  const haloMode = sign.lighting === "halo" || sign.style === "halo-letters";
  const depth = sign.depthCm;
  const { dx, dy } = oblique(depth);
  const steps = thumb ? 5 : Math.max(5, Math.min(14, Math.round(depth * 1.2)));
  const glyphId = `${id}-g`;
  const isMetal = sign.material === "metal" || sign.material === "aluminium";
  const neonW = size * 0.032;

  // face fill by day / unlit night
  const faceDay = isMetal ? `url(#${id}-metal)` : `url(#${id}-face)`;
  const ret = sign.returnColor;
  const standoff = sign.standoffCm;
  const frontWash =
    !neon && sign.lighting === "front" && sign.style === "flat-letters";

  const glyphs = (
    <g id={glyphId}>
      <TextContent sign={sign} L={L} weight={neon ? 500 : undefined} />
      {L.arrow ? <ArrowGlyph box={L.arrow} /> : null}
    </g>
  );

  if (neon) {
    const tube = lit
      ? mix(sign.fg, "#ffffff", 0.55)
      : mix(sign.fg, "#f4f2ee", night ? 0.2 : 0.55);
    const pad = size * 0.28;
    const bw = Math.min(sign.widthCm, L.textWidth * 0.94 + pad * 2);
    const bh = Math.min(sign.heightCm, size * 0.95 + pad * 1.2);
    const by = L.textY - size * 0.3 - bh / 2;
    return (
      <g>
        <defs>{glyphs}</defs>
        {/* clear acrylic backer on standoffs */}
        <rect
          x={-bw / 2 + 1.2}
          y={by + 1.8}
          width={bw}
          height={bh}
          rx={size * 0.08}
          fill="#000"
          opacity={night ? 0.25 : 0.12}
          filter={`url(#${id}-soft)`}
        />
        <rect
          x={-bw / 2}
          y={by}
          width={bw}
          height={bh}
          rx={size * 0.08}
          fill="#ffffff"
          fillOpacity={night ? 0.04 : 0.1}
          stroke="#ffffff"
          strokeOpacity={night ? 0.18 : 0.55}
          strokeWidth={0.5}
        />
        {[-1, 1].flatMap((sx) =>
          [-1, 1].map((sy) => (
            <circle
              key={`${sx}${sy}`}
              cx={sx * (bw / 2 - size * 0.12)}
              cy={by + bh / 2 + sy * (bh / 2 - size * 0.12)}
              r={Math.max(0.8, size * 0.035)}
              fill={`url(#${id}-chrome)`}
            />
          )),
        )}
        {!lit ? (
          <use
            href={`#${glyphId}`}
            fill="none"
            stroke="#000"
            strokeWidth={neonW * 1.3}
            strokeLinejoin="round"
            opacity={0.28}
            transform={`translate(${standoff * 0.5} ${standoff * 0.8})`}
            filter={`url(#${id}-soft)`}
          />
        ) : null}
        {lit ? (
          <>
            <use
              href={`#${glyphId}`}
              fill="none"
              stroke={sign.glow}
              strokeWidth={neonW * 5}
              strokeLinejoin="round"
              filter={`url(#${id}-glow2)`}
              opacity={0.8}
            />
            <use
              href={`#${glyphId}`}
              fill="none"
              stroke={sign.glow}
              strokeWidth={neonW * 2.4}
              strokeLinejoin="round"
              filter={`url(#${id}-glow1)`}
              opacity={0.95}
            />
          </>
        ) : null}
        <use
          href={`#${glyphId}`}
          fill="none"
          stroke={tube}
          strokeWidth={neonW}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {!lit ? (
          <use
            href={`#${glyphId}`}
            fill="none"
            stroke="#ffffff"
            strokeOpacity={night ? 0.05 : 0.5}
            strokeWidth={neonW * 0.3}
            strokeLinejoin="round"
            transform={`translate(${-neonW * 0.15} ${-neonW * 0.2})`}
          />
        ) : null}
        {lit ? (
          <use
            href={`#${glyphId}`}
            fill="none"
            stroke="#ffffff"
            strokeWidth={neonW * 0.4}
            strokeOpacity={0.9}
            strokeLinejoin="round"
          />
        ) : null}
        {!lit && night ? (
          <use
            href={`#${glyphId}`}
            fill="none"
            stroke="#05060a"
            strokeWidth={neonW}
            opacity={0.55}
          />
        ) : null}
        {/* the customer's logo (beside the text, or the whole sign when there is no text) */}
        <Logo sign={sign} box={L.logo} night={night} lit={lit} />
      </g>
    );
  }

  // lit faces glow; halo: faces go dark, wall behind lights up
  const faceLit = mix(sign.glow, "#ffffff", 0.5);
  const showFaceLit = lit && !haloMode;
  const unlitNight = night && !lit;

  return (
    <g>
      <defs>
        {glyphs}
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tint(sign.fg, 0.1)} />
          <stop
            offset="1"
            stopColor={shade(sign.fg, isLight(sign.fg) ? 0.08 : 0.15)}
          />
        </linearGradient>
        <linearGradient id={`${id}-facelit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(faceLit, "#ffffff", 0.35)} />
          <stop offset="1" stopColor={sign.glow} />
        </linearGradient>
      </defs>

      {/* wall shadow (day) */}
      {!night ? (
        <use
          href={`#${glyphId}`}
          fill="#000"
          opacity={0.26}
          transform={`translate(${dx * 1.4 + standoff * 0.5} ${dy * 1.5 + standoff * 0.9})`}
          filter={`url(#${id}-soft)`}
        />
      ) : null}

      {/* halo on the wall */}
      {lit && haloMode ? (
        <>
          <use
            href={`#${glyphId}`}
            fill={sign.glow}
            stroke={sign.glow}
            strokeWidth={size * 0.07}
            strokeLinejoin="round"
            filter={`url(#${id}-glow2)`}
            opacity={0.85}
          />
          <use
            href={`#${glyphId}`}
            fill={sign.glow}
            stroke={sign.glow}
            strokeWidth={size * 0.04}
            strokeLinejoin="round"
            filter={`url(#${id}-glow1)`}
            opacity={1}
          />
        </>
      ) : null}
      {/* front-lit glow around faces */}
      {showFaceLit ? (
        <use
          href={`#${glyphId}`}
          fill={sign.glow}
          filter={`url(#${id}-glow2)`}
          opacity={0.7}
        />
      ) : null}

      {frontWash && night ? (
        <WashLamps
          w={sign.widthCm}
          h={sign.heightCm}
          glow={sign.glow}
          id={id}
          on={lit}
        />
      ) : null}

      {/* returns (side walls) */}
      {Array.from({ length: steps }, (_, i) => {
        const t = (steps - i) / steps;
        const c = unlitNight
          ? shade(ret, 0.75)
          : mix(ret, "#000000", 0.05 + t * 0.3);
        return (
          <use
            key={i}
            href={`#${glyphId}`}
            fill={
              lit &&
              !haloMode &&
              sign.style === "channel-letters" &&
              luminance(ret) > 0.3
                ? mix(c, sign.glow, 0.25)
                : c
            }
            transform={`translate(${dx * t} ${dy * t})`}
          />
        );
      })}

      {/* face */}
      <use
        href={`#${glyphId}`}
        fill={
          showFaceLit
            ? `url(#${id}-facelit)`
            : lit && haloMode
              ? shade(sign.fg, 0.8)
              : faceDay
        }
        stroke={showFaceLit ? sign.glow : shade(sign.fg, isMetal ? 0.35 : 0.2)}
        strokeWidth={size * (sign.style === "channel-letters" ? 0.014 : 0.006)}
        strokeLinejoin="round"
      />
      {/* halo rim light */}
      {lit && haloMode ? (
        <use
          href={`#${glyphId}`}
          fill="none"
          stroke={sign.glow}
          strokeOpacity={0.45}
          strokeWidth={size * 0.008}
        />
      ) : null}
      {/* front-lit inner hot core */}
      {showFaceLit && !thumb ? (
        <use
          href={`#${glyphId}`}
          fill="#ffffff"
          opacity={0.25}
          filter={`url(#${id}-glow1)`}
        />
      ) : null}
      {unlitNight ? (
        <use
          href={`#${glyphId}`}
          fill="#05060a"
          opacity={frontWash ? 0.25 : 0.62}
        />
      ) : null}
      <Logo sign={sign} box={L.logo} night={night} lit={lit} />
    </g>
  );
}

/* ───────────────────────────── plates: lightbox / panel / parking ───────────────────────────── */

function Plate({ sign, L, night, lit, id }: PartProps) {
  const { widthCm: w, heightCm: h } = sign;
  const k = Math.min(w, h);
  const isBox = sign.style === "lightbox";
  const isParking = sign.style === "parking-sign";
  const depth = isBox ? sign.depthCm : Math.max(0.8, sign.depthCm * 2);
  const { dx, dy } = oblique(depth);
  const r = isParking ? k * 0.045 : isBox ? Math.min(2, k * 0.02) : 0.3;
  const internal = sign.lighting === "internal" && lit;
  const front = sign.lighting === "front";
  const bgLighter = luminance(sign.bg) >= luminance(sign.fg);
  const faceFill = internal
    ? bgLighter
      ? `url(#${id}-litface)`
      : shade(sign.bg, 0.35)
    : `url(#${id}-plate)`;
  const textFill =
    internal && !bgLighter ? mix(sign.glow, "#ffffff", 0.45) : sign.fg;
  const unlitNight = night && !lit;
  const frameC = isBox ? sign.accent : shade(sign.bg, 0.3);

  return (
    <g>
      <defs>
        <linearGradient id={`${id}-plate`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={tint(sign.bg, 0.08)} />
          <stop offset="1" stopColor={shade(sign.bg, 0.1)} />
        </linearGradient>
        <radialGradient id={`${id}-litface`} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0" stopColor={mix(sign.glow, "#ffffff", 0.75)} />
          <stop offset="1" stopColor={mix(sign.glow, "#ffffff", 0.25)} />
        </radialGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.3" stopColor="#ffffff" stopOpacity={0} />
          <stop
            offset="0.42"
            stopColor="#ffffff"
            stopOpacity={isParking ? 0.16 : 0.1}
          />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`${id}-wash`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sign.glow} stopOpacity={0.45} />
          <stop offset="1" stopColor={sign.glow} stopOpacity={0} />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={r} />
        </clipPath>
      </defs>

      {!night ? (
        <rect
          x={-w / 2 + dx * 1.3 + 1}
          y={-h / 2 + dy * 1.3 + 1.5}
          width={w}
          height={h}
          rx={r}
          fill="#000"
          opacity={0.28}
          filter={`url(#${id}-soft)`}
        />
      ) : null}
      {internal ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={r}
          fill={sign.glow}
          filter={`url(#${id}-glow2)`}
          opacity={0.55}
        />
      ) : null}

      {/* oblique return: right + bottom sides */}
      <path
        d={`M${w / 2} ${-h / 2 + r}L${w / 2 + dx} ${-h / 2 + r + dy}V${h / 2 + dy}L${w / 2} ${h / 2}Z`}
        fill={shade(frameC, unlitNight ? 0.8 : 0.35)}
      />
      <path
        d={`M${-w / 2 + r} ${h / 2}H${w / 2}L${w / 2 + dx} ${h / 2 + dy}H${-w / 2 + r + dx}Z`}
        fill={shade(frameC, unlitNight ? 0.85 : 0.55)}
      />

      {/* frame + face */}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={r}
        fill={isBox ? frameC : faceFill}
      />
      {isBox ? (
        <rect
          x={L.face.x}
          y={L.face.y}
          width={L.face.w}
          height={L.face.h}
          rx={r * 0.5}
          fill={faceFill}
        />
      ) : null}

      <g clipPath={`url(#${id}-clip)`}>
        {isParking ? (
          <rect
            x={-w / 2 + k * 0.035}
            y={-h / 2 + k * 0.035}
            width={w - k * 0.07}
            height={h - k * 0.07}
            rx={r * 0.7}
            fill="none"
            stroke={textFill}
            strokeWidth={k * 0.018}
          />
        ) : null}
        <FaceContent sign={sign} L={L} fill={textFill} night={night} lit={lit} />
        {!internal ? (
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            fill={`url(#${id}-sheen)`}
          />
        ) : null}
        {/* panel fixings */}
        {sign.style === "panel"
          ? [-1, 1].flatMap((sx) =>
              [-1, 1].map((sy) => (
                <circle
                  key={`${sx}${sy}`}
                  cx={sx * (w / 2 - k * 0.06)}
                  cy={sy * (h / 2 - k * 0.06)}
                  r={Math.max(0.5, k * 0.012)}
                  fill={`url(#${id}-chrome)`}
                />
              )),
            )
          : null}
        {night && front && lit ? (
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            fill={`url(#${id}-wash)`}
            style={{ mixBlendMode: "screen" }}
          />
        ) : null}
        {unlitNight ? (
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            fill="#05060a"
            opacity={sign.reflective ? 0.5 : 0.66}
          />
        ) : null}
        {night && front && lit ? (
          <rect
            x={-w / 2}
            y={0}
            width={w}
            height={h / 2}
            fill="#05060a"
            opacity={0.18}
          />
        ) : null}
      </g>
      {isBox && !internal ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={r}
          fill="none"
          stroke={tint(frameC, 0.25)}
          strokeWidth={0.4}
          opacity={0.6}
        />
      ) : null}
      {night && front ? (
        <WashLamps w={w} h={h} glow={sign.glow} id={id} on={lit} />
      ) : null}
    </g>
  );
}

/* ───────────────────────────── banner (שמשונית) ───────────────────────────── */

function Banner({ sign, L, night, lit, id, thumb }: PartProps) {
  const { widthCm: w, heightCm: h } = sign;
  const k = Math.min(w, h);
  const inset = Math.max(2, Math.min(4, k * 0.03));
  const gr = Math.max(1, Math.min(2.2, k * 0.018));
  const pitch = 50; // grommet every ~50 cm
  const nx = Math.max(2, Math.round(w / pitch) + 1);
  const ny = Math.max(2, Math.round(h / pitch) + 1);
  const pts: [number, number][] = [];
  for (let i = 0; i < nx; i++) {
    const x = -w / 2 + inset + ((w - 2 * inset) * i) / (nx - 1);
    pts.push([x, -h / 2 + inset], [x, h / 2 - inset]);
  }
  for (let j = 1; j < ny - 1; j++) {
    const y = -h / 2 + inset + ((h - 2 * inset) * j) / (ny - 1);
    pts.push([-w / 2 + inset, y], [w / 2 - inset, y]);
  }
  const unlitNight = night && !lit;
  return (
    <g>
      <defs>
        <pattern
          id={`${id}-weave`}
          width={1.2}
          height={1.2}
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 0.6H1.2M0.6 0V1.2"
            stroke={isLight(sign.bg) ? "#000" : "#fff"}
            strokeWidth={0.12}
            opacity={0.07}
          />
        </pattern>
        <linearGradient id={`${id}-tension`} x1="0" y1="0" x2="1" y2="0">
          {Array.from({ length: 7 }, (_, i) => (
            <stop
              key={i}
              offset={i / 6}
              stopColor={i % 2 ? "#000" : "#fff"}
              stopOpacity={i % 2 ? 0.07 : 0.06}
            />
          ))}
        </linearGradient>
        <linearGradient id={`${id}-wash`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sign.glow} stopOpacity={0.4} />
          <stop offset="1" stopColor={sign.glow} stopOpacity={0} />
        </linearGradient>
      </defs>
      {!night ? (
        <rect
          x={-w / 2 + 0.8}
          y={-h / 2 + 1.4}
          width={w}
          height={h}
          fill="#000"
          opacity={0.22}
          filter={`url(#${id}-soft)`}
        />
      ) : null}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={sign.bg} />
      <FaceContent sign={sign} L={L} fill={sign.fg} night={night} lit={lit} inset={inset * 2.2} />
      {!thumb ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          fill={`url(#${id}-weave)`}
        />
      ) : null}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill={`url(#${id}-tension)`}
      />
      {/* welded hem */}
      <rect
        x={-w / 2 + inset * 0.45}
        y={-h / 2 + inset * 0.45}
        width={w - inset * 0.9}
        height={h - inset * 0.9}
        fill="none"
        stroke={isLight(sign.bg) ? "#000" : "#fff"}
        strokeOpacity={0.12}
        strokeWidth={0.35}
        strokeDasharray="1.4 0.9"
      />
      {sign.grommets
        ? pts.map(([x, y], i) => (
            <g key={i}>
              <circle
                cx={x}
                cy={y}
                r={gr}
                fill={`url(#${id}-chrome)`}
                stroke="#6b6e75"
                strokeWidth={gr * 0.12}
              />
              <circle
                cx={x}
                cy={y}
                r={gr * 0.5}
                fill={night ? "#0b0b0d" : "#3a3a40"}
              />
              {/* cable tie to the fence */}
              <path
                d={`M${x} ${y}l${x < 0 ? -gr * 1.6 : gr * 1.6} ${y < 0 ? -gr * 1.4 : gr * 1.4}`}
                stroke="#111113"
                strokeWidth={gr * 0.35}
                strokeLinecap="round"
              />
            </g>
          ))
        : null}
      {night && sign.lighting === "front" && lit ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          fill={`url(#${id}-wash)`}
          style={{ mixBlendMode: "screen" }}
        />
      ) : null}
      {unlitNight ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          fill="#05060a"
          opacity={0.64}
        />
      ) : null}
      {night && sign.lighting === "front" ? (
        <WashLamps w={w} h={h} glow={sign.glow} id={id} on={lit} />
      ) : null}
    </g>
  );
}

/* ───────────────────────────── glass with standoffs ───────────────────────────── */

function Glass({ sign, L, night, lit, id }: PartProps) {
  const { widthCm: w, heightCm: h } = sign;
  const k = Math.min(w, h);
  const so = sign.standoffCm;
  const sx = so * 0.7;
  const sy = so * 1.1;
  const spR = Math.max(0.9, Math.min(1.6, k * 0.03));
  const spIn = Math.max(spR * 2.2, k * 0.09);
  const unlitNight = night && !lit;
  const edge = "#bfdcd1";
  const textFill = sign.fg;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop
            offset="0"
            stopColor="#ffffff"
            stopOpacity={night ? 0.06 : 0.22}
          />
          <stop
            offset="0.5"
            stopColor="#dff0ea"
            stopOpacity={night ? 0.03 : 0.08}
          />
          <stop
            offset="1"
            stopColor="#ffffff"
            stopOpacity={night ? 0.05 : 0.16}
          />
        </linearGradient>
        <linearGradient id={`${id}-streak`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0} />
          <stop
            offset="0.5"
            stopColor="#fff"
            stopOpacity={night ? 0.08 : 0.38}
          />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <clipPath id={`${id}-gclip`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={0.4} />
        </clipPath>
      </defs>
      {/* shadows cast THROUGH the glass onto the wall — the signature of standoff mounting */}
      {!night ? (
        <g transform={`translate(${sx} ${sy})`} filter={`url(#${id}-soft)`}>
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            fill="#000"
            opacity={0.08}
          />
          {sign.artwork ? null : (
            <TextContent sign={sign} L={L} fill="#000" extra={{ opacity: 0.3 }} />
          )}
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            fill="none"
            stroke="#3c6e5f"
            strokeOpacity={0.25}
            strokeWidth={0.6}
          />
        </g>
      ) : null}
      {lit ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          fill="none"
          stroke={sign.glow}
          strokeWidth={k * 0.05}
          filter={`url(#${id}-glow2)`}
          opacity={0.9}
        />
      ) : null}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={0.4}
        fill={`url(#${id}-glass)`}
      />
      <g clipPath={`url(#${id}-gclip)`}>
        <path
          d={`M${-w * 0.2} ${-h / 2}h${w * 0.16}l${-h * 0.55} ${h}h${-w * 0.16}z`}
          fill={`url(#${id}-streak)`}
        />
        <path
          d={`M${w * 0.12} ${-h / 2}h${w * 0.05}l${-h * 0.55} ${h}h${-w * 0.05}z`}
          fill={`url(#${id}-streak)`}
          opacity={0.6}
        />
      </g>
      <FaceContent sign={sign} L={L} fill={textFill} night={night} lit={lit} />
      {/* polished edge */}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={0.4}
        fill="none"
        stroke={edge}
        strokeWidth={Math.max(0.35, k * 0.008)}
        opacity={night ? 0.4 : 0.95}
      />
      <rect
        x={-w / 2 + 0.6}
        y={-h / 2 + 0.6}
        width={w - 1.2}
        height={h - 1.2}
        fill="none"
        stroke="#fff"
        strokeOpacity={night ? 0.06 : 0.5}
        strokeWidth={0.2}
      />
      {/* standoffs (ספייסרים) */}
      {[-1, 1].flatMap((ix) =>
        [-1, 1].map((iy) => {
          const cx = ix * (w / 2 - spIn);
          const cy = iy * (h / 2 - spIn);
          return (
            <g key={`${ix}${iy}`}>
              {!night ? (
                <circle
                  cx={cx + sx * 0.6}
                  cy={cy + sy * 0.6}
                  r={spR}
                  fill="#000"
                  opacity={0.25}
                  filter={`url(#${id}-soft)`}
                />
              ) : null}
              <circle
                cx={cx}
                cy={cy}
                r={spR}
                fill={`url(#${id}-chrome)`}
                stroke="#5b5e65"
                strokeWidth={spR * 0.08}
              />
              <circle
                cx={cx - spR * 0.25}
                cy={cy - spR * 0.25}
                r={spR * 0.35}
                fill="#fff"
                opacity={night ? 0.15 : 0.7}
              />
            </g>
          );
        }),
      )}
      {unlitNight ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          fill="#05060a"
          opacity={0.35}
        />
      ) : null}
    </g>
  );
}
