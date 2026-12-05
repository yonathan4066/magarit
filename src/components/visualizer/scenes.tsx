import { FRAME_CM, decalEnvelope, decalSillCm } from "@/lib/visualizer/decal";
import { SHOPWINDOW_DOOR } from "@/lib/visualizer/scene";
import type {
  SceneCamera,
  SceneFigure,
  SceneKind,
  SceneSpec,
} from "@/lib/visualizer/types";

/**
 * Original architectural line-art backdrops, drawn in real centimetres
 * (x centred on the façade, y = 0 at ground level, negative = up).
 * Not photos and not depictions of real jobs (DECISIONS D-008).
 */

interface BackdropProps {
  scene: SceneSpec;
  night: boolean;
  id: string;
  thumb?: boolean;
}

type Ext = { x0: number; x1: number; y0: number; y1: number };
const ext = (c: SceneCamera): Ext => ({
  x0: c.x - 20,
  x1: c.x + c.width + 20,
  y0: c.y - 20,
  y1: c.y + c.height + 20,
});

export function Backdrop(props: BackdropProps) {
  const k: Exclude<SceneKind, "photo"> =
    props.scene.kind === "photo" ? "lobby" : props.scene.kind;
  switch (k) {
    case "storefront":
      return <Storefront {...props} />;
    case "fence":
      return <Fence {...props} />;
    case "facade":
      return <Facade {...props} />;
    case "parking-indoor":
      return <ParkingIndoor {...props} />;
    case "parking-outdoor":
      return <ParkingOutdoor {...props} />;
    case "lobby":
      return <Lobby {...props} />;
    case "shopwindow":
      return <Shopwindow {...props} />;
  }
}

/* ───────────────────────────── figures (scale references) ───────────────────────────── */

const PERSON =
  "M0-175c6.2 0 11 5 11 11.4 0 6.6-4.8 11.6-11 11.6s-11-5-11-11.6c0-6.4 4.8-11.4 11-11.4zM-15-149h30c6 0 10 4 11 10l8 52c.6 4-1.6 6.6-5 6.6s-5-2.4-5.6-5.6l-6.4-38v54l3 82c.2 4.4-2.8 7-6.6 7s-6.2-2.6-6.6-6.6l-6.8-74-6.8 74c-.4 4-2.8 6.6-6.6 6.6s-6.8-2.6-6.6-7l3-82v-54l-6.4 38c-.6 3.2-2.4 5.6-5.6 5.6s-5.6-2.6-5-6.6l8-52c1-6 5-10 11-10z";

export function Figure({ f, night }: { f: SceneFigure; night: boolean }) {
  if (f.kind === "person") {
    return (
      <path
        d={PERSON}
        transform={`translate(${f.x} 0) scale(${f.flip ? -1 : 1} 1)`}
        fill={night ? "#060607" : "#2b2b30"}
        opacity={night ? 0.95 : 0.82}
      />
    );
  }
  // side view of a compact car, ~450 × 150 cm
  const body = night ? "#0b0b0d" : "#3a3d44";
  const glass = night ? "#15171c" : "#8d98a3";
  return (
    <g transform={`translate(${f.x} 0) scale(${f.flip ? -1 : 1} 1)`}>
      <path
        d="M-225-34c0-20 8-34 30-38l52-8 60-42c10-7 20-9 34-9h96c16 0 26 4 36 14l40 38 50 8c18 3 26 14 26 30v30c0 6-4 9-10 9h-404c-6 0-10-3-10-9z"
        fill={body}
      />
      <path
        d="M-128-82l50-36c8-5 14-7 24-7h40v43zM-4-82v-43h60c10 0 16 3 22 9l34 34z"
        fill={glass}
        opacity={0.9}
      />
      {[-130, 140].map((x) => (
        <g key={x}>
          <circle cx={x} cy={-30} r={30} fill="#0a0a0b" />
          <circle cx={x} cy={-30} r={15} fill={night ? "#1b1b1e" : "#8b8e95"} />
        </g>
      ))}
      {night ? (
        <ellipse
          cx={220}
          cy={-52}
          rx={6}
          ry={4}
          fill="#ffe6c2"
          opacity={0.65}
        />
      ) : null}
    </g>
  );
}

/* ───────────────────────────── storefront ───────────────────────────── */

function Storefront({ scene, night, id, thumb }: BackdropProps) {
  const e = ext(scene.camera);
  const wall = night ? "#1c1b1e" : "#e6e1d8";
  const frame = night ? "#121214" : "#2f3034";
  const shopL = -340;
  const shopR = 340;
  const head = -305;
  return (
    <g>
      <defs>
        <pattern
          id={`${id}-stone`}
          width={90}
          height={45}
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 44.6H90M45 0V22.5M0 22.5H90M0 22.5V45"
            stroke="#000"
            strokeOpacity={night ? 0.28 : 0.07}
            strokeWidth={0.8}
            fill="none"
          />
        </pattern>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0.3" y2="1">
          {night ? (
            <>
              <stop offset="0" stopColor="#3b2f23" />
              <stop offset="1" stopColor="#17130f" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#c9d1d7" />
              <stop offset="0.6" stopColor="#9aa5ae" />
              <stop offset="1" stopColor="#7f8a93" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-refl`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0} />
          <stop
            offset="0.5"
            stopColor="#fff"
            stopOpacity={night ? 0.04 : 0.28}
          />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`${id}-walk`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#151517" : "#d3cfc7"} />
          <stop offset="1" stopColor={night ? "#0c0c0d" : "#bdb8ae"} />
        </linearGradient>
      </defs>
      {/* façade */}
      <rect x={e.x0} y={e.y0} width={e.x1 - e.x0} height={-e.y0} fill={wall} />
      {!thumb ? (
        <rect
          x={e.x0}
          y={e.y0}
          width={e.x1 - e.x0}
          height={-e.y0}
          fill={`url(#${id}-stone)`}
        />
      ) : null}
      {/* first-floor slab & windows */}
      <rect
        x={e.x0}
        y={-480}
        width={e.x1 - e.x0}
        height={14}
        fill="#000"
        opacity={night ? 0.35 : 0.08}
      />
      {[-750, -450, -150, 150, 450, 750].map((x, i) => (
        <g key={x}>
          <rect x={x - 75} y={-720} width={150} height={170} fill={frame} />
          <rect
            x={x - 69}
            y={-714}
            width={138}
            height={158}
            fill={night ? (i % 3 === 1 ? "#5a4530" : "#101114") : "#8e99a2"}
          />
          <rect
            x={x - 69}
            y={-714}
            width={138}
            height={158}
            fill={`url(#${id}-refl)`}
          />
          <rect
            x={x - 82}
            y={-552}
            width={164}
            height={8}
            fill={night ? "#121214" : "#cfc9bf"}
          />
        </g>
      ))}
      {/* pilasters & window head */}
      <rect
        x={shopL - 45}
        y={head - 20}
        width={45}
        height={325}
        fill="#000"
        opacity={night ? 0.25 : 0.05}
      />
      <rect
        x={shopR}
        y={head - 20}
        width={45}
        height={325}
        fill="#000"
        opacity={night ? 0.25 : 0.05}
      />
      <rect
        x={shopL - 60}
        y={head - 14}
        width={shopR - shopL + 120}
        height={12}
        fill={night ? "#111113" : "#d6d0c6"}
      />
      <rect
        x={shopL - 60}
        y={head - 2}
        width={shopR - shopL + 120}
        height={5}
        fill="#000"
        opacity={night ? 0.4 : 0.12}
      />
      {/* shopfront */}
      <rect
        x={shopL}
        y={head}
        width={shopR - shopL}
        height={-head}
        fill={frame}
      />
      <rect
        x={shopL + 8}
        y={head + 8}
        width={shopR - shopL - 16}
        height={-head - 8}
        fill={`url(#${id}-glass)`}
      />
      {/* interior hints */}
      <g opacity={night ? 0.55 : 0.18} fill={night ? "#120d09" : "#3a3a40"}>
        {[-300, -200, -60].map((x) => (
          <g key={x}>
            <rect x={x} y={-190} width={90} height={190} opacity={0.5} />
            {[-160, -110, -60].map((y) => (
              <rect key={y} x={x + 4} y={y} width={82} height={4} />
            ))}
          </g>
        ))}
      </g>
      {night ? (
        <g>
          <defs>
            <radialGradient id={`${id}-pool`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#ffcf8a" stopOpacity={0.22} />
              <stop offset="1" stopColor="#ffcf8a" stopOpacity={0} />
            </radialGradient>
            <clipPath id={`${id}-shop`}>
              <rect
                x={shopL + 8}
                y={head + 8}
                width={shopR - shopL - 16}
                height={-head - 8}
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${id}-shop)`}>
            {[-230, -10, 210].map((x) => (
              <g key={x}>
                <ellipse
                  cx={x}
                  cy={-290}
                  rx={170}
                  ry={300}
                  fill={`url(#${id}-pool)`}
                />
                <rect
                  x={x - 12}
                  y={-292}
                  width={24}
                  height={4}
                  rx={2}
                  fill="#ffe3b5"
                  opacity={0.8}
                />
              </g>
            ))}
          </g>
          <rect
            x={-332}
            y={-12}
            width={664}
            height={12}
            fill="#ffcf8a"
            opacity={0.06}
          />
        </g>
      ) : null}
      {[-224, 104].map((x) => (
        <rect
          key={x}
          x={x}
          y={head + 8}
          width={6}
          height={-head - 8}
          fill={frame}
        />
      ))}
      <rect
        x={shopL + 8}
        y={-232}
        width={shopR - shopL - 16}
        height={6}
        fill={frame}
      />
      {/* door 100 × 220 cm */}
      <rect x={160} y={-226} width={108} height={226} fill={frame} />
      <rect
        x={166}
        y={-220}
        width={96}
        height={220}
        fill={`url(#${id}-glass)`}
      />
      <rect
        x={176}
        y={-130}
        width={3}
        height={60}
        rx={1.5}
        fill={night ? "#3a3a40" : "#d9d7d2"}
      />
      <rect
        x={shopL + 8}
        y={head + 8}
        width={shopR - shopL - 16}
        height={-head - 8}
        fill={`url(#${id}-refl)`}
        opacity={0.9}
      />
      {/* sidewalk & curb */}
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={e.y1}
        fill={`url(#${id}-walk)`}
      />
      {!thumb
        ? Array.from({ length: Math.ceil((e.x1 - e.x0) / 40) + 1 }, (_, i) => {
            const x = Math.floor(e.x0 / 40) * 40 + i * 40;
            return (
              <path
                key={i}
                d={`M${x} 0l${(x - scene.signX) * 0.12} ${e.y1}`}
                stroke="#000"
                strokeOpacity={night ? 0.3 : 0.06}
                strokeWidth={0.8}
              />
            );
          })
        : null}
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={3}
        fill="#000"
        opacity={night ? 0.5 : 0.12}
      />
      <rect
        x={e.x0}
        y={52}
        width={e.x1 - e.x0}
        height={10}
        fill={night ? "#0f0f11" : "#a9a398"}
      />
    </g>
  );
}

/* ───────────────────────────── display window (window decals) ───────────────────────────── */

/**
 * A shopfront around a display window: stone-clad façade, a lintel over the glazing, a stall riser under it, the
 * entrance door to its left and the pavement. The glazing itself (frame, glass, interior, film) is DecalGlazing,
 * drawn by the sign layer at (signX, signY).
 */
function Shopwindow({ scene, night, id, thumb }: BackdropProps) {
  const e = ext(scene.camera);
  const env = decalEnvelope(scene.sign);
  const H = env.heightCm;
  const sill = decalSillCm(H);
  const gl = scene.signX - env.widthCm / 2 - FRAME_CM;
  const gr = scene.signX + env.widthCm / 2 + FRAME_CM;
  const gt = scene.signY - H / 2 - FRAME_CM;
  const gb = -sill + FRAME_CM; // bottom rail's lower edge
  const door = SHOPWINDOW_DOOR;
  const dr = gl - door.gap;
  const dl = dr - door.w;
  const wall = night ? "#1c1b1e" : "#e4ded3";
  const frame = night ? "#141416" : "#2f3034";
  const cladTop = Math.min(gt - 40, -door.h - 40);
  return (
    <g>
      <defs>
        <pattern id={`${id}-stone`} width={90} height={45} patternUnits="userSpaceOnUse">
          <path
            d="M0 44.6H90M45 0V22.5M0 22.5H90M0 22.5V45"
            stroke="#000"
            strokeOpacity={night ? 0.28 : 0.07}
            strokeWidth={0.8}
            fill="none"
          />
        </pattern>
        <linearGradient id={`${id}-walk`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#151517" : "#d3cfc7"} />
          <stop offset="1" stopColor={night ? "#0c0c0d" : "#bdb8ae"} />
        </linearGradient>
        <linearGradient id={`${id}-dglass`} x1="0" y1="0" x2="0.3" y2="1">
          {night ? (
            <>
              <stop offset="0" stopColor="#6b5034" />
              <stop offset="1" stopColor="#3a2a1b" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#7f8b93" />
              <stop offset="1" stopColor="#4b5359" />
            </>
          )}
        </linearGradient>
        <radialGradient id={`${id}-spill`} cx="0.5" cy="0" r="0.6">
          <stop offset="0" stopColor="#ffcf8a" stopOpacity={0.3} />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${id}-refl`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={night ? 0.04 : 0.22} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
      </defs>
      {/* façade: render above, stone cladding on the shop level */}
      <rect x={e.x0} y={e.y0} width={e.x1 - e.x0} height={-e.y0} fill={wall} />
      {!thumb ? <rect x={e.x0} y={cladTop} width={e.x1 - e.x0} height={-cladTop} fill={`url(#${id}-stone)`} /> : null}
      <rect x={e.x0} y={cladTop - 14} width={e.x1 - e.x0} height={14} fill={night ? "#121214" : "#d3ccc0"} />
      <rect x={e.x0} y={cladTop} width={e.x1 - e.x0} height={4} fill="#000" opacity={night ? 0.4 : 0.1} />
      {/* lintel over the display window */}
      <rect x={gl - 16} y={gt - 16} width={gr - gl + 32} height={16} fill={night ? "#18171a" : "#cfc8bb"} />
      <rect x={gl - 16} y={gt - 2} width={gr - gl + 32} height={2} fill="#000" opacity={night ? 0.5 : 0.14} />
      {/* stall riser under the glazing */}
      {sill > FRAME_CM ? (
        <g>
          <rect x={gl - 6} y={gb} width={gr - gl + 12} height={-gb} fill={night ? "#121113" : "#8f897f"} />
          <rect x={gl - 10} y={gb - 4} width={gr - gl + 20} height={5} fill={night ? "#1d1c1f" : "#d8d2c7"} />
          <rect x={gl - 6} y={gb + 1} width={gr - gl + 12} height={3} fill="#000" opacity={night ? 0.4 : 0.15} />
        </g>
      ) : null}
      {/* entrance door 100 × 225 cm */}
      <rect x={dl - 6} y={-door.h - 6} width={door.w + 12} height={door.h + 6} fill={frame} />
      <rect x={dl} y={-door.h} width={door.w} height={door.h} fill={`url(#${id}-dglass)`} />
      <rect x={dl} y={-door.h} width={door.w} height={door.h} fill={`url(#${id}-refl)`} />
      <rect x={dl} y={-door.h * 0.18} width={door.w} height={door.h * 0.18} fill={frame} opacity={0.9} />
      <rect x={dr - 16} y={-door.h * 0.58} width={3} height={door.h * 0.26} rx={1.5} fill={night ? "#5a5b60" : "#d9d7d2"} />
      {night ? <rect x={dl - 30} y={-4} width={door.w + 60} height={4} fill="#ffcf8a" opacity={0.08} /> : null}
      {/* pavement & curb */}
      <rect x={e.x0} y={0} width={e.x1 - e.x0} height={e.y1} fill={`url(#${id}-walk)`} />
      {!thumb
        ? Array.from({ length: Math.ceil((e.x1 - e.x0) / 40) + 1 }, (_, i) => {
            const x = Math.floor(e.x0 / 40) * 40 + i * 40;
            return (
              <path
                key={i}
                d={`M${x} 0l${(x - scene.signX) * 0.12} ${e.y1}`}
                stroke="#000"
                strokeOpacity={night ? 0.3 : 0.06}
                strokeWidth={0.8}
              />
            );
          })
        : null}
      {night ? (
        <ellipse cx={scene.signX} cy={0} rx={(gr - gl) * 0.62} ry={70} fill={`url(#${id}-spill)`} />
      ) : null}
      <rect x={e.x0} y={0} width={e.x1 - e.x0} height={3} fill="#000" opacity={night ? 0.5 : 0.12} />
      <rect x={e.x0} y={52} width={e.x1 - e.x0} height={10} fill={night ? "#0f0f11" : "#a9a398"} />
    </g>
  );
}

/* ───────────────────────────── construction fence (banner) ───────────────────────────── */

function Fence({ scene, night, id, thumb }: BackdropProps) {
  const e = ext(scene.camera);
  const fh = 240;
  const sheet = night ? "#1d1e21" : "#d7d5cf";
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#07080c" : "#cfdbe3"} />
          <stop offset="1" stopColor={night ? "#17171b" : "#efede7"} />
        </linearGradient>
        <pattern
          id={`${id}-corr`}
          width={7.6}
          height={20}
          patternUnits="userSpaceOnUse"
        >
          <rect
            width={3.8}
            height={20}
            fill="#fff"
            opacity={night ? 0.03 : 0.35}
          />
          <rect
            x={3.8}
            width={3.8}
            height={20}
            fill="#000"
            opacity={night ? 0.2 : 0.06}
          />
        </pattern>
      </defs>
      <rect
        x={e.x0}
        y={e.y0}
        width={e.x1 - e.x0}
        height={-e.y0}
        fill={`url(#${id}-sky)`}
      />
      {/* building under construction behind the fence (line art) */}
      <g
        stroke={night ? "#2a2b30" : "#a9adb2"}
        strokeWidth={4}
        fill="none"
        opacity={night ? 1 : 0.75}
      >
        {[-300, -620, -940, -1260].map((y) => (
          <path key={y} d={`M${scene.signX - 900} ${y}H${scene.signX + 520}`} />
        ))}
        {[-900, -620, -340, -60, 220, 500].map((x) => (
          <path key={x} d={`M${scene.signX + x} -240V-1300`} />
        ))}
      </g>
      {/* crane */}
      <g stroke={night ? "#2c2d33" : "#b4b0a6"} strokeWidth={5} fill="none">
        <path
          d={`M${scene.signX + 700} 0V-1500M${scene.signX + 400} -1440H${scene.signX + 1400}`}
        />
        <path
          d={`M${scene.signX + 700} -1500L${scene.signX + 400} -1440M${scene.signX + 700} -1500L${scene.signX + 1400} -1440`}
          strokeWidth={2.5}
        />
      </g>
      {night ? (
        <circle
          cx={scene.signX + 700}
          cy={-1505}
          r={8}
          fill="#ff4d3a"
          opacity={0.8}
        />
      ) : null}
      {/* fence sheets */}
      <rect x={e.x0} y={-fh} width={e.x1 - e.x0} height={fh} fill={sheet} />
      {!thumb ? (
        <rect
          x={e.x0}
          y={-fh}
          width={e.x1 - e.x0}
          height={fh}
          fill={`url(#${id}-corr)`}
        />
      ) : null}
      {Array.from({ length: Math.ceil((e.x1 - e.x0) / 250) + 1 }, (_, i) => {
        const x = Math.floor(e.x0 / 250) * 250 + i * 250;
        return (
          <rect
            key={i}
            x={x - 3}
            y={-fh - 6}
            width={6}
            height={fh + 6}
            fill={night ? "#101012" : "#8b8e95"}
          />
        );
      })}
      <rect
        x={e.x0}
        y={-fh - 4}
        width={e.x1 - e.x0}
        height={6}
        fill={night ? "#121214" : "#9fa2a8"}
      />
      <rect
        x={e.x0}
        y={-30}
        width={e.x1 - e.x0}
        height={30}
        fill="#000"
        opacity={night ? 0.3 : 0.05}
      />
      {/* ground */}
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={e.y1}
        fill={night ? "#0e0e10" : "#c6bfb2"}
      />
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={4}
        fill="#000"
        opacity={0.15}
      />
    </g>
  );
}

/* ───────────────────────────── building façade (large banners) ───────────────────────────── */

function Facade({ scene, night, id }: BackdropProps) {
  const e = ext(scene.camera);
  const floors = Array.from(
    { length: Math.ceil(-e.y0 / 300) },
    (_, i) => -(i + 1) * 300,
  );
  const cols = Array.from(
    { length: Math.ceil((e.x1 - e.x0) / 260) + 1 },
    (_, i) => Math.floor(e.x0 / 260) * 260 + i * 260,
  );
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-fw`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#141417" : "#ddd8ce"} />
          <stop offset="1" stopColor={night ? "#1d1c20" : "#e7e2d9"} />
        </linearGradient>
      </defs>
      <rect
        x={e.x0}
        y={e.y0}
        width={e.x1 - e.x0}
        height={-e.y0}
        fill={`url(#${id}-fw)`}
      />
      {floors.map((y, fi) => (
        <g key={y}>
          <rect
            x={e.x0}
            y={y - 6}
            width={e.x1 - e.x0}
            height={10}
            fill="#000"
            opacity={night ? 0.35 : 0.07}
          />
          {fi > 0
            ? cols.map((x, ci) => (
                <rect
                  key={x}
                  x={x + 50}
                  y={y + 70}
                  width={150}
                  height={170}
                  fill={
                    night
                      ? (ci + fi) % 4 === 0
                        ? "#4d3b29"
                        : "#0f1013"
                      : "#8e99a2"
                  }
                  stroke={night ? "#0b0b0c" : "#5b5e65"}
                  strokeWidth={5}
                />
              ))
            : null}
        </g>
      ))}
      {/* ground floor shopfronts */}
      {cols.map((x) => (
        <rect
          key={x}
          x={x + 20}
          y={-250}
          width={220}
          height={250}
          fill={night ? "#2a2119" : "#7f8a93"}
          stroke={night ? "#0b0b0c" : "#2f3034"}
          strokeWidth={6}
        />
      ))}
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={e.y1}
        fill={night ? "#0e0e10" : "#c9c4bb"}
      />
    </g>
  );
}

/* ───────────────────────────── underground parking ───────────────────────────── */

function ParkingIndoor({ scene, night, id, thumb }: BackdropProps) {
  const e = ext(scene.camera);
  const ceil = -Math.max(270, -(scene.signY - scene.sign.heightCm / 2) + 30);
  const wall = night ? "#242427" : "#c4c1ba";
  const colXs = [
    scene.signX - scene.sign.widthCm / 2 - 230,
    scene.signX + scene.sign.widthCm / 2 + 230,
  ];
  return (
    <g>
      <defs>
        <pattern
          id={`${id}-form`}
          width={120}
          height={60}
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 59.5H120M119.5 0V60"
            stroke="#000"
            strokeOpacity={night ? 0.3 : 0.08}
            strokeWidth={0.8}
            fill="none"
          />
          <circle
            cx={30}
            cy={30}
            r={1.6}
            fill="#000"
            opacity={night ? 0.4 : 0.15}
          />
          <circle
            cx={90}
            cy={30}
            r={1.6}
            fill="#000"
            opacity={night ? 0.4 : 0.15}
          />
        </pattern>
        <linearGradient id={`${id}-fl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#1a1a1d" : "#8f8c86"} />
          <stop offset="1" stopColor={night ? "#0c0c0d" : "#6f6c66"} />
        </linearGradient>
        <radialGradient id={`${id}-tube`} cx="0.5" cy="0" r="1">
          <stop
            offset="0"
            stopColor="#f3f7ff"
            stopOpacity={night ? 0.07 : 0.28}
          />
          <stop offset="1" stopColor="#f3f7ff" stopOpacity={0} />
        </radialGradient>
        <clipPath id={`${id}-below`}>
          <rect x={e.x0} y={ceil} width={e.x1 - e.x0} height={-ceil} />
        </clipPath>
      </defs>
      <rect x={e.x0} y={e.y0} width={e.x1 - e.x0} height={-e.y0} fill={wall} />
      {!thumb ? (
        <rect
          x={e.x0}
          y={ceil}
          width={e.x1 - e.x0}
          height={-ceil}
          fill={`url(#${id}-form)`}
        />
      ) : null}
      {/* painted dado band */}
      <rect
        x={e.x0}
        y={-100}
        width={e.x1 - e.x0}
        height={100}
        fill={night ? "#1b1b1e" : "#a3a099"}
      />
      <rect
        x={e.x0}
        y={-104}
        width={e.x1 - e.x0}
        height={4}
        fill={night ? "#3a3212" : "#e0b43a"}
      />
      {/* ceiling slab, beam & light fittings */}
      <rect
        x={e.x0}
        y={e.y0}
        width={e.x1 - e.x0}
        height={ceil - e.y0}
        fill={night ? "#101012" : "#9c9992"}
      />
      <rect
        x={e.x0}
        y={ceil - 2}
        width={e.x1 - e.x0}
        height={6}
        fill="#000"
        opacity={night ? 0.4 : 0.12}
      />
      {Array.from({ length: Math.ceil((e.x1 - e.x0) / 360) + 1 }, (_, i) => {
        const x = Math.floor(e.x0 / 360) * 360 + i * 360 + 60;
        return (
          <g key={i}>
            <ellipse
              cx={x + 60}
              cy={ceil}
              rx={240}
              ry={190}
              fill={`url(#${id}-tube)`}
              clipPath={`url(#${id}-below)`}
            />
            <rect
              x={x}
              y={ceil - 2}
              width={120}
              height={8}
              rx={2}
              fill={night ? "#3a3d44" : "#f6f8fb"}
            />
          </g>
        );
      })}
      {/* columns with striped guards */}
      {colXs.map((x) => (
        <g key={x}>
          <rect
            x={x - 30}
            y={ceil}
            width={60}
            height={-ceil}
            fill={night ? "#1d1d20" : "#bab7b0"}
          />
          <rect
            x={x - 30}
            y={ceil}
            width={10}
            height={-ceil}
            fill="#000"
            opacity={0.08}
          />
          {Array.from({ length: 5 }, (_, i) => (
            <rect
              key={i}
              x={x - 30}
              y={-100 + i * 20}
              width={60}
              height={10}
              fill={night ? "#2d2810" : "#e0b43a"}
            />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <rect
              key={i}
              x={x - 30}
              y={-90 + i * 20}
              width={60}
              height={10}
              fill="#1b1b1e"
            />
          ))}
        </g>
      ))}
      {/* floor */}
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={e.y1}
        fill={`url(#${id}-fl)`}
      />
      <rect
        x={e.x0}
        y={22}
        width={e.x1 - e.x0}
        height={6}
        fill={night ? "#3b3416" : "#e8d27a"}
        opacity={0.85}
      />
    </g>
  );
}

/* ───────────────────────────── outdoor parking, pole sign ───────────────────────────── */

function ParkingOutdoor({ scene, night, id }: BackdropProps) {
  const e = ext(scene.camera);
  const signBottom = scene.signY + scene.sign.heightCm / 2;
  const signTop = scene.signY - scene.sign.heightCm / 2;
  const pw = 7.6;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#06070b" : "#c9d7e0"} />
          <stop offset="1" stopColor={night ? "#15161a" : "#eceae4"} />
        </linearGradient>
        <linearGradient id={`${id}-pole`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={night ? "#1b1b1e" : "#7b7e85"} />
          <stop offset="0.4" stopColor={night ? "#3a3a40" : "#e4e6e9"} />
          <stop offset="1" stopColor={night ? "#111113" : "#8b8e95"} />
        </linearGradient>
      </defs>
      <rect
        x={e.x0}
        y={e.y0}
        width={e.x1 - e.x0}
        height={-e.y0}
        fill={`url(#${id}-sky)`}
      />
      {/* low building + hedge behind */}
      <rect
        x={e.x0}
        y={-420}
        width={e.x1 - e.x0}
        height={420}
        fill={night ? "#141417" : "#dcd7cd"}
      />
      {Array.from({ length: Math.ceil((e.x1 - e.x0) / 300) + 1 }, (_, i) => {
        const x = Math.floor(e.x0 / 300) * 300 + i * 300;
        return (
          <rect
            key={i}
            x={x + 60}
            y={-360}
            width={170}
            height={120}
            fill={night ? (i % 3 === 0 ? "#4a3a28" : "#0e0f12") : "#9aa5ae"}
          />
        );
      })}
      <rect
        x={e.x0}
        y={-110}
        width={e.x1 - e.x0}
        height={110}
        rx={30}
        fill={night ? "#0d120e" : "#7d8a6a"}
      />
      {/* asphalt */}
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={e.y1}
        fill={night ? "#0c0c0e" : "#4f4f53"}
      />
      <rect
        x={e.x0}
        y={-6}
        width={e.x1 - e.x0}
        height={12}
        fill={night ? "#18181b" : "#b6b1a7"}
      />
      {/* galvanised pole */}
      <rect
        x={scene.signX - pw / 2}
        y={signTop + 6}
        width={pw}
        height={-signTop - 6}
        fill={`url(#${id}-pole)`}
      />
      <rect
        x={scene.signX - 14}
        y={-4}
        width={28}
        height={6}
        fill={night ? "#111" : "#6b6e75"}
      />
      {[signTop + 12, signBottom - 12].map((y) => (
        <rect
          key={y}
          x={scene.signX - 6}
          y={y - 2.5}
          width={12}
          height={5}
          fill="#3a3a40"
        />
      ))}
    </g>
  );
}

/* ───────────────────────────── interior lobby wall ───────────────────────────── */

function Lobby({ scene, night, id, thumb }: BackdropProps) {
  const e = ext(scene.camera);
  const signTop = scene.signY - scene.sign.heightCm / 2;
  const ceil = Math.min(-300, signTop - 45);
  const deskW = Math.min(420, Math.max(240, scene.sign.widthCm * 0.9));
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-lw`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? "#141416" : "#ebe7e0"} />
          <stop offset="1" stopColor={night ? "#1c1b1e" : "#e2ddd4"} />
        </linearGradient>
        <linearGradient id={`${id}-cove`} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0"
            stopColor="#ffd59a"
            stopOpacity={night ? 0.22 : 0.12}
          />
          <stop offset="1" stopColor="#ffd59a" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect
        x={e.x0}
        y={e.y0}
        width={e.x1 - e.x0}
        height={-e.y0}
        fill={`url(#${id}-lw)`}
      />
      {/* feature wall: vertical slats at the edges */}
      {!thumb
        ? Array.from({ length: Math.ceil((e.x1 - e.x0) / 14) }, (_, i) => {
            const x = Math.floor(e.x0 / 14) * 14 + i * 14;
            if (Math.abs(x - scene.signX) < scene.sign.widthCm / 2 + 120)
              return null;
            return (
              <rect
                key={i}
                x={x}
                y={ceil}
                width={8}
                height={-ceil - 12}
                fill={night ? "#2a2018" : "#b08a62"}
                opacity={night ? 0.9 : 0.55}
              />
            );
          })
        : null}
      <rect
        x={e.x0}
        y={e.y0}
        width={e.x1 - e.x0}
        height={ceil - e.y0}
        fill={night ? "#0f0f11" : "#f4f2ee"}
      />
      <rect
        x={e.x0}
        y={ceil}
        width={e.x1 - e.x0}
        height={90}
        fill={`url(#${id}-cove)`}
      />
      <rect
        x={e.x0}
        y={-12}
        width={e.x1 - e.x0}
        height={12}
        fill={night ? "#0c0c0d" : "#cfc8bc"}
      />
      {/* reception desk 105 cm */}
      <g>
        <rect
          x={scene.signX - deskW / 2}
          y={-105}
          width={deskW}
          height={105}
          fill={night ? "#111113" : "#2a2a2f"}
        />
        <rect
          x={scene.signX - deskW / 2 - 8}
          y={-110}
          width={deskW + 16}
          height={7}
          fill={night ? "#1b1b1e" : "#d9d7d2"}
        />
        <rect
          x={scene.signX - deskW / 2}
          y={-103}
          width={deskW}
          height={4}
          fill="#ffd59a"
          opacity={night ? 0.5 : 0.15}
        />
      </g>
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={e.y1}
        fill={night ? "#0e0e10" : "#cbc3b6"}
      />
      <rect
        x={e.x0}
        y={0}
        width={e.x1 - e.x0}
        height={3}
        fill="#000"
        opacity={0.12}
      />
    </g>
  );
}
