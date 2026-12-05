/**
 * Extract brand signals from a page's HTML (title, description, theme-color, logo/og:image candidates, top colours).
 * Regex-based, bounded, pure. Raw HTML is never returned to the client.
 */

export interface BrandScan {
  url: string;
  host: string;
  title?: string;
  siteName?: string;
  description?: string;
  themeColor?: string;
  ogImage?: string;
  logoCandidates: string[];
  colors: { hex: string; count: number }[];
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      }
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  return out;
}

function absUrl(href: string | undefined, base: string): string | undefined {
  if (!href) return undefined;
  try {
    const u = new URL(decode(href), base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 500) : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeHex(c: string): string | null {
  let h = c.trim().toLowerCase();
  if (!/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(h)) return null;
  if (h.length === 4 || h.length === 5) h = "#" + h.slice(1, 4).split("").map((x) => x + x).join("");
  return h.slice(0, 7);
}

function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

/** near-white / near-black / grey get lower weight (they're rarely the "brand" colour). */
function chroma(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return Math.max(r, g, b) - Math.min(r, g, b);
}

export function extractBrand(html: string, finalUrl: string): BrandScan {
  const head = html.slice(0, 600_000);
  const url = new URL(finalUrl);
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const meta = (key: string) => {
    const m = metas.find((a) => (a.name || a.property || "").toLowerCase() === key);
    return m?.content ? decode(m.content).slice(0, 300) : undefined;
  };
  const titleMatch = /<title[^>]*>([\s\S]{0,500}?)<\/title>/i.exec(head);
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const icons = links
    .filter((l) => /(^|\s)(apple-touch-icon|icon|mask-icon|shortcut icon)(\s|$)/i.test(l.rel || ""))
    .sort((a, b) => (/apple-touch-icon/i.test(b.rel || "") ? 1 : 0) - (/apple-touch-icon/i.test(a.rel || "") ? 1 : 0))
    .map((l) => absUrl(l.href, finalUrl))
    .filter(Boolean) as string[];
  const logoImgs = [...head.matchAll(/<img\b[^>]*>/gi)]
    .map((m) => attrs(m[0]))
    .filter((a) => /logo/i.test(`${a.src || ""} ${a.alt || ""} ${a.class || ""} ${a.id || ""}`))
    .map((a) => absUrl(a.src, finalUrl))
    .filter(Boolean) as string[];
  const ogImage = absUrl(meta("og:image"), finalUrl);

  // colours: theme-color + inline <style> + style="" attributes
  const counts = new Map<string, number>();
  const bump = (hex: string | null, w = 1) => hex && counts.set(hex, (counts.get(hex) ?? 0) + w);
  const theme = normalizeHex(meta("theme-color") || "");
  bump(theme, 5);
  const cssText = [...head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n") + "\n" + [...head.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((m) => m[1]).join("\n");
  for (const m of cssText.slice(0, 400_000).matchAll(/#[0-9a-fA-F]{3,8}\b/g)) bump(normalizeHex(m[0]));
  for (const m of cssText.slice(0, 400_000).matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/g)) bump(rgbToHex(+m[1], +m[2], +m[3]));
  const colors = [...counts.entries()]
    .map(([hex, count]) => ({ hex, count, w: count * (chroma(hex) > 24 ? 3 : 1) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, 8)
    .map(({ hex, count }) => ({ hex, count }));

  return {
    url: url.toString().slice(0, 500),
    host: url.host,
    title: titleMatch ? decode(titleMatch[1]).slice(0, 200) || undefined : undefined,
    siteName: meta("og:site_name"),
    description: meta("description") || meta("og:description"),
    themeColor: theme ?? undefined,
    ogImage,
    logoCandidates: [...new Set([...logoImgs, ...icons, ...(ogImage ? [ogImage] : [])])].slice(0, 6),
    colors,
  };
}
