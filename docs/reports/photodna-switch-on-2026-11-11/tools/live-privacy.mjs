// Step 4: the REAL live site and API (no interception): /privacy and the r11 reader show the PhotoDNA notice.
// Every non-GET request is aborted; no account.
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/rora-frontend/package.json');
const { chromium } = require('@playwright/test');
const SENTENCE = 'Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.';
const R11 = encodeURIComponent('privacy:2026-11-10.r11:d28d9ff3fd6170fe');
const browser = await chromium.launch(); const results = [];
for (const [name, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
  for (const [page, url] of [['current', 'https://rorasocial.com/privacy#photodna-hash-check'], ['r11', `https://rorasocial.com/legal/upcoming?document=${R11}#photodna-hash-check`]]) {
    const ctx = await browser.newContext(opts); const p = await ctx.newPage();
    await p.route('**/*', (route) => (route.request().method() === 'GET' || route.request().method() === 'OPTIONS' ? route.continue() : route.abort()));
    await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(4000);
    const s = p.locator('section#photodna-hash-check'); const present = await s.count() > 0;
    const r = { view: name, page, present };
    if (present) { r.active = await s.evaluate((n) => n.classList.contains('is-active')); r.title = (await s.locator('h2').innerText()).trim(); r.textExact = (await s.locator('.legal-prose').innerText()).trim() === SENTENCE; }
    await p.screenshot({ path: `live-${name}-${page}.png` }); results.push(r); await ctx.close();
  }
}
await browser.close();
const pass = results.every((r) => r.present && r.active && r.title === 'PhotoDNA' && r.textExact);
console.log(JSON.stringify({ at: new Date().toISOString(), pass, results }));
process.exit(pass ? 0 : 1);
