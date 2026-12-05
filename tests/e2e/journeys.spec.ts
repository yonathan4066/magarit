/**
 * End-to-end customer journeys (DoD §4): store sign · שמשונית · parking signage.
 * Each journey runs in the real UI against the production build:
 *   chat → generative spec blocks → (upload) → visualization → project summary → quote request → truthful confirmation.
 * Delivery in the test env is MOCK (no RESEND_API_KEY) → the UI must say "מצב הדגמה", never "נשלח".
 */
import { test, expect, type Page, type Locator } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const FIXTURES = path.resolve(process.cwd(), "tests/e2e/fixtures");
const SHOTS = path.resolve(process.cwd(), "docs/screenshots/journeys");
fs.mkdirSync(SHOTS, { recursive: true });

const isMobile = () => test.info().project.name === "mobile";

async function shot(page: Page, name: string) {
  // let enter/layout animations settle so the evidence shows the resting layout, not a mid-transition frame
  await page
    .waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), undefined, { timeout: 2_000 })
    .catch(() => undefined);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, `${test.info().project.name}-${name}.png`), fullPage: false });
}

const assistantMsgs = (page: Page) => page.locator('[data-message-role="assistant"]');

/** Wait until the assistant has answered (a new assistant message exists and the thinking indicator is gone). */
async function turn(page: Page, action: () => Promise<void>) {
  const before = await assistantMsgs(page).count();
  await action();
  await expect.poll(() => assistantMsgs(page).count(), { timeout: 25_000 }).toBeGreaterThan(before);
  await expect(page.getByTestId("assistant-thinking")).toHaveCount(0, { timeout: 25_000 });
}

/** The live (interactive, unanswered) block of a type — answered/superseded blocks collapse to a <div>. */
function live(page: Page, type: string, id?: string): Locator {
  return page.locator(`section[data-block-type="${type}"]${id ? `[data-block-id="${id}"]` : ""}[data-answered="false"]`).last();
}

async function choose(page: Page, blockId: string, label: string | RegExp) {
  const block = live(page, "choices", blockId);
  await expect(block).toBeVisible();
  const confirm = block.getByRole("button", { name: /אישור הבחירה/ });
  if (await confirm.count()) {
    // multi-select block: toggle, then confirm
    await block.getByRole("button", { name: label }).first().click();
    await turn(page, () => confirm.click());
  } else {
    await turn(page, () => block.getByRole("button", { name: label }).first().click());
  }
}

async function dismissConsent(page: Page) {
  const banner = page.getByRole("region", { name: "הגדרות פרטיות ועוגיות" });
  if (await banner.isVisible().catch(() => false)) {
    await banner.getByRole("button", { name: "דחייה" }).click();
    await expect(banner).toBeHidden();
  }
}

async function openStudio(page: Page) {
  await page.goto("/studio");
  await expect(page.getByTestId("studio-input")).toBeVisible();
  await dismissConsent(page);
}

async function say(page: Page, text: string) {
  const input = page.getByTestId("studio-input");
  await input.fill(text);
  await turn(page, () => page.getByTestId("studio-send").click());
}

/** Summary → save → full project page. Returns the project URL. */
async function saveSummary(page: Page) {
  const summary = page.locator('section[data-block-type="summary"]').last();
  await expect(summary).toBeVisible();
  const link = summary.getByRole("link", { name: /לסיכום המלא/ });
  const save = summary.getByRole("button", { name: /שמירה ופתיחת סיכום/ });
  // the project may already be saved (the quote form persists it) — then the button has become the link
  await expect(link.or(save)).toBeVisible({ timeout: 15_000 });
  // the autosave can turn the button into the link between the check and the click — don't wait on a button that
  // no longer exists; the assertion below still requires the link to appear
  if (!(await link.isVisible())) await save.click({ timeout: 5_000 }).catch(() => undefined);
  await expect(link).toBeVisible({ timeout: 15_000 });
  return (await link.getAttribute("href")) ?? "";
}

/** Fill and submit the quote form inside the chat; returns the confirmation text. */
async function requestQuote(page: Page, who: { name: string; phone: string; email: string; message?: string }) {
  const block = page.locator('section[data-block-type="quote-form"]').last();
  await expect(block).toBeVisible();
  await block.scrollIntoViewIfNeeded();
  await block.getByLabel(/שם מלא/).fill(who.name);
  await block.getByLabel(/טלפון/).fill(who.phone);
  await block.getByLabel(/דוא״ל|אימייל|מייל/).first().fill(who.email);
  if (who.message) await block.getByLabel(/הערות|פרטים נוספים|הודעה/).first().fill(who.message);
  // The lead API rejects forms submitted < 2.5s after render (anti-bot, lead-rules MIN_FILL_MS) — fill at human pace.
  await page.waitForTimeout(3_000);
  await block.getByRole("button", { name: /שליחת|שליחה|לשלוח/ }).last().click();
  const status = page.getByRole("status").filter({ hasText: /מצב הדגמה|נשלח/ }).last();
  await expect(status).toBeVisible({ timeout: 20_000 });
  return (await status.innerText()).trim();
}

test.describe("Journeys", () => {
  test.describe.configure({ mode: "serial" });

  test("parking: one sentence → full spec → summary → quote (mock delivery stated truthfully)", async ({ page }) => {
    test.setTimeout(120_000);
    await openStudio(page);
    await say(page, "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה");

    // The engine extracted everything from the one sentence
    const first = assistantMsgs(page).last();
    await expect(first).toContainText("4 שלטים");
    await expect(first).toContainText("יציאה");
    await expect(first).toContainText(/חץ שמאלה/);
    await expect(first).toContainText(/עוזר AI/); // AI transparency (A5/C12)

    // Live visualization rendered in the conversation
    const viz = page.locator('section[data-block-type="visualization"]').last();
    await expect(viz).toBeVisible();
    await expect(viz.locator("svg").first()).toBeVisible();

    if (!isMobile()) {
      const ws = page.getByRole("region", { name: "סביבת העבודה" });
      await expect(ws).toContainText("יציאה");
      await expect(ws).toContainText(/שלט חניון/);
    }
    await shot(page, "parking-1-spec");

    // Professional recommendation → keep the customer's own choice (sheet metal)
    const rec = live(page, "recommendation");
    await expect(rec).toBeVisible();
    await turn(page, () => rec.getByRole("button").last().click());

    await choose(page, "finishing", "מחזיר אור");
    await choose(page, "install", /משלוח/);

    // Summary + quote form
    await expect(page.locator('section[data-block-type="summary"]').last()).toBeVisible();
    await shot(page, "parking-2-summary");
    const projectUrl = await saveSummary(page);
    expect(projectUrl).toMatch(/^\/project\//);

    const confirmation = await requestQuote(page, {
      name: "בדיקת E2E חניון",
      phone: "050-1234567",
      email: "e2e-parking@example.com",
    });
    // No RESEND_API_KEY in the test env → must say demo mode, must NOT claim it was emailed
    expect(confirmation).toMatch(/מצב הדגמה/);
    await shot(page, "parking-3-quote-sent");

    // The full project page exists and carries the exact spec
    await page.goto(projectUrl);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main")).toContainText("יציאה");
    await expect(page.locator("main")).toContainText(/100/);
    await shot(page, "parking-4-project-page");
  });

  test("שמשונית: dimensions → quantity → finishing → design file upload → summary → quote", async ({ page }) => {
    test.setTimeout(120_000);
    await openStudio(page);
    await say(page, "אני רוצה להזמין שמשונית");
    await expect(assistantMsgs(page).last()).toContainText(/שמשונית/);

    const dims = live(page, "dimensions");
    await expect(dims).toBeVisible();
    await dims.getByLabel(/רוחב/).fill("300");
    await dims.getByLabel(/גובה/).fill("100");
    await turn(page, () => dims.getByTestId("dims-submit").click());

    const qty = live(page, "quantity");
    await expect(qty).toBeVisible();
    await qty.getByRole("button", { name: "הוספה" }).click(); // 2 units
    await turn(page, () => qty.getByTestId("qty-submit").click());

    await choose(page, "finishing", /טבעות מסביב/);
    await choose(page, "usage", /גדר/);

    // Wind-exposed fence → mesh recommendation; accept it this time
    const rec = live(page, "recommendation");
    if (await rec.isVisible().catch(() => false)) {
      await turn(page, () => rec.getByRole("button").first().click());
    }
    await choose(page, "designFile", /יש קובץ מוכן/);

    const up = live(page, "upload-request");
    await expect(up).toBeVisible();
    await up.getByTestId("upload-input").setInputFiles(path.join(FIXTURES, "banner-design.pdf"));
    await expect(up.getByText("banner-design.pdf")).toBeVisible();
    await expect(up.getByRole("button", { name: "שליחה" })).toBeEnabled({ timeout: 15_000 });
    await shot(page, "banner-1-upload");
    await turn(page, () => up.getByRole("button", { name: "שליחה" }).click());

    await expect(page.locator('section[data-block-type="summary"]').last()).toBeVisible();
    await shot(page, "banner-2-summary");

    const confirmation = await requestQuote(page, {
      name: "בדיקת E2E שמשונית",
      phone: "0521234567",
      email: "e2e-banner@example.com",
    });
    expect(confirmation).toMatch(/מצב הדגמה/);
    await shot(page, "banner-3-quote-sent");
  });

  test("store sign: storefront photo upload → style → text → visualization (day/night) → dims → install → summary → quote", async ({ page }) => {
    test.setTimeout(150_000);
    await openStudio(page);
    await say(page, "אני צריך שלט לחנות");
    await expect(assistantMsgs(page).last()).toContainText(/שלט/);

    // Upload a storefront photo (synthetic fixture)
    const photo = live(page, "upload-request", "photo");
    await expect(photo).toBeVisible();
    await photo.getByTestId("upload-input").setInputFiles(path.join(FIXTURES, "storefront.jpg"));
    await expect(photo.getByRole("button", { name: "שליחה" })).toBeEnabled({ timeout: 15_000 });
    await turn(page, () => photo.getByRole("button", { name: "שליחה" }).click());

    await choose(page, "style", /אותיות בנויות מוארות|ארגז אור/);

    const text = live(page, "text-content");
    await expect(text).toBeVisible();
    await text.getByRole("textbox").fill("קפה לוטוס");
    await turn(page, () => text.getByTestId("text-submit").click());

    // Visualization over the uploaded facade
    const viz = page.locator('section[data-block-type="visualization"]').last();
    await expect(viz).toBeVisible();
    await expect(viz.locator("svg").first()).toBeVisible();
    await shot(page, "store-1-visualization");

    // Day / night toggle exists in the visualizer (desktop workspace or mobile visual tab)
    if (isMobile()) await page.getByTestId("tab-visual").click();
    const lightToggle = page.getByRole("group", { name: "תאורת סביבה" }).or(page.getByRole("radiogroup", { name: "תאורת סביבה" })).first();
    await expect(lightToggle).toBeVisible();
    await lightToggle.locator('button, [role="radio"]').last().click();
    await shot(page, "store-2-night");
    if (isMobile()) await page.getByTestId("tab-chat").click();

    // Variants (optional) → dimensions
    const variants = live(page, "variants");
    if (await variants.isVisible().catch(() => false)) {
      await turn(page, () => variants.getByRole("button").first().click());
    }
    const dims = live(page, "dimensions");
    await expect(dims).toBeVisible();
    await dims.getByLabel(/רוחב/).fill("400");
    await dims.getByLabel(/גובה/).fill("80");
    await turn(page, () => dims.getByTestId("dims-submit").click());

    // Lighting (only for lit styles) → install → install details
    const lighting = live(page, "choices", "lighting");
    if (await lighting.isVisible().catch(() => false)) await choose(page, "lighting", /3000K/);
    await choose(page, "install", /התקנה ע״י מאגרית/);
    const height = live(page, "choices", "install-height");
    if (await height.isVisible().catch(() => false)) await choose(page, "install-height", /עד 2.5/);
    const elec = live(page, "choices", "electricity");
    if (await elec.isVisible().catch(() => false)) await choose(page, "electricity", /יש נקודת חשמל/);

    await expect(page.locator('section[data-block-type="summary"]').last()).toBeVisible();
    // Complex projects (measurement on site) → human expert handoff is offered (C14)
    await expect(page.locator('[data-block-type="handoff"]').last()).toBeVisible();
    // one "what's missing" story: when the chat says it is done, the spec card lists nothing as missing
    if (!isMobile() && (await assistantMsgs(page).last().getByText(/סיימנו לאפיין/).count())) {
      await expect(page.getByText("מה עוד חסר")).toHaveCount(0);
    }
    await shot(page, "store-3-summary");

    const confirmation = await requestQuote(page, {
      name: "בדיקת E2E חנות",
      phone: "050-7654321",
      email: "e2e-store@example.com",
      message: "בדיקה אוטומטית",
    });
    expect(confirmation).toMatch(/מצב הדגמה/);
    expect(confirmation).not.toMatch(/נשלחה לצוות/);
    // the submit button is gone — focus must land on the confirmation, not fall to <body>
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName)).toBe("status");
    await shot(page, "store-4-quote-sent");
  });

  test("window decal: cut vinyl → per-pane size → text → colour/side/install → glass visualization with dimensions (day/night) → summary → quote", async ({ page }) => {
    test.setTimeout(120_000);
    /** answer whichever live choices block offers this option */
    const pick = async (label: string | RegExp) => {
      const block = page
        .locator('section[data-block-type="choices"][data-answered="false"]')
        .filter({ has: page.getByRole("button", { name: label }) })
        .last();
      await expect(block).toBeVisible();
      const confirm = block.getByRole("button", { name: /אישור הבחירה/ });
      await block.getByRole("button", { name: label }).first().click();
      if (await confirm.count()) await turn(page, () => confirm.click());
      else await expect(page.getByTestId("assistant-thinking")).toHaveCount(0, { timeout: 25_000 });
    };

    await openStudio(page);
    await say(page, "אני צריך מדבקות לחלון הראווה של החנות");
    await expect(live(page, "choices", "decalType")).toBeVisible();
    await shot(page, "decal-1-types");
    await choose(page, "decalType", "חיתוך ויניל");
    await say(page, "300 על 200");
    await say(page, "זגוגית אחת");
    await say(page, "קפה לנדוור");
    await pick("לבן");
    await pick("מבפנים");
    await pick(/הדבקה ע״י מאגרית/);
    await pick("קומת קרקע");

    const summary = page.locator('section[data-block-type="summary"]').last();
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("סוג המדבקה");
    await expect(summary).toContainText("חיתוך ויניל");
    await expect(summary).toContainText("300");
    // a decal never asks about lighting
    await expect(summary).not.toContainText("תאורה");

    if (isMobile()) await page.getByTestId("tab-visual").click();
    const viz = page.locator("section[data-visualizer]").last();
    await viz.scrollIntoViewIfNeeded();
    await expect(viz.getByText("300 ס״מ").first()).toBeVisible();
    await expect(viz.getByText("200 ס״מ").first()).toBeVisible();
    await expect(viz).toContainText("קפה לנדוור");
    await shot(page, "decal-2-day");
    await viz.getByRole("button", { name: "לילה", exact: true }).click();
    await shot(page, "decal-3-night");
    if (isMobile()) await page.getByTestId("tab-chat").click();

    const confirmation = await requestQuote(page, {
      name: "בדיקת E2E מדבקות",
      phone: "050-7654322",
      email: "e2e-decal@example.com",
    });
    expect(confirmation).toMatch(/מצב הדגמה/);
  });
});

test.describe("Consent", () => {
  test("banner never blocks the Studio composer; rejecting persists across reloads", async ({ page }) => {
    await page.goto("/studio");
    const banner = page.getByRole("region", { name: "הגדרות פרטיות ועוגיות" });
    await expect(banner).toBeVisible();
    await page.getByTestId("studio-input").fill("בדיקה");
    // actionability check (hit-target): throws if the banner intercepts the click
    await page.getByTestId("studio-send").click({ trial: true });
    await banner.getByRole("button", { name: "דחייה" }).click();
    await expect(banner).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("studio-input")).toBeVisible();
    await expect(banner).toBeHidden();
  });
});

test.describe("Lead capture & admin", () => {
  test("contact form: validation, then truthful demo-mode confirmation", async ({ page }) => {
    await page.goto("/contact");
    await dismissConsent(page);
    const form = page.locator("form").filter({ has: page.getByLabel(/שם מלא/) }).first();
    await form.getByRole("button", { name: /שליחת|שליחה|לשלוח/ }).last().click();
    // Client-side validation blocks an empty submit — no confirmation shown
    await expect(page.getByRole("status").filter({ hasText: /מצב הדגמה|נשלח/ })).toHaveCount(0);
    await form.getByLabel(/שם מלא/).fill("בדיקת E2E פנייה");
    await form.getByLabel(/טלפון/).fill("050-1112233");
    // the message is required: still no confirmation
    await form.getByRole("button", { name: /שליחת|שליחה|לשלוח/ }).last().click();
    await expect(page.getByRole("status").filter({ hasText: /מצב הדגמה|נשלח/ })).toHaveCount(0);
    await form.getByLabel(/במה נוכל לעזור/).fill("בדיקה אוטומטית: שלט מואר לחזית");
    await page.waitForTimeout(3_000); // anti-bot minimum fill time
    await form.getByRole("button", { name: /שליחת|שליחה|לשלוח/ }).last().click();
    const status = page.getByRole("status").filter({ hasText: /מצב הדגמה|נשלח/ }).last();
    await expect(status).toBeVisible({ timeout: 15_000 });
    await expect(status).toContainText(/מצב הדגמה/);
    await shot(page, "contact-sent");
  });

  test("admin: login and see the stored leads + mock outbox", async ({ page }) => {
    test.skip(isMobile(), "admin is a desktop tool");
    await page.goto("/admin/login");
    await page.getByLabel(/סיסמה/).fill(process.env.E2E_ADMIN_PASSWORD ?? "e2e-admin-pass");
    await page.getByRole("button", { name: /כניסה|התחברות/ }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 15_000 });
    await page.goto("/admin/leads");
    await expect(page.locator("main, body").first()).toContainText(/בדיקת E2E/);
    await shot(page, "admin-leads");
    await page.goto("/admin/outbox");
    await expect(page.locator("main, body").first()).toContainText(/magarit4066@gmail\.com|MOCK|הדגמה/);
    await shot(page, "admin-outbox");
  });
});
