import { getUpload } from "@/lib/server/uploads";
import { TYPE_INFO } from "@/lib/server/sniff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/uploads/:id — capability URL (unguessable id). Served with the type detected at upload time
 * (never the client-declared one), nosniff, and a sandboxing CSP for SVG.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const found = await getUpload(id);
  if (!found) return new Response("לא נמצא", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const { record, data } = found;
  const group = TYPE_INFO[record.type].group;
  // SVG = attachment: <img> rendering is unaffected, but direct navigation downloads instead of rendering
  // (defence in depth on top of upload-time script stripping, since next.config's global CSP header wins over ours).
  const inline = group === "raster" || group === "audio";
  const asciiName = record.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const headers: Record<string, string> = {
    "Content-Type": record.mime,
    "Content-Length": String(data.byteLength),
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(record.name)}`,
    // private: may contain customer data → no shared caches. 1 h (not a year): a deleted project's files must not
    // linger in browser caches for long.
    "Cache-Control": "private, max-age=3600",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
  };
  if (record.type === "svg") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox";
  else if (group !== "raster" && group !== "audio") headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; sandbox";
  else headers["Content-Security-Policy"] = "frame-ancestors 'none'";
  return new Response(new Uint8Array(data), { status: 200, headers });
}
