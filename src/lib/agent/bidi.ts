/**
 * Bidi helpers for engine OUTPUT text (review round 2, M5).
 *
 * In an RTL paragraph "400×80" renders as "80×400": "×" and "–" are neutral characters, so the two numbers are laid out
 * right-to-left. Wrapping the numeric run in a Unicode LTR isolate (LRI U+2066 … PDI U+2069) keeps width first, the same
 * way the UI's `dimText()` / `isoLtr()` do. Units stay OUTSIDE the isolate so they keep reading after the number.
 *
 * Only the engine's own strings (message text, block titles / labels / bodies) are isolated — never spec values or
 * patches: those reach the lead API, which rejects bidi controls.
 */

export const LRI = "\u2066";
export const PDI = "\u2069";

/** "400 × 80" → LRI + "400 × 80" + PDI */
export function isoLtr(s: string): string {
  return `${LRI}${s}${PDI}`;
}

/**
 * An LTR isolate the engine emits around numbers: digits, spaces, decimal separators, "×" and range dashes only.
 * It cannot reorder letters (no spoofing), so the S7 stripping of chat text keeps it (schema `chatText()`).
 */
export const NUMERIC_ISOLATE_SRC = "\\u2066[0-9 .,\\u00d7\\u2013\\u2014-]+\\u2069";

/** an existing isolate segment of any content (left untouched) */
const ANY_ISOLATE = /[\u2066-\u2068][^\u2066-\u2069]*\u2069/g;
/** two or more numbers joined by "×" (dimensions) or an en/em dash (ranges): "400×80", "2.5–4", "1 × 2 × 3" */
const NUMBER_RUN = /\d+(?:[.,]\d+)?(?:\s*[×✕–—]\s*\d+(?:[.,]\d+)?)+/g;

/** Wrap every "W×H" / "a–b" number run that is not already isolated. Idempotent. */
export function isolateNumberRuns(text: string): string {
  if (!text || !/[×✕–—]/.test(text)) return text;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(ANY_ISOLATE)) {
    out += text.slice(last, m.index).replace(NUMBER_RUN, isoLtr) + m[0];
    last = (m.index ?? 0) + m[0].length;
  }
  return out + text.slice(last).replace(NUMBER_RUN, isoLtr);
}
