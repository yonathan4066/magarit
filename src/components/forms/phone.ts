/** Israeli phone validation — shared by client forms and the server (lead-rules). Pure. */

/** Normalize an Israeli phone number to E.164 (+972…). Returns null when invalid. */
export function normalizeIsraeliPhone(input: string): string | null {
  if (typeof input !== "string") return null;
  let s = input.replace(/[\s\-().‎‏‪-‮]/g, "");
  if (!/^\+?\d+$/.test(s)) return null;
  if (s.startsWith("+972")) s = "0" + s.slice(4);
  else if (s.startsWith("972")) s = "0" + s.slice(3);
  if (s.startsWith("00")) return null;
  if (/^1[78]00\d{6}$/.test(s)) return "+972" + s; // 1-700 / 1-800
  // mobile 05X-XXXXXXX · VoIP 07[2-9]-XXXXXXX · landline 0[2,3,4,8,9]-XXXXXXX
  if (/^0(?:5\d{8}|7[2-9]\d{7}|[2-489]\d{7})$/.test(s)) return "+972" + s.slice(1);
  return null;
}

/** Human display: +972505365460 → 050-5365460 */
export function displayIsraeliPhone(e164: string): string {
  if (!e164.startsWith("+972")) return e164;
  const rest = e164.slice(4);
  if (/^1[78]00/.test(rest)) return `${rest.slice(0, 1)}-${rest.slice(1, 4)}-${rest.slice(4)}`;
  const n = "0" + rest;
  return n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3)}` : `${n.slice(0, 2)}-${n.slice(2)}`;
}

export const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
