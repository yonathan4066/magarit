import { afterEach, describe, expect, it } from "vitest";
import { clientKey } from "@/lib/server/http";

const req = (h: Record<string, string>) => new Request("http://localhost/api/x", { headers: h });

describe("clientKey (rate-limit identity)", () => {
  afterEach(() => {
    delete process.env.TRUSTED_PROXY_HOPS;
  });

  it("uses the proxy-appended (rightmost) X-Forwarded-For hop, not the spoofable leftmost one", () => {
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }))).toBe("203.0.113.7");
    // a client rotating fake leftmost values still maps to the same key
    expect(clientKey(req({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("honours TRUSTED_PROXY_HOPS=2 (CDN + load balancer)", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6, 198.51.100.4, 10.0.0.2" }))).toBe("198.51.100.4");
  });

  it("ignores forwarding headers entirely when TRUSTED_PROXY_HOPS=0", () => {
    process.env.TRUSTED_PROXY_HOPS = "0";
    expect(clientKey(req({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "7.7.7.7" }))).toBe("local");
  });

  it("falls back to x-real-ip, then a local key", () => {
    expect(clientKey(req({ "x-real-ip": "192.0.2.9" }))).toBe("192.0.2.9");
    expect(clientKey(req({}))).toBe("local");
  });
});
