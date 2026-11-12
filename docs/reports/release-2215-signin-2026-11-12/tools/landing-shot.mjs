// Screenshots of the 2.2.15 Register landing (built site, API stubbed): desktop and phone width.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/iamnaym0ri/rora-release-2215/wt/rora-frontend/package.json')('@playwright/test');
const out = process.argv[2];
const browser = await chromium.launch();
for (const [name, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  await page.route('**/rora/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mode: 'open', available: true, providers: { google: { available: true }, discord: { available: true }, apple: { available: true } } }) }));
  await page.goto('http://localhost:4317/register?via=google&reason=oauth_not_linked', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/register-landing-${name}.png`, fullPage: false });
  console.log(name, await page.locator('.auth-entry-alert').first().innerText().catch(() => '(no alert)'), '| url:', new URL(page.url()).pathname + new URL(page.url()).search);
  await page.close();
}
await browser.close();
