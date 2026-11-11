// Release 2.2.14: proves on the LIVE website (production JavaScript) that the legal pages render an API-served
// interim notice the bundle lacks, before the PhotoDNA variables are set (owner decision 7, gate on the renderer).
// The live API does not serve the notice yet (PhotoDNA off), so the browser's own GET of /rora/main/legal/catalog is
// answered with the REAL live response plus the notice exactly as R′ serves it (photoDnaNotice.js). Control: the real
// response alone → no notice. Every non-GET request is aborted; no account, no session, no write.
//   node renderer-proof.mjs <out dir>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const out = path.resolve(process.argv[2] || '.');
const require = createRequire('/home/iamnaym0ri/projects/rora/rora-frontend/package.json');
const { chromium } = require('@playwright/test');
const SENTENCE = 'Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.';
const NOTICE = { id: 'photodna-hash-check', kind: 'privacy', appliesTo: ['privacy:2026-09-05:067c5d437baa43d7', 'privacy:2026-11-10.r11:d28d9ff3fd6170fe'],
  title: 'PhotoDNA', paragraphs: [SENTENCE], sha256: 'b92c0fe5b2fff5e0a9a3232f9f238b232fffab282418b6450eddd82e973f6867', acceptance: 'none' };
const R11 = encodeURIComponent('privacy:2026-11-10.r11:d28d9ff3fd6170fe');
const CASES = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
];
const PAGES = [['current', 'https://rorasocial.com/privacy#photodna-hash-check'], ['r11', `https://rorasocial.com/legal/upcoming?document=${R11}#photodna-hash-check`]];

const browser = await chromium.launch();
const results = [];
try {
  for (const c of CASES) {
    for (const withNotice of [true, false]) {
      for (const [pageName, url] of PAGES) {
        const context = await browser.newContext({ viewport: c.viewport, isMobile: c.isMobile, hasTouch: c.hasTouch, ...(c.userAgent ? { userAgent: c.userAgent } : {}) });
        const page = await context.newPage();
        let catalogCalls = 0, aborted = 0;
        await page.route('**/*', async (route) => {
          const req = route.request();
          if (req.method() !== 'GET' && req.method() !== 'OPTIONS') { aborted += 1; return route.abort(); }
          if (/^https:\/\/api\.rorasocial\.com\/rora\/main\/legal\/catalog(\?|$)/.test(req.url()) && req.method() === 'GET') {
            catalogCalls += 1;
            const real = await route.fetch();
            const body = await real.json();
            if (withNotice) body.interimNotices = { ...body.interimNotices, [NOTICE.id]: NOTICE };
            return route.fulfill({ response: real, json: body });
          }
          return route.continue();
        });
        await page.goto(url, { waitUntil: 'load', timeout: 60000 });
        await page.waitForTimeout(4000);
        const section = page.locator('section#photodna-hash-check');
        const present = await section.count();
        const r = { case: c.name, page: pageName, servedNotice: withNotice, catalogCalls, abortedNonGet: aborted, sectionPresent: present > 0 };
        if (present) {
          r.active = await section.evaluate((n) => n.classList.contains('is-active'));
          r.title = (await section.locator('h2').innerText()).trim();
          r.textExact = (await section.locator('.legal-prose').innerText()).trim() === SENTENCE;
          r.visible = await section.locator('.legal-prose').isVisible();
        }
        r.horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
        await page.screenshot({ path: path.join(out, `renderer-${c.name}-${pageName}-${withNotice ? 'served' : 'control'}.png`) });
        results.push(r);
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
const pass = results.every((r) => (r.servedNotice
  ? r.sectionPresent && r.active && r.title === 'PhotoDNA' && r.textExact && r.visible && !r.horizontalOverflow
  : !r.sectionPresent) && r.catalogCalls >= 1);
fs.writeFileSync(path.join(out, 'renderer-proof.json'), JSON.stringify({ at: new Date().toISOString(), pass, results }, null, 2) + '\n');
console.log(JSON.stringify({ pass, results }, null, 1));
process.exit(pass ? 0 : 1);
