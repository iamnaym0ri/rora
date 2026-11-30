// Page weight: bytes on the wire (CDP encodedDataLength) for the first load and after a full scroll, phone and desktop.
//   node weight.mjs <url> <label>
import { chromium } from 'file:///C:/rw/landing/rora-landing/node_modules/playwright/index.mjs';
const [url, label] = process.argv.slice(2);
const browser = await chromium.launch();
const result = {};
for (const [w, h, m] of [[390, 844, true], [1440, 900, false]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: m, hasTouch: m, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const rows = new Map();
  cdp.on('Network.responseReceived', (e) => rows.set(e.requestId, { url: e.response.url, type: e.type, bytes: 0 }));
  cdp.on('Network.loadingFinished', (e) => { const r = rows.get(e.requestId); if (r) r.bytes = e.encodedDataLength; });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const sum = () => { const list = [...rows.values()]; const by = {}; for (const r of list) by[r.type] = (by[r.type] || 0) + r.bytes; return { kb: +(list.reduce((a, r) => a + r.bytes, 0) / 1000).toFixed(1), requests: list.length, byType: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, +(v / 1000).toFixed(1)])) }; };
  const first = sum();
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  const full = sum();
  result[`${w}`] = { first, full };
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify({ label, url, ...result }));
