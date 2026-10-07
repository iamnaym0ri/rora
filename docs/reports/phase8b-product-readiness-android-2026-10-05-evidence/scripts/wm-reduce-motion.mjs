// W-M M7 (comments Reduce Motion) on the A16: Feed comments and the inbox panel measured at normal motion, then with
// Android's "Remove animations" (the three animator scales 0; Rora relaunched so the WebView reads it), then the
// settings restored exactly and Rora relaunched again. Read-only in the app (panels opened and closed).
// Usage: node wm-reduce-motion.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { ADB, adb, attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const PKG = 'com.rorasocial.app';
const out = { started: new Date().toISOString() };
const get = (ns, key) => adb('shell', 'settings', 'get', ns, key).trim();
const setOrDelete = (ns, key, value) => (value === 'null' ? adb('shell', 'settings', 'delete', ns, key) : adb('shell', 'settings', 'put', ns, key, value));
const relaunch = async () => {
  adb('shell', 'am', 'force-stop', PKG);
  await sleep(800);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(9000);
};
const MEASURE = `(async () => {
  const run = () => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.transitionProperty || a.animationName);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const res = { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches };
  const ib = document.querySelector('[aria-label^="Open inbox"]');
  if (ib) { ib.click(); await wait(30); const cs = getComputedStyle(document.querySelector('.main-inbox-overlay')); res.inboxOpen = { running: run(), transition: cs.transitionProperty + ' / ' + cs.transitionDuration }; await wait(700); document.querySelector('.main-inbox-overlay .main-icon-btn.is-close, .main-inbox-overlay [aria-label="Close inbox"]')?.click(); await wait(30); res.inboxClose = run(); await wait(700); }
  const c = [...document.querySelectorAll('button[aria-label*="omment"]')].find((b) => b.getClientRects().length);
  if (c) { c.click(); await wait(30); const el = document.querySelector('.main-media-tile-comments'); if (el) { const cs = getComputedStyle(el); res.commentsOpen = { running: run(), transition: cs.transitionProperty + ' / ' + cs.transitionDuration, animation: cs.animationName + ' ' + cs.animationDuration }; } else res.commentsOpen = 'no comments panel'; await wait(700); document.querySelector('.main-media-tile-comments [aria-label*="lose"]')?.click(); await wait(30); res.commentsClose = run(); await wait(700); }
  else res.commentsOpen = 'no comment button on the Feed';
  return JSON.stringify(res);
})()`;
const measureOnFeed = async (label) => {
  const s = await attach();
  try {
    await s.eval(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
    await sleep(3500);
    out[label] = JSON.parse(await s.eval(MEASURE));
  } finally { s.close(); }
};

const original = { animator: get('global', 'animator_duration_scale'), transition: get('global', 'transition_animation_scale'), window: get('global', 'window_animation_scale') };
out.original = original;
try {
  await measureOnFeed('normalMotion');
  for (const k of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) adb('shell', 'settings', 'put', 'global', k, '0');
  await relaunch();
  await measureOnFeed('removeAnimations');
} catch (err) { out.error = String(err?.stack || err); }
finally {
  setOrDelete('global', 'animator_duration_scale', original.animator);
  setOrDelete('global', 'transition_animation_scale', original.transition);
  setOrDelete('global', 'window_animation_scale', original.window);
  out.restored = { animator: get('global', 'animator_duration_scale'), transition: get('global', 'transition_animation_scale'), window: get('global', 'window_animation_scale') };
  try { await relaunch(); const s = await attach(); out.afterRestore = JSON.parse(await s.eval(`JSON.stringify({ reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, route: location.pathname })`)); s.close(); } catch (error) { out.relaunchError = String(error?.message || error); }
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
void ADB;
