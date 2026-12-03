import { launch, shot, say, log, saveLog, BASE, dismissConsent, turn, lastAssistantText, dumpLive, live, choose, assistant } from './lib.mjs';
const dev = process.argv[2] || 'desktop';
const { browser, page } = await launch(dev);
const P = `j1-${dev}`;
const t0 = Date.now();
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
log('home loaded', Date.now() - t0, 'ms');
await shot(page, `${P}-01-home`);
const consentVisible = await page.getByRole('region', { name: 'הגדרות פרטיות ועוגיות' }).isVisible().catch(() => false);
log('consent visible:', consentVisible);
const ta = page.getByPlaceholder('איזה שלט תרצו ליצור היום?');
log('hero composer visible in viewport:', await ta.isVisible(), JSON.stringify(await ta.boundingBox()));
// chips
const chips = await page.locator('[aria-labelledby$="-chips"] button, [aria-labelledby$="-chips"] a').allInnerTexts().catch(() => []);
log('chips:', chips);
await ta.fill('אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה');
await shot(page, `${P}-02-typed`);
const t1 = Date.now();
await page.getByRole('button', { name: 'התחלת שיחה בסטודיו' }).click();
await page.waitForURL(/studio/, { timeout: 15000 });
log('navigated to', page.url(), Date.now() - t1, 'ms');
// wait for first assistant answer
const t2 = Date.now();
for (let i = 0; i < 150; i++) { if ((await assistant(page).count()) > 0 && (await page.locator('[data-testid="assistant-thinking"]').count()) === 0) break; await page.waitForTimeout(200); }
log('first assistant answer after', Date.now() - t2, 'ms; count', await assistant(page).count());
await page.waitForTimeout(800);
log('AI:', await lastAssistantText(page));
await dumpLive(page);
await shot(page, `${P}-03-studio-first`);
await dismissConsent(page);
// Recommendation
const rec = live(page, 'recommendation');
if (await rec.isVisible().catch(() => false)) {
  log('rec buttons:', await rec.getByRole('button').allInnerTexts());
  await shot(page, `${P}-04-recommendation`);
  const ms = await turn(page, () => rec.getByRole('button').last().click());
  log('rec answered (last button)', ms);
  log('AI:', await lastAssistantText(page)); await dumpLive(page);
}
// Generic loop: answer whatever choices remain
for (let step = 0; step < 8; step++) {
  if (await page.locator('section[data-block-type="summary"]').count()) break;
  const ch = page.locator('section[data-block-type="choices"][data-answered="false"]').last();
  if (await ch.count()) {
    const id = await ch.getAttribute('data-block-id');
    const opts = await ch.getByRole('button').allInnerTexts();
    log(`choices ${id}:`, opts.map(s=>s.replace(/\s+/g,' ')));
    await shot(page, `${P}-05-choice-${id}`);
    await choose(page, id, new RegExp(opts[0].split('\n')[0].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    continue;
  }
  log('no choices block; break'); break;
}
const summary = page.locator('section[data-block-type="summary"]').last();
if (await summary.count()) {
  await summary.scrollIntoViewIfNeeded();
  log('SUMMARY:', (await summary.innerText()).replace(/\s+/g, ' ').slice(0, 1500));
  await shot(page, `${P}-06-summary`);
  await summary.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-06b-summary-block.png` });
}
const qf = page.locator('section[data-block-type="quote-form"]').last();
if (await qf.count()) {
  await qf.scrollIntoViewIfNeeded();
  log('QUOTE FORM:', (await qf.innerText()).replace(/\s+/g, ' ').slice(0, 1200));
  await qf.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-07-quoteform.png` });
  // submit empty first
  const submit = qf.getByRole('button', { name: /שליחת|שליחה|לשלוח/ }).last();
  log('submit label:', await submit.innerText());
  await submit.click();
  await page.waitForTimeout(800);
  log('after empty submit:', (await qf.innerText()).replace(/\s+/g, ' ').slice(0, 600));
  await qf.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-08-quoteform-empty-submit.png` });
  await qf.getByLabel(/שם מלא/).fill('סוקר UX חניון');
  await qf.getByLabel(/טלפון/).fill('050-1234567');
  await qf.getByLabel(/דוא״ל|אימייל|מייל/).first().fill('ux-review@example.com');
  await page.waitForTimeout(3200);
  await submit.click();
  await page.waitForTimeout(4000);
  const st = await page.getByRole('status').allInnerTexts();
  log('status texts:', st.map(s => s.replace(/\s+/g, ' ')));
  await shot(page, `${P}-09-confirmation`);
  log('after submit last assistant:', await lastAssistantText(page));
}
log('total', Date.now() - t0, 'ms');
saveLog(P);
await browser.close();
