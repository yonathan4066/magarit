import { chromium, devices } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
export const BASE = 'http://localhost:3100';
export const SHOTS = '/home/user/magarit/docs/screenshots/review-round-1/ux';
export const FIX = '/home/user/magarit/tests/e2e/fixtures';
export const LOG = [];
export function log(...a) { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); LOG.push(s); console.log(s); }
export async function launch(kind) {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
  let ctxOpts;
  if (kind === 'iphone') ctxOpts = { ...devices['iPhone 13'], locale: 'he-IL' };
  else if (kind === 'mobile') ctxOpts = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'he-IL' };
  else ctxOpts = { viewport: { width: 1440, height: 900 }, locale: 'he-IL' };
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') log('[console.error]', m.text().slice(0, 300)); });
  page.on('pageerror', e => log('[pageerror]', String(e).slice(0, 300)));
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('_next/static')) log('[http]', r.status(), r.url().slice(0, 140)); });
  return { browser, ctx, page };
}
export async function shot(page, name, full = false) { await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: full }); log('  shot:', name); }
export const assistant = (page) => page.locator('[data-message-role="assistant"]');
export async function waitTurn(page, before, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const n = await assistant(page).count();
    const thinking = await page.locator('[data-testid="assistant-thinking"]').count();
    if (n > before && thinking === 0) { await page.waitForTimeout(400); return Date.now() - t0; }
    await page.waitForTimeout(200);
  }
  log('  !! turn timeout'); return -1;
}
export async function turn(page, action) {
  const before = await assistant(page).count();
  await action();
  const ms = await waitTurn(page, before);
  return ms;
}
export async function lastAssistantText(page) { const c = await assistant(page).count(); if (!c) return ''; return (await assistant(page).nth(c - 1).innerText()).replace(/\s+/g, ' ').trim(); }
export async function say(page, text) {
  await page.locator('[data-testid=studio-input]').fill(text);
  const ms = await turn(page, () => page.locator('[data-testid=studio-send]').click());
  log(`USER: ${text}  (${ms}ms)`);
  log('AI:', (await lastAssistantText(page)).slice(0, 700));
  await dumpLive(page);
}
export async function dumpLive(page) {
  const blocks = page.locator('section[data-block-type][data-answered="false"]');
  const n = await blocks.count();
  for (let i = 0; i < n; i++) {
    const b = blocks.nth(i);
    const t = await b.getAttribute('data-block-type'); const id = await b.getAttribute('data-block-id');
    const txt = (await b.innerText()).replace(/\s+/g, ' ').slice(0, 400);
    log(`  LIVE[${t}#${id}] ${txt}`);
  }
}
export function live(page, type, id) { return page.locator(`section[data-block-type="${type}"]${id ? `[data-block-id="${id}"]` : ''}[data-answered="false"]`).last(); }
export async function dismissConsent(page) {
  const banner = page.getByRole('region', { name: 'הגדרות פרטיות ועוגיות' });
  if (await banner.isVisible().catch(() => false)) { await banner.getByRole('button', { name: 'דחייה' }).click(); }
}
export async function choose(page, blockId, label) {
  const block = live(page, 'choices', blockId);
  const confirm = block.getByRole('button', { name: /אישור הבחירה/ });
  if (await confirm.count()) { await block.getByRole('button', { name: label }).first().click(); const ms = await turn(page, () => confirm.click()); log(`CHOOSE ${blockId}=${label} (${ms}ms)`); }
  else { const ms = await turn(page, () => block.getByRole('button', { name: label }).first().click()); log(`CHOOSE ${blockId}=${label} (${ms}ms)`); }
  log('AI:', (await lastAssistantText(page)).slice(0, 600));
  await dumpLive(page);
}
export function saveLog(name) { fs.writeFileSync(path.join('/home/user/magarit/scripts/review-tmp-ux', name + '.log'), LOG.join('\n')); }
