import type { Ref, SVGProps } from "react";
import { decalEnvelope, paneRects } from "@/lib/visualizer/decal";
import type { SceneSpec } from "@/lib/visualizer/types";
import { DecalGlazing } from "./DecalGlass";
import { Backdrop, Figure } from "./scenes";
import { SIGN_FONT, SignBody } from "./SignBody";

export interface SceneSvgProps {
  scene: SceneSpec;
  night: boolean;
  /** unique prefix for defs ids */
  idPrefix: string;
  showDims?: boolean;
  quality?: "full" | "thumb";
  className?: string;
  title?: string;
  /** hide the sign (used for "before") */
  hideSign?: boolean;
  /** enlarge annotation labels on small screens (1 = designed for ~1000px wide stage) */
  labelScale?: number;
  /** extra props on the sign group (drag / keyboard on photos) */
  signProps?: SVGProps<SVGGElement>;
  svgRef?: Ref<SVGSVGElement>;
  /** draw a visible keyboard-focus frame around the sign (WCAG 2.4.7) */
  focusFrame?: boolean;
  /** "slice" crops to fill the box (thumbnails); default keeps the whole scene */
  fit?: "meet" | "slice";
}

/** Scale factor from sign-cm to world units (1 in illustrated scenes; px/cm on a photo). */
export function signScale(scene: SceneSpec): number {
  if (scene.kind !== "photo") return 1;
  return (scene.pxPerCm * scene.camera.width) / 1600;
}

export function SceneSvg({
  scene,
  night,
  idPrefix,
  showDims = true,
  quality = "full",
  className,
  title,
  hideSign,
  labelScale = 1,
  signProps,
  svgRef,
  focusFrame,
  fit = "meet",
}: SceneSvgProps) {
  const c = scene.camera;
  const s = signScale(scene);
  const decal = scene.sign.decal;
  // a window decal group spans all its drawn panes (and the mullions between them)
  const env = decalEnvelope(scene.sign);
  const sw = env.widthCm * s;
  const sh = env.heightCm * s;
  const id = idPrefix.replace(/[^a-zA-Z0-9_-]/g, "");
  const thumb = quality === "thumb";
  const photo = scene.photo;

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`${c.x} ${c.y} ${c.width} ${c.height}`}
      preserveAspectRatio={`xMidYMid ${fit}`}
      className={className}
      role={signProps ? "group" : "img"}
      aria-label={title}
      style={{ display: "block" }}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <radialGradient id={`${id}-vig`} cx="0.5" cy="0.45" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={night ? 0.55 : 0.12} />
        </radialGradient>
        <linearGradient id={`${id}-sun`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff8ea" stopOpacity={0.18} />
          <stop offset="0.6" stopColor="#fff8ea" stopOpacity={0} />
        </linearGradient>
      </defs>

      {photo ? (
        <g>
          <image
            href={photo.url}
            x={0}
            y={0}
            width={photo.width}
            height={photo.height}
            preserveAspectRatio="xMidYMid slice"
          />
          {night ? (
            <>
              <rect
                x={0}
                y={0}
                width={photo.width}
                height={photo.height}
                fill="#0b0e1c"
                opacity={0.74}
                style={{ mixBlendMode: "multiply" }}
              />
              <rect
                x={0}
                y={0}
                width={photo.width}
                height={photo.height}
                fill="#05060a"
                opacity={0.35}
              />
            </>
          ) : null}
        </g>
      ) : (
        <Backdrop scene={scene} night={night} id={`${id}-bd`} thumb={thumb} />
      )}

      {!hideSign ? (
        <g
          {...signProps}
          transform={`translate(${scene.signX} ${scene.signY}) scale(${s})`}
        >
          {decal ? (
            <DecalGlazing
              sign={scene.sign}
              night={night}
              id={`${id}-sg`}
              quality={quality}
              photo={
                photo
                  ? { url: photo.url, width: photo.width, height: photo.height, signX: scene.signX, signY: scene.signY, scale: s }
                  : undefined
              }
              // perforation dots ≈ 1/260 of the view: always visible as a fine screen, never a grey smudge
              dotPitch={(c.width * Math.max(1, labelScale)) / 260 / s}
            />
          ) : (
            <SignBody
              sign={scene.sign}
              night={night}
              id={`${id}-sg`}
              quality={quality}
            />
          )}
        </g>
      ) : null}

      {focusFrame && !hideSign ? (
        <g
          transform={`translate(${scene.signX} ${scene.signY})`}
          pointerEvents="none"
          aria-hidden
        >
          {(() => {
            const u = c.width / 520;
            const pad = u * 6;
            const r = { x: -sw / 2 - pad, y: -sh / 2 - pad, width: sw + pad * 2, height: sh + pad * 2 };
            return (
              <>
                <rect {...r} fill="none" stroke="#0a0a0b" strokeOpacity={0.75} strokeWidth={u * 4} />
                <rect {...r} fill="none" stroke="#ffb547" strokeWidth={u * 2} strokeDasharray={`${u * 6} ${u * 4}`} />
              </>
            );
          })()}
        </g>
      ) : null}

      {!photo
        ? scene.figures.map((f) => (
            <Figure key={`${f.kind}${f.x}`} f={f} night={night} />
          ))
        : null}

      {!photo && !night ? (
        <rect
          x={c.x}
          y={c.y}
          width={c.width}
          height={c.height}
          fill={`url(#${id}-sun)`}
          pointerEvents="none"
        />
      ) : null}
      <rect
        x={c.x}
        y={c.y}
        width={c.width}
        height={c.height}
        fill={`url(#${id}-vig)`}
        pointerEvents="none"
      />

      {showDims && !hideSign && !thumb && decal ? (
        <DecalDims scene={scene} s={s} camW={c.width * labelScale} night={night || !!photo} />
      ) : showDims && !hideSign && !thumb ? (
        <DimensionLines
          x={scene.signX}
          y={scene.signY}
          w={sw}
          h={sh}
          widthCm={scene.sign.widthCm}
          heightCm={scene.sign.heightCm}
          camW={c.width * labelScale}
          night={night || !!photo}
        />
      ) : null}
      {showDims && !thumb && !photo && scene.reference.kind === "door" ? (
        <DoorRef camW={c.width * labelScale} night={night} />
      ) : null}
    </svg>
  );
}

/* ───────────────────────────── dimension lines (brand motif) ───────────────────────────── */

function DimLabel({
  x,
  y,
  text,
  fs,
  night,
}: {
  x: number;
  y: number;
  text: string;
  fs: number;
  night: boolean;
}) {
  const w = fs * (0.62 * text.length + 0.9);
  return (
    <g>
      <rect
        x={x - w / 2}
        y={y - fs * 0.78}
        width={w}
        height={fs * 1.56}
        rx={fs * 0.2}
        fill={night ? "#111113" : "#fbfaf8"}
        stroke={night ? "#3a3a40" : "#d9d7d2"}
        strokeWidth={fs * 0.05}
      />
      <text
        x={x}
        y={y + fs * 0.36}
        fontSize={fs}
        fontFamily={SIGN_FONT}
        fontWeight={600}
        textAnchor="middle"
        direction="rtl"
        fill={night ? "#d9d7d2" : "#1b1b1e"}
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {text}
      </text>
    </g>
  );
}

export function DimensionLines({
  x,
  y,
  w,
  h,
  widthCm,
  heightCm,
  camW,
  night,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  widthCm: number;
  heightCm: number;
  camW: number;
  night: boolean;
}) {
  const fs = camW * 0.0165;
  const gap = fs * 1.5;
  const stroke = night ? "#d9d7d2" : "#1b1b1e";
  const left = x - w / 2;
  const right = x + w / 2;
  const top = y - h / 2;
  const bottom = y + h / 2;
  const dy = top - gap;
  const dx = right + gap;
  const t = fs * 0.4;
  const sw = camW * 0.0011;
  return (
    <g pointerEvents="none" data-dims="">
      <g stroke={stroke} strokeWidth={sw} fill="none" opacity={0.9}>
        {/* extension lines */}
        <path
          d={`M${left} ${top - fs * 0.3}V${dy - t}M${right} ${top - fs * 0.3}V${dy - t}`}
          opacity={0.55}
        />
        <path
          d={`M${right + fs * 0.3} ${top}H${dx + t}M${right + fs * 0.3} ${bottom}H${dx + t}`}
          opacity={0.55}
        />
        {/* dimension lines with architectural ticks */}
        <path d={`M${left} ${dy}H${right}`} />
        <path
          d={`M${left - t} ${dy + t}L${left + t} ${dy - t}M${right - t} ${dy + t}L${right + t} ${dy - t}`}
          strokeWidth={sw * 1.8}
        />
        <path d={`M${dx} ${top}V${bottom}`} />
        <path
          d={`M${dx - t} ${top + t}L${dx + t} ${top - t}M${dx - t} ${bottom + t}L${dx + t} ${bottom - t}`}
          strokeWidth={sw * 1.8}
        />
      </g>
      <DimLabel
        x={x}
        y={dy}
        text={`${Math.round(widthCm)} ס״מ`}
        fs={fs}
        night={night}
      />
      <DimLabel
        x={
          dx +
          fs * 0.35 +
          (fs * (0.62 * `${Math.round(heightCm)} ס״מ`.length + 0.9)) / 2
        }
        y={y}
        text={`${Math.round(heightCm)} ס״מ`}
        fs={fs}
        night={night}
      />
    </g>
  );
}

/**
 * Window decals: the width over every drawn pane (each pane is the ordered size), the height beside the last pane,
 * and the number of panes above the group when there is more than one.
 */
function DecalDims({ scene, s, camW, night }: { scene: SceneSpec; s: number; camW: number; night: boolean }) {
  const sign = scene.sign;
  const d = sign.decal!;
  const panes = paneRects(sign);
  const fs = camW * 0.0165;
  const label = `${Math.round(sign.widthCm)} ס״מ`;
  const labelW = fs * (0.62 * label.length + 0.9);
  // every pane gets its width when the labels fit; otherwise only the last pane does
  const each = panes.length > 1 && sign.widthCm * s >= labelW * 1.25;
  const last = panes[panes.length - 1];
  const world = (r: { x: number; y: number; w: number; h: number }) => ({
    x: scene.signX + (r.x + r.w / 2) * s,
    y: scene.signY + (r.y + r.h / 2) * s,
    w: r.w * s,
    h: r.h * s,
  });
  const lw = world(last);
  const top = scene.signY - (sign.heightCm * s) / 2;
  const count = d.panes > 1 ? `${d.panes} זגוגיות, כל אחת ${Math.round(sign.widthCm)} × ${Math.round(sign.heightCm)} ס״מ` : "";
  const countW = fs * 0.86 * (0.62 * count.length + 0.9);
  return (
    <g pointerEvents="none" data-decal-dims="">
      <DimensionLines x={lw.x} y={lw.y} w={lw.w} h={lw.h} widthCm={sign.widthCm} heightCm={sign.heightCm} camW={camW} night={night} />
      {each
        ? panes.slice(0, -1).map((p, i) => {
            const r = world(p);
            return <WidthDim key={i} x={r.x} w={r.w} top={top} fs={fs} camW={camW} night={night} text={label} />;
          })
        : null}
      {count ? (
        <g>
          <rect
            x={scene.signX - countW / 2}
            y={top - fs * 1.5 - fs * 2.6}
            width={countW}
            height={fs * 1.5}
            rx={fs * 0.75}
            fill={night ? "#1b1b1e" : "#1b1b1e"}
            opacity={0.88}
          />
          <text
            x={scene.signX}
            y={top - fs * 2.6 - fs * 0.42}
            fontSize={fs * 0.86}
            fontFamily={SIGN_FONT}
            fontWeight={600}
            textAnchor="middle"
            direction="rtl"
            fill="#fbfaf8"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {count}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/** a width dimension above one pane (same drawing as DimensionLines' top line) */
function WidthDim({ x, w, top, fs, camW, night, text }: { x: number; w: number; top: number; fs: number; camW: number; night: boolean; text: string }) {
  const gap = fs * 1.5;
  const dy = top - gap;
  const t = fs * 0.4;
  const sw = camW * 0.0011;
  const left = x - w / 2;
  const right = x + w / 2;
  return (
    <g>
      <g stroke={night ? "#d9d7d2" : "#1b1b1e"} strokeWidth={sw} fill="none" opacity={0.9}>
        <path d={`M${left} ${top - fs * 0.3}V${dy - t}M${right} ${top - fs * 0.3}V${dy - t}`} opacity={0.55} />
        <path d={`M${left} ${dy}H${right}`} />
        <path d={`M${left - t} ${dy + t}L${left + t} ${dy - t}M${right - t} ${dy + t}L${right + t} ${dy - t}`} strokeWidth={sw * 1.8} />
      </g>
      <DimLabel x={x} y={dy} text={text} fs={fs} night={night} />
    </g>
  );
}

/** 220 cm door height reference on the storefront */
function DoorRef({ camW, night }: { camW: number; night: boolean }) {
  const fs = camW * 0.012;
  const x = 280;
  const c = night ? "#8b8e95" : "#3a3a40";
  return (
    <g pointerEvents="none" opacity={0.85}>
      <path
        d={`M${x} 0V-220M${x - 5} -220H${x + 5}M${x - 5} 0H${x + 5}`}
        stroke={c}
        strokeWidth={camW * 0.0009}
      />
      <text
        x={x + 8}
        y={-110}
        fontSize={fs}
        fontFamily={SIGN_FONT}
        fill={c}
        direction="rtl"
        textAnchor="end"
        transform={`rotate(-90 ${x + 8} -110)`}
        dx={fs * 3}
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        דלת 220 ס״מ
      </text>
    </g>
  );
}
