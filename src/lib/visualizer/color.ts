/** Tiny colour helpers — pure, deterministic, no deps. */

export type RGB = [number, number, number];

const NAMED: Record<string, string> = {
  white: "#ffffff",
  black: "#000000",
  red: "#c8102e",
  blue: "#0b4ea2",
  green: "#00843d",
  yellow: "#ffd100",
  orange: "#f28c28",
  gold: "#c9a227",
  silver: "#b9bcc2",
  לבן: "#ffffff",
  שחור: "#0a0a0b",
  אדום: "#c8102e",
  כחול: "#0b4ea2",
  ירוק: "#00843d",
  צהוב: "#ffd100",
  כתום: "#f28c28",
  זהב: "#c9a227",
  כסף: "#b9bcc2",
  אפור: "#6b6e75",
  חום: "#6b4423",
  ורוד: "#e0457b",
  סגול: "#5b2a86",
  טורקיז: "#00a3a1",
  "בז׳": "#d8c7a6",
  תכלת: "#5bb4e5",
};

/** Normalise any user colour ("#fff", "fff", "אדום", "rgb(…)") to #rrggbb, or undefined. */
export function normalizeColor(input?: string): string | undefined {
  if (!input) return undefined;
  const s = input.trim().toLowerCase();
  if (NAMED[s]) return NAMED[s];
  const m = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    const h =
      m[1].length === 3
        ? m[1]
            .split("")
            .map((c) => c + c)
            .join("")
        : m[1];
    return `#${h}`;
  }
  const r = s.match(/^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  if (r) return toHex([+r[1], +r[2], +r[3]]);
  return undefined;
}

export function hexToRgb(hex: string): RGB {
  const h = (normalizeColor(hex) ?? "#000000").slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function toHex([r, g, b]: RGB): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Linear mix: t=0 → a, t=1 → b */
export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return toHex([
    A[0] + (B[0] - A[0]) * t,
    A[1] + (B[1] - A[1]) * t,
    A[2] + (B[2] - A[2]) * t,
  ]);
}

export const shade = (c: string, t: number) => mix(c, "#000000", t);
export const tint = (c: string, t: number) => mix(c, "#ffffff", t);

/** WCAG relative luminance 0..1 */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const isLight = (hex: string) => luminance(hex) > 0.45;

/** LED tint per colour temperature (only used for light that is actually emitted). */
export function kelvinTint(k: 3000 | 4000 | 6500): string {
  if (k === 3000) return "#ffc56e";
  if (k === 4000) return "#ffe6c2";
  return "#e3efff";
}

/**
 * Colour of light emitted by a lit face: a white/very light face takes the LED tint,
 * a coloured acrylic face glows in its own (brightened) colour.
 */
export function emittedColor(face: string, k: 3000 | 4000 | 6500): string {
  const [r, g, b] = hexToRgb(face);
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (sat < 40 && luminance(face) > 0.5) return kelvinTint(k);
  if (sat < 40) return mix(kelvinTint(k), face, 0.35);
  return mix(tint(face, 0.18), kelvinTint(k), 0.15);
}
