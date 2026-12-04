import type { DecalType } from "@/lib/agent/types";
import { fitText } from "./text";
import type { SignRender } from "./types";

/**
 * Window decals (מדבקות לחלון ראווה) — pure geometry shared by the scene builder and the SVG renderer.
 * A decal project's widthCm × heightCm is ONE pane; `quantity` identical panes stand side by side.
 * Sign-local coordinates: cm, the centre of the glazing group at (0, 0).
 */

/** aluminium mullion between two panes of a shopfront */
export const MULLION_CM = 8;
/** outer frame around the glazing (illustrated scene only) */
export const FRAME_CM = 10;
/** more panes than this are drawn as this many — each pane stays legible; the note says how many were ordered */
export const MAX_DRAWN_PANES = 4;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DecalSign = Pick<SignRender, "widthCm" | "heightCm" | "decal">;

/** The drawn group: all drawn panes and the mullions between them (a plain sign: the sign itself). */
export function decalEnvelope(sign: DecalSign): { widthCm: number; heightCm: number } {
  const d = sign.decal;
  if (!d) return { widthCm: sign.widthCm, heightCm: sign.heightCm };
  const n = Math.max(1, d.drawnPanes);
  return { widthCm: n * sign.widthCm + (n - 1) * d.mullionCm, heightCm: sign.heightCm };
}

/** Pane rectangles in sign-local cm, left to right. */
export function paneRects(sign: DecalSign): Rect[] {
  const d = sign.decal;
  const { widthCm: gw } = decalEnvelope(sign);
  const n = d ? Math.max(1, d.drawnPanes) : 1;
  const gap = d?.mullionCm ?? 0;
  const out: Rect[] = [];
  for (let i = 0; i < n; i++) out.push({ x: -gw / 2 + i * (sign.widthCm + gap), y: -sign.heightCm / 2, w: sign.widthCm, h: sign.heightCm });
  return out;
}

/** Height of the glass's lower edge above the pavement in the illustrated shopfront (a typical display window). */
export function decalSillCm(heightCm: number): number {
  return Math.round(Math.min(90, Math.max(10, 250 - heightCm)));
}

export interface DecalLayout {
  /** text centre x / baseline y, pane-local (pane centre = 0,0) */
  text?: { x: number; y: number; size: number; width: number };
  logo?: Rect;
  /** approximate height of a Hebrew letter body in cm (what the customer sees on the glass) */
  letterHeightCm: number;
}

/**
 * Where the text / logo sits on ONE pane. Cut lettering sits around eye level (upper-middle of the glass); frosted
 * lettering is cut out of the middle of the film; a generated print graphic carries a large title in its upper half.
 */
export function decalLayout(
  type: DecalType,
  paneW: number,
  paneH: number,
  text: string,
  logo?: { aspect?: number; only?: boolean },
): DecalLayout {
  const top = -paneH / 2;
  const left = -paneW / 2;
  const t = text.trim();
  const fitLogo = (area: Rect, ar = 1): Rect => {
    const a = Math.min(8, Math.max(0.2, Number.isFinite(ar) && ar > 0 ? ar : 1));
    let w = area.w;
    let h = w / a;
    if (h > area.h) {
      h = area.h;
      w = h * a;
    }
    return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
  };
  const ratios: Record<DecalType, { w: number; h: number; cy: number; cap: number }> = {
    "cut-vinyl": { w: 0.8, h: 0.2, cy: 0.4, cap: 60 },
    frosted: { w: 0.72, h: 0.16, cy: 0.45, cap: 45 },
    "full-print": { w: 0.78, h: 0.2, cy: 0.36, cap: 70 },
    perforated: { w: 0.78, h: 0.2, cy: 0.36, cap: 70 },
  };
  const r = ratios[type];
  const out: DecalLayout = { letterHeightCm: 0 };
  if (logo?.only || (!t && logo)) {
    out.logo = fitLogo({ x: left + paneW * 0.19, y: top + paneH * 0.18, w: paneW * 0.62, h: paneH * 0.42 }, logo?.aspect);
    return out;
  }
  let textCy = top + paneH * r.cy;
  if (logo) {
    out.logo = fitLogo({ x: left + paneW * 0.3, y: top + paneH * (r.cy - 0.24), w: paneW * 0.4, h: paneH * 0.17 }, logo.aspect);
    textCy = top + paneH * (r.cy + 0.04);
  }
  if (t) {
    const f = fitText(t, paneW * r.w, Math.min(paneH * r.h, r.cap));
    out.text = { x: 0, y: textCy + f.baseline, size: f.size, width: f.width };
    out.letterHeightCm = +(f.size * 0.6).toFixed(1);
  }
  return out;
}
