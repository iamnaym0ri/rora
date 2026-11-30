import { chromium } from 'file:///C:/rw/landing/rora-landing/node_modules/playwright/index.mjs';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
const p = await ctx.newPage(); await p.goto(process.argv[2], { waitUntil: 'networkidle' });
const rows = await p.evaluate(() => [...document.querySelectorAll('main p, main li > span, footer p')].filter((el) => !el.closest('[aria-hidden="true"],[role="img"],dialog,.answer[aria-hidden="true"]') && el.getBoundingClientRect().width > 0).map((el) => ({ fs: parseFloat(getComputedStyle(el).fontSize), cls: el.className, parent: el.parentElement.className, text: el.textContent.trim().slice(0, 40) })).filter((r) => r.fs < 16));
for (const r of rows) console.log(r.fs, '|', r.cls, '|', r.parent, '|', r.text);
await b.close();
