import { launch, shot, say, log, saveLog, BASE, dismissConsent, turn, lastAssistantText, dumpLive, live, choose, assistant, FIX, SHOTS } from './lib.mjs';
const dev = process.argv[2] || 'desktop';
const { browser, ctx, page } = await launch(dev);
const P = `j3-${dev}`;
const mob = dev !== 'desktop';
await page.goto(BASE + '/studio', { waitUntil: 'networkidle' });
await dismissConsent(page);
log('empty studio text:', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 800));
await shot(page, `${P}-00-empty-studio`);
await say(page, 'אני צריך שלט לחנות');
await shot(page, `${P}-01-first`);
const photo = live(page, 'upload-request', 'photo');
if (await photo.isVisible().catch(() => false)) {
  await photo.getByTestId('upload-input').setInputFiles(FIX + '/storefront.jpg');
  for (let i = 0; i < 50; i++) { if (await photo.getByRole('button', { name: 'שליחה' }).isEnabled()) break; await page.waitForTimeout(300); }
  await photo.screenshot({ path: `${SHOTS}/${P}-02-photo-upload.png` });
  const ms = await turn(page, () => photo.getByRole('button', { name: 'שליחה' }).click());
  log('photo sent', ms); log('AI:', await lastAssistantText(page)); await dumpLive(page);
  await shot(page, `${P}-03-after-photo`);
} else log('!! no photo upload block');
// style
const style = live(page, 'choices', 'style');
if (await style.isVisible().catch(() => false)) {
  log('style options:', (await style.getByRole('button').allInnerTexts()).map(s => s.replace(/\s+/g, ' ')));
  await style.screenshot({ path: `${SHOTS}/${P}-04-style.png` });
  await choose(page, 'style', /אותיות בנויות מוארות|ארגז אור/);
}
const text = live(page, 'text-content');
if (await text.isVisible().catch(() => false)) {
  log('text block:', (await text.innerText()).replace(/\s+/g, ' '));
  await text.getByRole('textbox').first().fill('קפה לוטוס');
  const ms = await turn(page, () => text.getByTestId('text-submit').click());
  log('text sent', ms); log('AI:', await lastAssistantText(page)); await dumpLive(page);
}
await shot(page, `${P}-05-viz-chat`);
const viz = page.locator('section[data-block-type="visualization"]').last();
await viz.scrollIntoViewIfNeeded().catch(()=>{});
await viz.screenshot({ path: `${SHOTS}/${P}-05b-viz-block.png` }).catch(e => log('viz shot fail', String(e).slice(0,100)));
if (mob) { await page.getByTestId('tab-visual').click(); await page.waitForTimeout(800); }
await shot(page, `${P}-06-visual-day`);
const light = page.getByRole('group', { name: 'תאורת סביבה' }).or(page.getByRole('radiogroup', { name: 'תאורת סביבה' })).first();
if (await light.isVisible().catch(() => false)) { await light.locator('button, [role="radio"]').last().click(); await page.waitForTimeout(800); await shot(page, `${P}-07-visual-night`); await light.locator('button, [role="radio"]').first().click(); }
else log('!! no light toggle visible');
// before/after?
const ba = page.getByRole('button', { name: /לפני|אחרי/ });
log('before/after buttons:', await ba.count(), await ba.allInnerTexts().catch(()=>[]));
const altBtn = page.getByRole('button', { name: /חלופות/ }).first();
if (await altBtn.isVisible().catch(() => false)) { await altBtn.click(); await page.waitForTimeout(800); await shot(page, `${P}-08-alternatives`); log('after alternatives click main:', (await page.locator('main').innerText()).replace(/\s+/g,' ').slice(0, 600)); await page.keyboard.press('Escape'); }
if (mob) { await page.getByTestId('tab-chat').click(); await page.waitForTimeout(500); }
// variants
const variants = live(page, 'variants');
if (await variants.isVisible().catch(() => false)) {
  log('variants:', (await variants.innerText()).replace(/\s+/g, ' '));
  await variants.scrollIntoViewIfNeeded();
  await variants.screenshot({ path: `${SHOTS}/${P}-09-variants.png` });
  const ms = await turn(page, () => variants.getByRole('button').nth(1).click());
  log('variant chosen', ms); log('AI:', await lastAssistantText(page)); await dumpLive(page);
}
const dims = live(page, 'dimensions');
if (await dims.isVisible().catch(() => false)) {
  await dims.getByLabel(/רוחב/).fill('400'); await dims.getByLabel(/גובה/).fill('80');
  await turn(page, () => dims.getByTestId('dims-submit').click());
  log('AI:', await lastAssistantText(page)); await dumpLive(page);
}
for (let step = 0; step < 8; step++) {
  if (await page.locator('section[data-block-type="summary"]').count()) break;
  const rec = live(page, 'recommendation');
  if (await rec.isVisible().catch(() => false)) { log('rec:', (await rec.innerText()).replace(/\s+/g,' ')); await turn(page, () => rec.getByRole('button').first().click()); log('AI:', await lastAssistantText(page)); await dumpLive(page); continue; }
  const ch = page.locator('section[data-block-type="choices"][data-answered="false"]').last();
  if (await ch.count()) {
    const id = await ch.getAttribute('data-block-id');
    const opts = (await ch.getByRole('button').allInnerTexts()).map(s => s.replace(/\s+/g, ' '));
    log(`choices ${id}:`, opts);
    let pick = opts[0];
    if (id === 'install') pick = opts.find(o => /מאגרית/.test(o)) || opts[0];
    await choose(page, id, new RegExp(pick.split(' ').slice(0, 2).join(' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    continue;
  }
  log('nothing live'); break;
}
const summary = page.locator('section[data-block-type="summary"]').last();
log('SUMMARY:', (await summary.innerText()).replace(/\s+/g, ' '));
log('handoff blocks:', await page.locator('[data-block-type="handoff"]').count(), (await page.locator('[data-block-type="handoff"]').last().innerText().catch(()=>'')).replace(/\s+/g,' '));
await summary.scrollIntoViewIfNeeded();
await shot(page, `${P}-10-summary`);
await summary.getByRole('button', { name: /שמירה ופתיחת סיכום/ }).click();
const link = summary.getByRole('link', { name: /לסיכום המלא/ });
await link.waitFor({ timeout: 15000 });
const href = await link.getAttribute('href');
log('project href:', href);
await shot(page, `${P}-11-saved`);
// open project page
const pp = await ctx.newPage();
pp.on('pageerror', e => log('[pageerror project]', String(e).slice(0, 200)));
await pp.goto(BASE + href, { waitUntil: 'networkidle' });
log('PROJECT PAGE:', (await pp.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 3000));
await pp.screenshot({ path: `${SHOTS}/${P}-12-project-page.png`, fullPage: true });
log('project buttons:', (await pp.getByRole('button').allInnerTexts()).map(s=>s.replace(/\s+/g,' ')));
log('project links:', (await pp.locator('main a').allInnerTexts()).map(s=>s.replace(/\s+/g,' ')));
// print media
await pp.emulateMedia({ media: 'print' });
await pp.screenshot({ path: `${SHOTS}/${P}-13-project-print.png`, fullPage: true });
await pp.emulateMedia({ media: 'screen' });
// approval flow
const approve = pp.getByRole('button', { name: /אישור|מאשר|אשר/ }).first();
if (await approve.isVisible().catch(() => false)) {
  log('approve btn text:', await approve.innerText());
  await approve.click(); await pp.waitForTimeout(1500);
  log('after approve click:', (await pp.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
  await pp.screenshot({ path: `${SHOTS}/${P}-14-project-approve.png`, fullPage: false });
}
// share button
const share = pp.getByRole('button', { name: /שיתוף|העתקת קישור/ }).first();
if (await share.isVisible().catch(() => false)) { await ctx.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{}); await share.click(); await pp.waitForTimeout(800); log('after share:', (await pp.locator('body').innerText()).match(/הועתק[^\n]*/)?.[0]); }
// incognito view of project link
const b2ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'he-IL' });
const anon = await b2ctx.newPage();
const resp = await anon.goto(BASE + href, { waitUntil: 'networkidle' });
log('anon project status', resp.status(), (await anon.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 400));
await anon.screenshot({ path: `${SHOTS}/${P}-15-project-anon.png` });
saveLog(P);
await browser.close();
