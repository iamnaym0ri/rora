// 2.2.19z.19 live legal checks (read-only, signed out): /privacy /terms /child-safety /contact at 390 and 1440 on
// rorasocial.com. Records the static HTML's revision line (what a crawler / no-JS reader gets), the rendered page's
// heading and revision line after the app loads, CSP violations (securitypolicyviolation + console), and a screenshot.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/rora-release-2219n/wt/rora-frontend/package.json');
const { chromium } = require('@playwright/test');
const out = '/home/iamnaym0ri/rora-release-2219z19/web';
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const browser = await chromium.launch();
const results = [];
try {
  for (const path of ['/privacy', '/terms', '/child-safety', '/contact']) {
    const raw = await (await fetch(`https://rorasocial.com${path}`, { headers: { 'cache-control': 'no-cache' } })).text();
    const staticLine = raw.match(/<p>(Version [^<]*|Last updated [^<]*)/)?.[1] || null;
    for (const [label, viewport, ua, mobile] of [['390', { width: 390, height: 844 }, iphone, true], ['1440', { width: 1440, height: 900 }, undefined, false]]) {
      const ctx = await browser.newContext({ viewport, userAgent: ua, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 3 : 1 });
      const page = await ctx.newPage();
      const csp = [];
      page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 160)); });
      await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); });
      const res = await page.goto(`https://rorasocial.com${path}`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForTimeout(2500);
      const text = await page.evaluate(() => document.body.innerText);
      const h1 = await page.evaluate(() => document.querySelector('h1')?.textContent?.trim() || null);
      const rendered = text.match(/Version [0-9a-z.-]+\. (Effective [0-9-]+\.|Prepared[^\n]*)/)?.[0] || text.match(/Last updated [0-9-]+/)?.[0] || null;
      const violations = [...csp, ...(await page.evaluate(() => window.__csp))];
      await page.screenshot({ path: `${out}/shots/${path.slice(1)}-${label}.png` });
      results.push({ path, viewport: label, http: res.status(), h1, staticLine, rendered, loading: /Loading the version in effect/.test(text), cspViolations: violations.length, violations: violations.slice(0, 5) });
      await ctx.close();
    }
  }
} finally { await browser.close(); }
fs.writeFileSync(`${out}/live-legal.json`, JSON.stringify({ at: new Date().toISOString(), results }, null, 2) + '\n');
for (const r of results) console.log(JSON.stringify(r));
