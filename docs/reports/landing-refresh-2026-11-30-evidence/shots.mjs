// Screenshots: first screen + full page at 390x844 (DPR 2, mobile) and 1440x900, reduced motion, fonts loaded.
//   node shots.mjs <url> <outDir> <prefix>
import { mkdirSync } from 'node:fs';
import { chromium } from 'file:///C:/rw/landing/rora-landing/node_modules/playwright/index.mjs';
const [url, outDir, prefix] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
for (const [w, h, m] of [[390, 844, true], [1440, 900, false]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: m, hasTouch: m, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  // Load every lazy image before the full-page capture.
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(400);
  const size = m ? '390x844' : '1440x900';
  await p.screenshot({ path: `${outDir}/${prefix}-${size}-first-screen.png` });
  await p.screenshot({ path: `${outDir}/${prefix}-${size}-full-page.png`, fullPage: true });
  console.log(size, 'height', await p.evaluate(() => document.documentElement.scrollHeight));
  await ctx.close();
}
await browser.close();
