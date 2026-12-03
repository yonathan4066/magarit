import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import s from "./DimensionedLetter.module.css";

/*
 * שרטוט ייצור של אות תלת־ממד בנויה ("ה") בהטלה אלכסונית, עם קווי מידה דקים.
 * המספרים הם עובדות שכבר מופיעות באתר:
 *   עומק הדופן 6–10 ס״מ — המדריך "מה ההבדל בין סוגי אותיות תלת־ממד"
 *   דופן אלומיניום 0.8–1 מ״מ, חזית פרספקס חלבי 3–5 מ״מ — המפרט לדוגמה בעמוד "החברה"
 * גובה האות אינו מספר: הוא נקבע לפי החזית.
 */

const W = 470;
const H = 300;
/** letter box origin and recession vector (depth drawn up-left) */
const O = { x: 196, y: 100 };
const D = { x: -34, y: -24 };

type P = readonly [number, number];
/** "ה" as two clockwise polygons in a 150 × 160 box: bar + right leg, and the detached left leg */
const GLYPH: P[][] = [
  [
    [0, 0],
    [150, 0],
    [150, 160],
    [112, 160],
    [112, 34],
    [0, 34],
  ],
  [
    [0, 64],
    [34, 64],
    [34, 160],
    [0, 160],
  ],
];

const at = ([x, y]: P, dx = 0, dy = 0): P => [x + O.x + dx, y + O.y + dy];
const pts = (ps: P[]) => ps.map(([x, y]) => `${x},${y}`).join(" ");

/** side walls ("returns") visible from the upper-left: edges whose outward normal points up or left */
function returns(poly: P[]): P[][] {
  const out: P[][] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const nx = q[1] - p[1];
    const ny = -(q[0] - p[0]);
    if (nx < 0 || ny < 0) out.push([at(p), at(q), at(q, D.x, D.y), at(p, D.x, D.y)]);
  });
  return out;
}

const faces = GLYPH.map((g) => g.map((p) => at(p)));
const walls = GLYPH.flatMap(returns);

// depth dimension, aligned with the recession, offset up-right
const len = Math.hypot(D.x, D.y);
const n = { x: -D.y / len, y: D.x / len }; // perpendicular, pointing up-right
const F = at([150, 0]);
const K = at([150, 0], D.x, D.y);
const off = (p: P, k: number): P => [p[0] + n.x * k, p[1] + n.y * k];
const r = (v: number) => Math.round(v * 10) / 10;
const seg = (a: P, b: P) => ({ x1: r(a[0]), y1: r(a[1]), x2: r(b[0]), y2: r(b[1]) });

// height dimension, right of the face
const HX = O.x + 150 + 24;

const pct = (x: number, y: number): CSSProperties => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });

function Label({ x, y, side, i, value, unit, caption }: { x: number; y: number; side: "left" | "right"; i: number; value?: string; unit?: string; caption: string }) {
  return (
    <p className={s.label} data-side={side} style={{ ...pct(x, y), ["--i" as string]: i }}>
      {value ? (
        <span className="block text-[0.95rem] font-bold text-ink">
          <span className="num">{value}</span> {unit}
        </span>
      ) : null}
      <span className={cn("block text-[0.75rem] text-steel", !value && "text-[0.85rem] font-semibold text-ink")}>{caption}</span>
    </p>
  );
}

export function DimensionedLetter({ className }: { className?: string }) {
  const dimDepth = { a: off(F, 18), b: off(K, 18) };
  const mid: P = [(dimDepth.a[0] + dimDepth.b[0]) / 2, (dimDepth.a[1] + dimDepth.b[1]) / 2];
  const depthLabel = off(mid, 12);
  // 45° architectural ticks
  const tick = (p: P): P[] => [
    [p[0] - 4, p[1] + 4],
    [p[0] + 4, p[1] - 4],
  ];

  return (
    <figure className={cn("w-full max-w-[30rem] lg:ms-auto", className)}>
      <div className={s.stage}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} aria-hidden focusable="false">
          {/* returns: brushed-aluminium side walls */}
          <g fill="#d4d6da" stroke="var(--color-ink)" strokeOpacity={0.55} strokeWidth={0.9} strokeLinejoin="round">
            {walls.map((w, i) => (
              <polygon key={i} points={pts(w)} />
            ))}
          </g>
          {/* faces: milky acrylic */}
          <g fill="var(--color-chalk)" stroke="var(--color-ink)" strokeWidth={1.3} strokeLinejoin="round">
            {faces.map((f, i) => (
              <polygon key={i} points={pts(f)} />
            ))}
          </g>

          <g stroke="var(--color-ink)" strokeWidth={0.8} fill="none" strokeLinecap="round">
            {/* depth: extension lines, dimension line, ticks */}
            <line {...seg(off(F, 5), off(F, 24))} pathLength={1} className={s.draw} style={{ ["--i" as string]: 0 }} />
            <line {...seg(off(K, 5), off(K, 24))} pathLength={1} className={s.draw} style={{ ["--i" as string]: 0 }} />
            <line {...seg(dimDepth.a, dimDepth.b)} pathLength={1} className={s.draw} style={{ ["--i" as string]: 1 }} />
            <polyline points={pts(tick(dimDepth.a))} strokeWidth={1.2} pathLength={1} className={s.draw} style={{ ["--i" as string]: 1 }} />
            <polyline points={pts(tick(dimDepth.b))} strokeWidth={1.2} pathLength={1} className={s.draw} style={{ ["--i" as string]: 1 }} />

            {/* height */}
            <line {...seg([O.x + 158, O.y], [HX + 6, O.y])} pathLength={1} className={s.draw} style={{ ["--i" as string]: 1 }} />
            <line {...seg([O.x + 158, O.y + 160], [HX + 6, O.y + 160])} pathLength={1} className={s.draw} style={{ ["--i" as string]: 1 }} />
            <line {...seg([HX, O.y], [HX, O.y + 160])} pathLength={1} className={s.draw} style={{ ["--i" as string]: 2 }} />
            <polyline points={pts(tick([HX, O.y]))} strokeWidth={1.2} pathLength={1} className={s.draw} style={{ ["--i" as string]: 2 }} />
            <polyline points={pts(tick([HX, O.y + 160]))} strokeWidth={1.2} pathLength={1} className={s.draw} style={{ ["--i" as string]: 2 }} />

            {/* leaders: wall (from the top return) and face (from the left leg) */}
            <polyline points={pts([[O.x + 52, O.y - 11], [O.x - 36, O.y - 58], [O.x - 58, O.y - 58]])} pathLength={1} className={s.draw} style={{ ["--i" as string]: 3 }} />
            <polyline points={pts([[O.x + 17, O.y + 138], [O.x - 34, O.y + 178], [O.x - 58, O.y + 178]])} pathLength={1} className={s.draw} style={{ ["--i" as string]: 4 }} />
          </g>
          <circle cx={O.x + 52} cy={O.y - 11} r={2.2} fill="var(--color-ink)" />
          <circle cx={O.x + 17} cy={O.y + 138} r={2.2} fill="var(--color-ink)" />
        </svg>

        <Label x={r(depthLabel[0]) + 2} y={r(depthLabel[1]) - 6} side="right" i={2} value="6–10" unit="ס״מ" caption="עומק הדופן" />
        <Label x={HX + 9} y={O.y + 80} side="right" i={3} caption="גובה האות" />
        <Label x={O.x - 64} y={O.y - 58} side="left" i={4} value="0.8–1" unit="מ״מ" caption="דופן אלומיניום" />
        <Label x={O.x - 64} y={O.y + 178} side="left" i={5} value="3–5" unit="מ״מ" caption="חזית פרספקס חלבי" />
      </div>
      <figcaption className="mt-3 text-[0.75rem] text-steel lg:text-end">המחשה: אות תלת־ממד בנויה, במבט אלכסוני. גובה האות נקבע לפי החזית.</figcaption>
    </figure>
  );
}
