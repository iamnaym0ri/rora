// Accessibility batch on the A16 (merge 20480424): text scale, clipping, reachability, reduced motion.
// Records the phone's font and animation settings first and restores them exactly in `finally`.
// For font scale 1.0, 1.3 and 2.0 (Rora relaunched each time; the WebView reads them at start):
//   A  <html data-rora-text-scale> and --rora-text-scale
//   B  a declared text-size-adjust (iOS's mechanism) is the whole scale, followed live, never stacked; put back
//   C  clipping (scrollWidth > clientWidth) on Verse Hub, own profile and Settings; C4 Settings rows reachable
// Then "Remove animations" (three animator scales 0, relaunched): D  the inbox panel and Feed comments fade only;
// the phone menu sheet as before. And D at normal motion for comparison. Rora's own elements only. Tier: live.
// Usage: node a11y-device-check.mjs <out.json>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { ADB, PKG, ACTIVITY, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const out = { started: new Date().toISOString(), scales: {} };
const get = (ns, key) => adb('shell', 'settings', 'get', ns, key).trim();
const setOrDelete = (ns, key, value) => { if (value === 'null') adb('shell', 'settings', 'delete', ns, key); else adb('shell', 'settings', 'put', ns, key, value); };
let ws = null, id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 20000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const evalJson = async (expression) => { const v = await evaluate(expression); try { return JSON.parse(v); } catch { return { raw: v ?? null }; } };
async function relaunch() {
  try { ws?.close(); } catch { /* closed */ }
  adb('shell', 'am', 'force-stop', PKG);
  await sleep(800);
  adb('shell', 'am', 'start', '-W', '-n', ACTIVITY);
  for (let i = 0; i < 60; i += 1) {
    try {
      const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
          await sleep(6000);
          return pid;
        }
      }
    } catch { /* not yet */ }
    await sleep(300);
  }
  throw new Error('relaunch: no DevTools');
}
const go = (path, wait = 3500) => evaluate(`(async () => { history.pushState({}, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate')); await new Promise((r) => setTimeout(r, ${wait})); return location.pathname; })()`);

const A = () => evalJson(`JSON.stringify({ attr: document.documentElement.getAttribute('data-rora-text-scale'), cssVar: getComputedStyle(document.documentElement).getPropertyValue('--rora-text-scale').trim() || null, inline: document.documentElement.style.webkitTextSizeAdjust || '', width: innerWidth, dpr: devicePixelRatio })`);
const B = () => evalJson(`(async () => { const r = document.documentElement, f = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const before = r.getAttribute('data-rora-text-scale'); r.style.webkitTextSizeAdjust = '150%'; await f(); const declared = r.getAttribute('data-rora-text-scale'); r.style.webkitTextSizeAdjust = ''; await f(); return JSON.stringify({ before, declared, after: r.getAttribute('data-rora-text-scale') }); })()`);
const CLIP = `(() => { const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => ({ t: e.textContent.trim().slice(0, 24), font: getComputedStyle(e).fontSize, fits: e.scrollWidth <= e.clientWidth + 1, over: Math.max(0, e.scrollWidth - e.clientWidth) })); return JSON.stringify({
  hubTabs: q('.main-verses-mobile-tab span'), tabDir: document.querySelector('.main-verses-mobile-tab') && getComputedStyle(document.querySelector('.main-verses-mobile-tab')).flexDirection,
  enter: q('.main-verses-mobile-enter'), stats: q('.main-profile-count-row span'),
  statCols: document.querySelector('.main-profile-count-row') && getComputedStyle(document.querySelector('.main-profile-count-row')).gridTemplateColumns.split(' ').length,
  deck: q('.profile-activity-deck-tab-label'), streamTabs: q('.main-profile-tabs button'), actions: q('.main-profile-mobile-action span'), rail: q('.main-settings-rail-label') }); })()`;
const C4 = () => evalJson(`(async () => { const b = document.querySelector('.main-settings-body'); const last = [...document.querySelectorAll('.main-settings-rail-btn')].pop(); if (!b || !last) return JSON.stringify({ missing: true }); const s = { overflowY: getComputedStyle(b).overflowY, scrollable: b.scrollHeight > b.clientHeight + 1, lastLabel: last.textContent.trim().slice(0, 30) }; b.scrollTop = b.scrollHeight; await new Promise((r) => setTimeout(r, 250)); s.lastBottom = Math.round(last.getBoundingClientRect().bottom); s.vh = innerHeight; s.dockTop = Math.round(document.querySelector('.main-dock, .main-mobile-dock')?.getBoundingClientRect().top || innerHeight); b.scrollTop = 0; return JSON.stringify(s); })()`);
const D = () => evalJson(`(async () => { const run = () => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.transitionProperty || a.animationName); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const out = { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }; const ib = document.querySelector('[aria-label^="Open inbox"]'); if (ib) { ib.click(); await wait(30); let cs = getComputedStyle(document.querySelector('.main-inbox-overlay')); out.inboxOpen = { running: run(), transition: cs.transitionProperty + ' / ' + cs.transitionDuration }; await wait(600); const close = document.querySelector('.main-inbox-overlay [aria-label="Close inbox"]'); close?.click(); await wait(30); out.inboxClose = run(); await wait(600); } const c = [...document.querySelectorAll('button[aria-label*="omment"]')].find((b) => b.getClientRects().length); if (c) { c.click(); await wait(30); const el = document.querySelector('.main-media-tile-comments'); if (el) { const cs = getComputedStyle(el); out.comments = { running: run(), transition: cs.transitionProperty + ' / ' + cs.transitionDuration, animation: cs.animationName + ' ' + cs.animationDuration }; } await wait(600); document.querySelector('.main-media-tile-comments [aria-label*="lose"]')?.click(); await wait(600); } else out.comments = 'no comment button on the feed'; return JSON.stringify(out); })()`);
const menuSheet = () => evalJson(`(async () => { const b = document.querySelector('[aria-label="Open menu"]'); if (!b) return JSON.stringify({ menu: false }); b.click(); await new Promise((r) => setTimeout(r, 60)); const opening = document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.transitionProperty || a.animationName); await new Promise((r) => setTimeout(r, 700)); [...document.querySelectorAll('.main-mobile-action-row.is-cancel')].pop()?.click(); await new Promise((r) => setTimeout(r, 700)); return JSON.stringify({ opening, closed: !document.querySelector('.main-mobile-action-row') }); })()`);

const original = {
  animator: get('global', 'animator_duration_scale'),
  transition: get('global', 'transition_animation_scale'),
  window: get('global', 'window_animation_scale'),
  font: get('system', 'font_scale'),
};
out.original = original;
try {
  for (const scale of ['1.0', '1.3', '2.0']) {
    adb('shell', 'settings', 'put', 'system', 'font_scale', scale);
    await relaunch();
    const r = { A: await A(), B: await B() };
    await go('/main/verses'); r.verses = await evalJson(CLIP);
    await go('/profile/mr.jj', 4500); r.profile = await evalJson(CLIP);
    await go('/settings'); r.settings = await evalJson(CLIP); r.C4 = await C4();
    out.scales[scale] = r;
    console.log(scale, JSON.stringify(r.A), JSON.stringify(r.B));
  }
  setOrDelete('system', 'font_scale', original.font);
  await relaunch();
  await go('/main/feed'); out.motionDefault = { D: await D(), menu: await menuSheet() };
  adb('shell', 'settings', 'put', 'global', 'animator_duration_scale', '0');
  adb('shell', 'settings', 'put', 'global', 'transition_animation_scale', '0');
  adb('shell', 'settings', 'put', 'global', 'window_animation_scale', '0');
  await relaunch();
  await go('/main/feed'); out.motionReduced = { D: await D(), menu: await menuSheet() };
} catch (error) { out.error = String(error?.stack || error); }
finally {
  setOrDelete('global', 'animator_duration_scale', original.animator);
  setOrDelete('global', 'transition_animation_scale', original.transition);
  setOrDelete('global', 'window_animation_scale', original.window);
  setOrDelete('system', 'font_scale', original.font);
  out.restored = { animator: get('global', 'animator_duration_scale'), transition: get('global', 'transition_animation_scale'), window: get('global', 'window_animation_scale'), font: get('system', 'font_scale') };
  try { await relaunch(); out.afterRestore = await evalJson(`JSON.stringify({ reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, attr: document.documentElement.getAttribute('data-rora-text-scale') })`); } catch (error) { out.relaunchError = String(error?.message || error); }
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  try { ws?.close(); } catch { /* closed */ }
}
