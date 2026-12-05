/**
 * Browser-only PNG export of a rendered scene SVG:
 * clone → inline images & the Heebo font as data URLs → stamp the honesty label →
 * serialise → <img> → <canvas> → PNG data URL. No network beyond same-origin assets.
 */

const FONT_URLS = [
  "/fonts/heebo-hebrew-wght-normal.woff2",
  "/fonts/heebo-latin-wght-normal.woff2",
];
let fontCss: Promise<string> | null = null;

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

async function toDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url} → ${res.status}`);
  return blobToDataUrl(await res.blob());
}

function loadFontCss(): Promise<string> {
  if (!fontCss) {
    fontCss = Promise.all(
      FONT_URLS.map((u) => toDataUrl(u).catch(() => "")),
    ).then((urls) =>
      urls
        .filter(Boolean)
        .map(
          (u) =>
            `@font-face{font-family:"Heebo";src:url(${u.replace(/^data:[^;]*;/, "data:font/woff2;")}) format("woff2");font-weight:100 900;font-style:normal;}`,
        )
        .join(""),
    );
  }
  return fontCss;
}

export interface ExportOptions {
  width?: number;
  /** honesty stamp drawn on the image */
  stamp?: string;
  background?: string;
}

export async function exportSvgToPng(
  svg: SVGSVGElement,
  opts: ExportOptions = {},
): Promise<string> {
  const width = opts.width ?? 1600;
  const vb = svg.viewBox.baseVal;
  const height = Math.round((width * vb.height) / vb.width);
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const NS = "http://www.w3.org/2000/svg";
  clone.setAttribute("xmlns", NS);
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.removeAttribute("class");
  clone.removeAttribute("style");

  // inline every external image (customer photo, logo)
  const images = Array.from(clone.querySelectorAll("image"));
  await Promise.all(
    images.map(async (img) => {
      const href = img.getAttribute("href") ?? img.getAttribute("xlink:href");
      if (!href) return;
      try {
        img.setAttribute("href", await toDataUrl(href));
      } catch {
        img.remove();
      }
    }),
  );

  // embed the font so Hebrew renders with Heebo inside the isolated SVG image
  const css = await loadFontCss();
  const style = document.createElementNS(NS, "style");
  style.textContent = css;
  clone.insertBefore(style, clone.firstChild);

  if (opts.stamp) {
    const fs = vb.width * 0.014;
    const g = document.createElementNS(NS, "g");
    const pad = fs * 0.7;
    const textW = fs * 0.47 * opts.stamp.length;
    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("x", String(vb.x + vb.width - textW - pad * 3));
    rect.setAttribute("y", String(vb.y + vb.height - fs * 2.6));
    rect.setAttribute("width", String(textW + pad * 2));
    rect.setAttribute("height", String(fs * 1.9));
    rect.setAttribute("rx", String(fs * 0.3));
    rect.setAttribute("fill", "#0a0a0b");
    rect.setAttribute("fill-opacity", "0.72");
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", String(vb.x + vb.width - pad * 2));
    t.setAttribute("y", String(vb.y + vb.height - fs * 1.3));
    t.setAttribute("font-size", String(fs));
    t.setAttribute("font-family", "Heebo, Arial, sans-serif");
    t.setAttribute("font-weight", "500");
    t.setAttribute("fill", "#f4f2ee");
    t.setAttribute("direction", "rtl");
    t.setAttribute("text-anchor", "start");
    t.textContent = opts.stamp;
    g.append(rect, t);
    clone.appendChild(g);
  }

  const xml = new XMLSerializer().serializeToString(clone);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  // Embedded web fonts inside an SVG image load asynchronously: give the image a moment
  // to re-layout with Heebo before rasterising (otherwise text can be invisible).
  await new Promise((r) => setTimeout(r, 350));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.fillStyle = opts.background ?? "#0a0a0b";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
