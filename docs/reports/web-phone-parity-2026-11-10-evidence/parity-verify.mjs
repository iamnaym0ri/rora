// Verify web-phone parity in a real browser: the built website (local, API blocked) at phone, tablet
// and desktop sizes, plus the live 2.2.13 website at phone size as "before". Read-only.
import { build, preview } from 'file:///C:/rw/phone-freeze/rora-frontend/node_modules/vite/dist/node/index.js';
import { chromium } from 'file:///C:/rw/phone-freeze/rora-frontend/node_modules/@playwright/test/index.mjs';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const frontend = 'C:/rw/phone-freeze/rora-frontend';
const shots = process.argv[2];
mkdirSync(shots, { recursive: true });
const out = mkdtempSync(path.join(os.tmpdir(), 'rora-parity-'));
const env = mkdtempSync(path.join(os.tmpdir(), 'rora-parity-env-'));
process.chdir(frontend);
for (const k of Object.keys(process.env)) if (/^(VITE_|RORA_)/.test(k)) delete process.env[k];
process.env.VITE_BACKEND_URL = 'https://api.rorasocial.com';
await build({ configFile: path.join(frontend, 'vite.config.js'), mode: 'production', envDir: env, logLevel: 'error', build: { outDir: out, emptyOutDir: true } });
const server = await preview({ root: frontend, configFile: false, logLevel: 'error', build: { outDir: out }, preview: { port: 0, host: '127.0.0.1' } });
const base = server.resolvedUrls.local[0];
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-A166U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const cases = [
  { name: 'iphone-390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE },
  { name: 'android-412', viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: ANDROID },
  { name: 'tablet-820', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  { name: 'desktop-1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
];
const browser = await chromium.launch();
const probe = () => {
  const html = document.documentElement;
  const vis = sel => { const el = document.querySelector(sel); return el ? getComputedStyle(el).display !== 'none' : null; };
  const toaster = document.getElementById('_rht_toaster');
  return {
    dataRoraApp: html.hasAttribute('data-rora-app'), platform: html.getAttribute('data-rora-platform'), webPhone: html.hasAttribute('data-rora-web-phone'),
    viewport: document.querySelector('meta[name=viewport]')?.content,
    toasterShown: toaster ? getComputedStyle(toaster).display !== 'none' : 'absent',
    noticeHostMounted: Boolean(document.querySelector('[data-rora-web-phone-notices]')),
    loginViewSwitchShown: vis('.login-view-switch'), loginShowcaseShown: vis('.login-showcase-side'),
    loginColumns: (() => { const el = document.querySelector('.login-layout'); return el ? getComputedStyle(el).gridTemplateColumns : null; })(),
  };
};
const results = {};
for (const c of cases) {
  const context = await browser.newContext({ viewport: c.viewport, isMobile: c.isMobile, hasTouch: c.hasTouch, userAgent: c.userAgent, deviceScaleFactor: 1 });
  const page = await context.newPage();
  // Read-only pass-through so the page renders as it does live: GET requests to the public API are
  // fetched from Node and answered with CORS for the local origin; anything else is aborted.
  await page.route(url => !url.href.startsWith(base), async r => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': new URL(base).origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': req.headers()['access-control-request-headers'] || '*', 'access-control-allow-methods': 'GET' } });
    if (req.method() !== 'GET' || !req.url().startsWith('https://api.rorasocial.com/')) return r.abort();
    try { const res = await r.fetch({ headers: { ...req.headers(), origin: 'https://app.rorasocial.com' } }); return r.fulfill({ response: res, headers: { ...res.headers(), 'access-control-allow-origin': new URL(base).origin, 'access-control-allow-credentials': 'true' } }); } catch { return r.abort(); }
  });
  await page.goto(new URL('/login', base).href, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  results[c.name] = await page.evaluate(probe);
  if (c.name !== 'desktop-1440') await page.screenshot({ path: path.join(shots, `after-${c.name}-login.png`) });
  await context.close();
}
// Before: the live 2.2.13 website at iPhone size (public page, read-only).
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto('https://app.rorasocial.com/login', { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(3000);
  results['live-before-iphone-390'] = await page.evaluate(probe);
  await page.screenshot({ path: path.join(shots, 'before-live-iphone-390-login.png') });
  await context.close();
}
await browser.close();
await server.close();
rmSync(out, { recursive: true, force: true });
rmSync(env, { recursive: true, force: true });
console.log(JSON.stringify(results, null, 1));
