import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const ROUTES = [
  "/", "/studio", "/visualizer", "/signage", "/signage/illuminated-lightboxes", "/signage/large-format-banners",
  "/signage/p/standard-parking-sign", "/projects", "/about", "/guides", "/faq", "/contact",
  "/accessibility", "/privacy", "/terms", "/ai-transparency",
];

for (const route of ROUTES) {
  test(`smoke ${route}: renders RTL Hebrew, one h1, no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(route, { waitUntil: "networkidle" });
    expect(res?.status(), `status for ${route}`).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    expect(await page.locator("h1").count(), "exactly one h1").toBe(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "no horizontal overflow").toBeLessThanOrEqual(1);
    expect(errors, `console errors on ${route}`).toEqual([]);
  });
}

test("404 page is helpful", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.locator("h1")).toBeVisible();
});

const A11Y_ROUTES = ["/", "/studio", "/signage", "/signage/p/standard-parking-sign", "/contact", "/guides", "/faq", "/visualizer"];
for (const route of A11Y_ROUTES) {
  test(`axe WCAG 2.2 AA ${route}`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "axe once per route");
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

test("security headers present", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBeTruthy();
  expect(h["x-powered-by"]).toBeUndefined();
});

test("SEO endpoints", async ({ request }) => {
  for (const p of ["/robots.txt", "/sitemap.xml", "/llms.txt", "/manifest.webmanifest"]) {
    const r = await request.get(p);
    expect(r.status(), p).toBe(200);
  }
  const sm = await (await request.get("/sitemap.xml")).text();
  expect(sm).toContain("/signage/p/");
  expect(sm).not.toContain("/admin");
});
