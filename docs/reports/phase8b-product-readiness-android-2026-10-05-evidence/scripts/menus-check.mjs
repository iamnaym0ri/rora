// Owner decisions 2026-10-05 on the A16, live and read-only: the phone menu offers no tweet/post Create and no
// Log out; profiles' "…" sheets offer no Main posts; no Create on Main anywhere in the shell; Settings still has its
// Log out (seen, never pressed). Usage: node menus-check.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const out = { started: new Date().toISOString(), checks: {} };
const s = await attach();
const ev = (expr) => s.eval(expr);
const json = (expr) => ev(`JSON.stringify(${expr})`).then((v) => (v == null ? null : JSON.parse(v)));
const until = async (expr, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const go = async (path, ready) => { await ev(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate')); })()`); await until(ready); await sleep(1200); };
const sheetLabels = () => json(`[...document.querySelectorAll('.main-mobile-action-row')].filter((b) => b.getBoundingClientRect().height > 0).map((b) => b.textContent.trim())`);
const cancelSheet = async () => { await ev(`[...document.querySelectorAll('.main-mobile-action-row.is-cancel')].find((b) => b.getBoundingClientRect().height > 0)?.click()`); await sleep(700); };
const anyCreate = () => json(`({ topCreate: document.querySelectorAll('.main-top-create-btn').length, createOnMain: document.querySelectorAll('[aria-label="Create on Main"]').length, composer: document.querySelectorAll('.main-composer-overlay').length })`);

try {
  await go('/main/feed', `document.querySelector('[aria-label="Open menu"]')`);
  out.checks.feedChrome = await anyCreate();
  await ev(`document.querySelector('[aria-label="Open menu"]').click()`); await sleep(900);
  out.checks.phoneMenu = await sheetLabels();
  await cancelSheet();

  await go('/profile/mr.jj', `document.querySelector('.main-profile-mobile-action.is-more')`);
  await ev(`document.querySelector('.main-profile-mobile-action.is-more').click()`); await sleep(900);
  out.checks.ownProfileSheet = await sheetLabels();
  await cancelSheet();

  await go('/profile/iamnaym0ri', `document.querySelector('.main-profile-mobile-action.is-more')`);
  await ev(`document.querySelector('.main-profile-mobile-action.is-more').click()`); await sleep(900);
  out.checks.otherProfileSheet = await sheetLabels();
  await cancelSheet();

  for (const path of ['/main/overview', '/main/verses', '/main/messages']) {
    await go(path, `document.querySelector('.main-shell-root')`);
    out.checks[`chrome ${path}`] = await anyCreate();
  }

  await go('/settings', `document.querySelector('.main-settings-head-logout, [class*="settings"]')`);
  out.checks.settingsLogout = await json(`(() => { const b = document.querySelector('.main-settings-head-logout'); return b ? { text: b.textContent.trim(), visible: b.getBoundingClientRect().height > 0 } : null; })()`);
  await go('/main/feed', `document.querySelector('[aria-label="Open menu"]')`);
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
