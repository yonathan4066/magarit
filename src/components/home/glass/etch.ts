/**
 * Sandblast mask for the glass: the lettering drawn white-on-black in plate coordinates
 * (texture spans the whole 600 × 300 mm plate, so 1 texel ≈ 0.29 mm at 2048 × 1024).
 * Drawn with the site's own faces (Frank Ruhl Libre for the name, Heebo for the role), right-to-left.
 */

const SERIF = '"Frank Ruhl Libre", "Times New Roman", serif';
const SANS = '"Heebo", "Heebo Fallback", Arial, sans-serif';

/** Resolves once both faces (incl. their Hebrew subsets) are usable by a 2D canvas. */
async function fontsReady(name: string, role: string): Promise<void> {
  try {
    await Promise.all([document.fonts.load(`600 64px ${SERIF}`, name), document.fonts.load(`400 64px ${SANS}`, role)]);
    await document.fonts.ready;
  } catch {
    /* draw with whatever is available — still legible */
  }
}

export async function drawEtchMask(name: string, role: string, width: number): Promise<HTMLCanvasElement> {
  await fontsReady(name, role);
  const w = width;
  const h = width / 2;
  const mm = w / 600; // texels per millimetre
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  if (!ctx) return cv;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fff";
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Name: optically centred slightly above the middle, ~62% of the plate width, capped at 76 mm type.
  let size = 76 * mm;
  ctx.font = `600 ${size}px ${SERIF}`;
  const nw = ctx.measureText(name).width;
  const fit = Math.min(1, (w * 0.62) / Math.max(nw, 1));
  size *= fit;
  ctx.font = `600 ${size}px ${SERIF}`;
  const nameBase = h * 0.5 + 4 * mm;
  ctx.fillText(name, w / 2, nameBase);

  // Hairline rule between name and role (etched 0.9 mm × 56 mm).
  const ruleY = nameBase + 17 * mm;
  ctx.fillRect(w / 2 - 28 * mm, ruleY, 56 * mm, 0.9 * mm);

  // Role: Heebo, tracked out a touch.
  const roleSize = Math.max(19 * mm, size * 0.27);
  ctx.font = `400 ${roleSize}px ${SANS}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(roleSize * 0.06).toFixed(1)}px`;
  ctx.fillText(role, w / 2, ruleY + 12 * mm + roleSize * 0.72);
  return cv;
}
