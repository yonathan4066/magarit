import { describe, expect, it } from "vitest";
import { checkUrl, expandIPv6, isBlockedIp } from "@/lib/server/ssrf";
import { extractBrand, normalizeHex } from "@/lib/server/brand-scan";

describe("SSRF IP blocklist", () => {
  it.each(["127.0.0.1", "10.0.0.5", "172.16.3.4", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1"])("blocks IPv4 %s", (ip) => expect(isBlockedIp(ip)).toBe(true));
  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "93.184.216.34"])("allows public IPv4 %s", (ip) => expect(isBlockedIp(ip)).toBe(false));
  it.each(["::1", "::", "fe80::1", "fc00::1", "fd00:ec2::254", "ff02::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a9fe:a9fe", "2002:7f00:0001::", "2001:db8::1", "[::1]", "fe80::1%eth0"])("blocks IPv6 %s", (ip) => expect(isBlockedIp(ip)).toBe(true));
  it.each(["2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8"])("allows public IPv6 %s", (ip) => expect(isBlockedIp(ip)).toBe(false));
  it("rejects garbage", () => expect(isBlockedIp("not-an-ip")).toBe(true));
  it("expands IPv6 correctly", () => {
    expect(expandIPv6("::ffff:127.0.0.1")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
    expect(expandIPv6("2001:db8::1")).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]);
    expect(expandIPv6("1::2::3")).toBeNull();
  });
});

describe("URL checks", () => {
  it.each(["file:///etc/passwd", "gopher://x.com", "http://user:pw@example.com", "http://example.com:22", "http://localhost/", "http://foo.internal/", "http://metadata.google.internal/", "http://2130706433/", "http://0x7f.1/", "http://127.0.0.1/", "http://[::1]/", "http://intranet/"])("blocks %s", (u) => expect(checkUrl(u).ok).toBe(false));
  it("allows normal sites and adds https when missing", () => {
    expect(checkUrl("https://example.com/about").ok).toBe(true);
    const r = checkUrl("example.co.il");
    expect(r.ok && r.url.protocol).toBe("https:");
  });
});

describe("brand extraction", () => {
  const html = `<html><head><title>קפה &amp; מאפה</title><meta name="description" content="הכי טרי"><meta name="theme-color" content="#C0392B">
  <meta property="og:image" content="/og.png"><link rel="apple-touch-icon" href="/apple.png"><style>.a{color:#c0392b}.b{background:#fff}.c{color:rgb(10, 20, 30)}</style></head>
  <body><img src="/img/logo.svg" alt="לוגו"><script>evil()</script></body></html>`;
  it("extracts metadata, absolute logo candidates and brand colours", () => {
    const b = extractBrand(html, "https://cafe.example/");
    expect(b.title).toBe("קפה & מאפה");
    expect(b.description).toBe("הכי טרי");
    expect(b.themeColor).toBe("#c0392b");
    expect(b.logoCandidates[0]).toBe("https://cafe.example/img/logo.svg");
    expect(b.logoCandidates).toContain("https://cafe.example/og.png");
    expect(b.colors[0].hex).toBe("#c0392b");
    expect(JSON.stringify(b)).not.toContain("evil");
  });
  it("normalizes hex", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("#11223344")).toBe("#112233");
    expect(normalizeHex("red")).toBeNull();
  });
});
