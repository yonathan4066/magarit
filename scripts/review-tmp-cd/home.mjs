import { chromium } from 'playwright';
const OUT = '/home/user/magarit/docs/screenshots/review-round-1/creative';
const consent = JSON.stringify({v:1,necessary:true,analytics:false,marketing:false,at:"2026-12-03T00:00:00Z"});
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
async function ctx(w,h){ const c = await browser.newContext({viewport:{width:w,height:h}, deviceScaleFactor:1, locale:'he-IL'}); await c.addInitScript(v=>{try{localStorage.setItem('magarit:consent',v)}catch{}}, consent); return c; }
for (const [w,h] of [[1440,900],[390,844]]) {
  const c = await ctx(w,h); const p = await c.newPage();
  await p.goto('http://localhost:3100/', {waitUntil:'networkidle'});
  await p.waitForTimeout(1500);
  // daybreak positions
  const tr = await p.evaluate(()=>{ const h=document.getElementById('trust-title'); const sec=h.closest('section'); const r=sec.getBoundingClientRect(); return {top:r.top+scrollY, height:r.height}; });
  console.log(w,'daybreak',tr);
  const trackH = await p.evaluate(()=>{const h=document.getElementById('trust-title'); const t=h.closest('section').children[1]; return t.getBoundingClientRect().height;});
  console.log('trackH', trackH);
  for (const f of [0,0.25,0.45,0.6,0.75,1.0]) {
    await p.evaluate(y=>window.scrollTo(0,y), Math.round(tr.top + f*(trackH - h)));
    await p.waitForTimeout(600);
    await p.screenshot({path:`${OUT}/home-${w}-daybreak-${Math.round(f*100)}.png`});
  }
  // rollout
  const sel = async (id) => p.evaluate((id)=>{const e=document.getElementById(id); return e? e.getBoundingClientRect().top+scrollY : null;}, id);
  const ids = await p.evaluate(()=>[...document.querySelectorAll('section[aria-labelledby]')].map(s=>s.getAttribute('aria-labelledby')));
  console.log(ids);
  for (const id of ids) {
    const y = await sel(id); if (y==null) continue;
    await p.evaluate(y=>window.scrollTo(0,y-80), y);
    await p.waitForTimeout(id==='newway-title'?6000:1500);
    await p.screenshot({path:`${OUT}/home-${w}-sec-${id}.png`});
  }
  await c.close();
}
await browser.close();
