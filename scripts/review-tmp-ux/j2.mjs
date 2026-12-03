import { launch, shot, say, log, saveLog, BASE, dismissConsent, turn, lastAssistantText, dumpLive, live, choose, assistant, FIX } from './lib.mjs';
const dev = process.argv[2] || 'desktop';
const { browser, page } = await launch(dev);
const P = `j2-${dev}`;
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await dismissConsent(page);
const chip = page.getByRole('button', { name: 'אני רוצה להזמין שמשונית' }).or(page.getByRole('link', { name: 'אני רוצה להזמין שמשונית' })).first();
await chip.click();
await page.waitForTimeout(1500);
log('after chip url:', page.url());
const heroVal = await page.getByPlaceholder('איזה שלט תרצו ליצור היום?').inputValue().catch(() => 'n/a');
log('hero value after chip:', heroVal);
if (!page.url().includes('/studio')) { await page.getByRole('button', { name: 'התחלת שיחה בסטודיו' }).click(); await page.waitForURL(/studio/); }
for (let i = 0; i < 100; i++) { if ((await assistant(page).count()) > 0 && (await page.locator('[data-testid="assistant-thinking"]').count()) === 0) break; await page.waitForTimeout(200); }
await page.waitForTimeout(600);
log('AI:', await lastAssistantText(page)); await dumpLive(page);
await shot(page, `${P}-01-first`);
// dims
const dims = live(page, 'dimensions');
if (await dims.isVisible().catch(() => false)) {
  log('dims block html labels:', await dims.locator('label').allInnerTexts());
  await dims.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-02-dims.png` });
  await dims.getByLabel(/רוחב/).fill('300');
  await dims.getByLabel(/גובה/).fill('100');
  const ms = await turn(page, () => dims.getByTestId('dims-submit').click());
  log('dims submit', ms); log('AI:', await lastAssistantText(page)); await dumpLive(page);
}
const qty = live(page, 'quantity');
if (await qty.isVisible().catch(() => false)) {
  await qty.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-03-qty.png` });
  await qty.getByRole('button', { name: 'הוספה' }).click();
  const ms = await turn(page, () => qty.getByTestId('qty-submit').click());
  log('qty submit', ms); log('AI:', await lastAssistantText(page)); await dumpLive(page);
}
for (let step = 0; step < 10; step++) {
  if (await page.locator('section[data-block-type="summary"]').count()) break;
  const up = live(page, 'upload-request');
  if (await up.isVisible().catch(() => false)) {
    log('upload block:', (await up.innerText()).replace(/\s+/g, ' '));
    await up.getByTestId('upload-input').setInputFiles(FIX + '/banner-design.pdf');
    await page.waitForTimeout(500);
    await up.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-05-upload.png` });
    for (let i = 0; i < 50; i++) { if (await up.getByRole('button', { name: 'שליחה' }).isEnabled()) break; await page.waitForTimeout(300); }
    log('upload block after file:', (await up.innerText()).replace(/\s+/g, ' '));
    const ms = await turn(page, () => up.getByRole('button', { name: 'שליחה' }).click());
    log('upload sent', ms); log('AI:', await lastAssistantText(page)); await dumpLive(page);
    await shot(page, `${P}-06-after-upload`);
    continue;
  }
  const rec = live(page, 'recommendation');
  if (await rec.isVisible().catch(() => false)) {
    log('rec:', (await rec.innerText()).replace(/\s+/g, ' '));
    await shot(page, `${P}-04-rec`);
    await turn(page, () => rec.getByRole('button').first().click());
    log('AI:', await lastAssistantText(page)); await dumpLive(page); continue;
  }
  const ch = page.locator('section[data-block-type="choices"][data-answered="false"]').last();
  if (await ch.count()) {
    const id = await ch.getAttribute('data-block-id');
    const opts = (await ch.getByRole('button').allInnerTexts()).map(s => s.replace(/\s+/g, ' '));
    log(`choices ${id}:`, opts);
    let pick = opts[0];
    if (id === 'designFile') pick = opts.find(o => /מוכן/.test(o)) || opts[0];
    if (id === 'usage') pick = opts.find(o => /גדר/.test(o)) || opts[0];
    if (id === 'finishing') pick = opts.find(o => /טבעות/.test(o)) || opts[0];
    await choose(page, id, new RegExp(pick.split(' ').slice(0, 2).join(' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    continue;
  }
  log('nothing live'); await dumpLive(page); break;
}
const summary = page.locator('section[data-block-type="summary"]').last();
if (await summary.count()) {
  log('SUMMARY:', (await summary.innerText()).replace(/\s+/g, ' '));
  await summary.scrollIntoViewIfNeeded();
  await shot(page, `${P}-07-summary`);
}
if (dev !== 'desktop') {
  await page.getByTestId('tab-visual').click(); await page.waitForTimeout(800); await shot(page, `${P}-08-tab-visual`);
  log('visual tab text:', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 800));
  await page.getByTestId('tab-summary').click(); await page.waitForTimeout(800); await shot(page, `${P}-09-tab-summary`);
  log('summary tab text:', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
  await page.getByTestId('tab-chat').click(); await page.waitForTimeout(500);
} else {
  const ws = page.getByRole('region', { name: 'סביבת העבודה' });
  log('WORKSPACE:', (await ws.innerText()).replace(/\s+/g, ' ').slice(0, 2500));
  await ws.screenshot({ path: `/home/user/magarit/docs/screenshots/review-round-1/ux/${P}-08-workspace.png` });
}
saveLog(P);
await browser.close();
