import { chromium } from "playwright";
const B = "http://localhost:3100";
const [pid, leadId] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const ctx = await browser.newContext({ locale: "he-IL" });
const page = await ctx.newPage();
const dialogs = [];
page.on("dialog", (d) => { dialogs.push(`${page.url()} :: ${d.message()}`); d.dismiss(); });
const cspErrors = [];
page.on("console", (m) => { if (/Content Security Policy|Refused/.test(m.text())) cspErrors.push(m.text().slice(0, 160)); });
await page.goto(`${B}/project/${pid}`, { waitUntil: "networkidle" });
await page.screenshot({ path: "../../docs/screenshots/review-round-1/a11y-sec/sec-project-xss-payload.png", fullPage: false });
// admin
await page.goto(`${B}/admin/login`);
await page.fill("input[name=password]", "e2e-admin-pass");
await Promise.all([page.waitForURL(/\/admin$/), page.click("button[type=submit]")]);
for (const p of ["/admin", "/admin/leads", `/admin/leads/${leadId}`, "/admin/projects", "/admin/uploads", "/admin/outbox", "/admin/audit"]) {
  await page.goto(B + p, { waitUntil: "networkidle" });
}
await page.screenshot({ path: "../../docs/screenshots/review-round-1/a11y-sec/sec-admin-outbox.png", fullPage: false });
await page.goto(`${B}/admin/leads/${leadId}`, { waitUntil: "networkidle" });
await page.screenshot({ path: "../../docs/screenshots/review-round-1/a11y-sec/sec-admin-lead-xss-payload.png", fullPage: true });
const cookies = await ctx.cookies();
console.log(JSON.stringify({ dialogs, cspErrors, cookies: cookies.map((c) => ({ name: c.name, path: c.path, httpOnly: c.httpOnly, secure: c.secure, sameSite: c.sameSite })) }, null, 1));
await browser.close();
