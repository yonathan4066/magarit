/**
 * Deterministic text metrics for Heebo (weight 800), measured from the self-hosted font
 * (advance widths in em). Lets us fit sign text to real-world dimensions without a DOM.
 */
const W800: Record<string, number> = {
  א: 0.68,
  ב: 0.55,
  ג: 0.45,
  ד: 0.58,
  ה: 0.63,
  ו: 0.33,
  ז: 0.4,
  ח: 0.64,
  ט: 0.64,
  י: 0.35,
  כ: 0.56,
  ל: 0.55,
  מ: 0.67,
  נ: 0.41,
  ס: 0.65,
  ע: 0.64,
  פ: 0.67,
  צ: 0.6,
  ק: 0.66,
  ר: 0.5,
  ש: 0.88,
  ת: 0.65,
  ם: 0.66,
  ן: 0.33,
  ץ: 0.59,
  ף: 0.63,
  ך: 0.53,
  " ": 0.25,
  "0": 0.58,
  "1": 0.58,
  "2": 0.58,
  "3": 0.58,
  "4": 0.58,
  "5": 0.58,
  "6": 0.58,
  "7": 0.58,
  "8": 0.58,
  "9": 0.58,
  a: 0.53,
  b: 0.56,
  c: 0.52,
  d: 0.56,
  e: 0.54,
  f: 0.36,
  g: 0.57,
  h: 0.56,
  i: 0.27,
  j: 0.29,
  k: 0.54,
  l: 0.27,
  m: 0.86,
  n: 0.56,
  o: 0.56,
  p: 0.56,
  q: 0.56,
  r: 0.37,
  s: 0.51,
  t: 0.34,
  u: 0.56,
  v: 0.51,
  w: 0.73,
  x: 0.51,
  y: 0.51,
  z: 0.51,
  A: 0.68,
  B: 0.64,
  C: 0.66,
  D: 0.65,
  E: 0.56,
  F: 0.55,
  G: 0.68,
  H: 0.7,
  I: 0.3,
  J: 0.56,
  K: 0.64,
  L: 0.54,
  M: 0.88,
  N: 0.7,
  O: 0.69,
  P: 0.65,
  Q: 0.69,
  R: 0.65,
  S: 0.62,
  T: 0.63,
  U: 0.66,
  V: 0.66,
  W: 0.87,
  X: 0.64,
  Y: 0.63,
  Z: 0.61,
  "״": 0.48,
  "׳": 0.24,
  '"': 0.32,
  "'": 0.16,
  "-": 0.43,
  ".": 0.3,
  ",": 0.26,
  "!": 0.28,
  "?": 0.51,
  "&": 0.67,
};

/** Hebrew letter body height ≈ 0.6em; lamed rises to 0.75em; final letters & ק descend ≈ 0.2em */
export const BODY_EM = 0.6;
const ASCENDERS = /[ל]/;
const LATIN_CAPS_OR_DIGITS = /[A-Z0-9bdfhklt]/;
const DESCENDERS = /[קךןףץgjpqy]/;

export function textWidthEm(text: string, weight = 800): number {
  let w = 0;
  for (const ch of text) w += W800[ch] ?? 0.6;
  // lighter weights are ~4% narrower in Heebo
  return weight >= 700 ? w : w * 0.96;
}

/** Vertical extent of the inked text in em: [above baseline, below baseline] */
export function textExtentEm(text: string): [number, number] {
  const up = ASCENDERS.test(text)
    ? 0.75
    : LATIN_CAPS_OR_DIGITS.test(text)
      ? 0.73
      : BODY_EM;
  const down = DESCENDERS.test(text) ? 0.2 : 0;
  return [up, down];
}

/**
 * Largest font size (in the same unit as maxW/maxH) so that `text` fits the box.
 * Returns also the baseline offset from the box's vertical centre.
 */
export function fitText(
  text: string,
  maxW: number,
  maxH: number,
  weight = 800,
): { size: number; baseline: number; width: number } {
  const t = text.trim() || "·";
  const wEm = Math.max(textWidthEm(t, weight), 0.3);
  const [up, down] = textExtentEm(t);
  const size = Math.max(0, Math.min(maxW / wEm, maxH / (up + down)));
  // centre the inked box: baseline sits (up - down)/2 below centre
  const baseline = (size * (up - down)) / 2;
  return { size, baseline, width: wEm * size };
}
