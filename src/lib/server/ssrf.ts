/**
 * SSRF-safe outbound fetch for /api/brand-scan.
 *  - http/https only, ports 80/443 only, no credentials in URL
 *  - every DNS answer is checked AT CONNECT TIME (custom `lookup`) → no DNS-rebinding TOCTOU window
 *  - private / loopback / link-local / CGNAT / metadata / multicast / reserved ranges blocked (IPv4 + IPv6, incl. mapped/NAT64/6to4)
 *  - manual redirects (max 3), each hop re-validated
 *  - 5s total timeout, 1MB body cap, identity encoding only (no decompression bombs), text/html only
 */
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

/* ─────────────── IP classification (pure) ─────────────── */

function v4ToInt(ip: string): number | null {
  const p = ip.split(".");
  if (p.length !== 4) return null;
  let n = 0;
  for (const x of p) {
    if (!/^\d{1,3}$/.test(x)) return null;
    const v = Number(x);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n >>> 0;
}

const V4_BLOCKS: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local + cloud metadata (169.254.169.254)
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

export function isBlockedIPv4(ip: string): boolean {
  const n = v4ToInt(ip);
  if (n === null) return true;
  return V4_BLOCKS.some(([base, bits]) => {
    const b = v4ToInt(base)!;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (n & mask) === (b & mask);
  });
}

/** Expand an IPv6 string to 8 hextets (handles ::, embedded IPv4, zone ids). null if invalid. */
export function expandIPv6(ip: string): number[] | null {
  let s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  let tail: number[] = [];
  const lastColon = s.lastIndexOf(":");
  const maybeV4 = s.slice(lastColon + 1);
  if (maybeV4.includes(".")) {
    const n = v4ToInt(maybeV4);
    if (n === null) return null;
    tail = [n >>> 16, n & 0xffff];
    s = s.slice(0, lastColon + 1) + "0:0"; // placeholder, replaced below
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string) => (part ? part.split(":").map((h) => (/^[0-9a-f]{1,4}$/.test(h) ? parseInt(h, 16) : NaN)) : []);
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  if ([...head, ...rest].some((x) => Number.isNaN(x))) return null;
  let full: number[];
  if (halves.length === 2) {
    const fill = 8 - head.length - rest.length;
    if (fill < 0) return null;
    full = [...head, ...Array(fill).fill(0), ...rest];
  } else full = head;
  if (full.length !== 8) return null;
  if (tail.length) full.splice(6, 2, ...tail);
  return full;
}

export function isBlockedIPv6(ip: string): boolean {
  const h = expandIPv6(ip);
  if (!h) return true;
  const v4 = (a: number, b: number) => `${a >>> 8}.${a & 255}.${b >>> 8}.${b & 255}`;
  if (h.every((x) => x === 0)) return true; // ::
  if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return true; // ::1
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) return isBlockedIPv4(v4(h[6], h[7])); // ::ffff:a.b.c.d mapped
  if (h.slice(0, 6).every((x) => x === 0)) return true; // ::a.b.c.d (deprecated compat)
  if (h[0] === 0x64 && h[1] === 0xff9b) return isBlockedIPv4(v4(h[6], h[7])); // NAT64
  if (h[0] === 0x2002) return isBlockedIPv4(v4(h[1], h[2])); // 6to4
  if (h[0] === 0x2001 && h[1] === 0x0000) return true; // Teredo
  if (h[0] === 0x2001 && h[1] === 0x0db8) return true; // documentation
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true; // discard
  if ((h[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA (incl. fd00:ec2::254 metadata)
  if ((h[0] & 0xffc0) === 0xfe80) return true; // link-local
  if ((h[0] & 0xffc0) === 0xfec0) return true; // site-local (deprecated)
  if ((h[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const fam = net.isIP(ip.replace(/^\[|\]$/g, "").split("%")[0]);
  if (fam === 4) return isBlockedIPv4(ip);
  if (fam === 6) return isBlockedIPv6(ip);
  return true;
}

const BLOCKED_HOSTNAMES = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa)$|^metadata(\.|$)|^metadata\.google\.internal$/i;

export type UrlCheck = { ok: true; url: URL } | { ok: false; error: string };

/** Static URL validation (before DNS). */
export function checkUrl(raw: string): UrlCheck {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return { ok: false, error: "כתובת אתר לא תקינה" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, error: "נתמכות רק כתובות http/https" };
  if (url.username || url.password) return { ok: false, error: "כתובת עם פרטי התחברות אינה נתמכת" };
  if (url.port && url.port !== "80" && url.port !== "443") return { ok: false, error: "פורט לא נתמך" };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host || host.length > 253) return { ok: false, error: "כתובת אתר לא תקינה" };
  if (net.isIP(host)) {
    if (isBlockedIp(host)) return { ok: false, error: "כתובת חסומה" };
  } else {
    if (!host.includes(".") || BLOCKED_HOSTNAMES.test(host)) return { ok: false, error: "כתובת חסומה" };
    // decimal / hex / octal IPv4 spellings (e.g. http://2130706433, http://0x7f.1) — reject outright
    if (/^[0-9.]+$/.test(host) || /^0x[0-9a-f]+(\.|$)/i.test(host)) return { ok: false, error: "כתובת חסומה" };
  }
  return { ok: true, url };
}

/* ─────────────── guarded fetch ─────────────── */

type LookupCb = (err: NodeJS.ErrnoException | null, address?: string | dns.LookupAddress[], family?: number) => void;

function guardedLookup(hostname: string, options: dns.LookupOptions, cb: LookupCb) {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isBlockedIp(a.address))) {
      const e: NodeJS.ErrnoException = new Error("blocked-address");
      e.code = "EBLOCKED";
      return cb(e);
    }
    if (options.all) return cb(null, addrs);
    return cb(null, addrs[0].address, addrs[0].family);
  });
}

export type SafeFetchResult = { ok: true; finalUrl: string; html: string } | { ok: false; error: string; code: "blocked" | "timeout" | "unreachable" | "not-html" | "too-large" | "http-error" | "too-many-redirects" | "invalid" };

export async function safeFetchHtml(raw: string, opts: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number } = {}): Promise<SafeFetchResult> {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const maxBytes = opts.maxBytes ?? 1_000_000;
  const maxRedirects = opts.maxRedirects ?? 3;
  const deadline = Date.now() + timeoutMs;
  let current = checkUrl(raw);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!current.ok) return { ok: false, error: current.error, code: hop === 0 ? "invalid" : "blocked" };
    const res = await requestOnce(current.url, Math.max(500, deadline - Date.now()), maxBytes);
    if (res.kind === "redirect") {
      let next: URL;
      try {
        next = new URL(res.location, current.url);
      } catch {
        return { ok: false, error: "הפניה לא תקינה", code: "invalid" };
      }
      current = checkUrl(next.toString());
      continue;
    }
    if (res.kind === "error") return { ok: false, error: res.error, code: res.code };
    return { ok: true, finalUrl: current.url.toString(), html: res.body };
  }
  return { ok: false, error: "יותר מדי הפניות", code: "too-many-redirects" };
}

type Once = { kind: "redirect"; location: string } | { kind: "ok"; body: string } | { kind: "error"; error: string; code: Exclude<Extract<SafeFetchResult, { ok: false }>["code"], "invalid" | "too-many-redirects"> };

function requestOnce(url: URL, timeoutMs: number, maxBytes: number): Promise<Once> {
  return new Promise((resolve) => {
    const mod = url.protocol === "https:" ? https : http;
    let settled = false;
    const done = (v: Once) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(v);
      }
    };
    const req = mod.request(
      url,
      {
        method: "GET",
        lookup: guardedLookup as unknown as typeof dns.lookup,
        headers: { "User-Agent": "MagaritBrandScan/1.0", Accept: "text/html,application/xhtml+xml;q=0.9", "Accept-Encoding": "identity", "Accept-Language": "he,en;q=0.8" },
        agent: false,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          req.destroy();
          return done({ kind: "redirect", location: String(res.headers.location) });
        }
        if (status < 200 || status >= 300) {
          res.resume();
          req.destroy();
          return done({ kind: "error", error: `האתר החזיר שגיאה (${status})`, code: "http-error" });
        }
        const ct = String(res.headers["content-type"] || "").toLowerCase();
        if (!ct.includes("text/html") && !ct.includes("application/xhtml+xml")) {
          req.destroy();
          return done({ kind: "error", error: "הכתובת אינה דף אינטרנט (HTML)", code: "not-html" });
        }
        const enc = String(res.headers["content-encoding"] || "identity").toLowerCase();
        if (enc !== "identity" && enc !== "") {
          req.destroy();
          return done({ kind: "error", error: "קידוד תוכן לא נתמך", code: "not-html" });
        }
        if (Number(res.headers["content-length"] || 0) > maxBytes * 4) {
          req.destroy();
          return done({ kind: "error", error: "הדף גדול מדי", code: "too-large" });
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (c: Buffer) => {
          total += c.length;
          if (total > maxBytes) {
            chunks.push(c.subarray(0, c.length - (total - maxBytes)));
            req.destroy();
            done({ kind: "ok", body: Buffer.concat(chunks).toString("utf8") }); // truncated head is enough for metadata
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => done({ kind: "ok", body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", () => done({ kind: "error", error: "החיבור לאתר נקטע", code: "unreachable" }));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      done({ kind: "error", error: "האתר לא הגיב בזמן", code: "timeout" });
    }, timeoutMs);
    req.on("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "EBLOCKED" || e.message === "blocked-address") done({ kind: "error", error: "כתובת חסומה", code: "blocked" });
      else done({ kind: "error", error: "לא הצלחנו להתחבר לאתר", code: "unreachable" });
    });
    req.end();
  });
}
