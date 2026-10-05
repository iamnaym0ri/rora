// B-next accessibility checks on the A16 (§7.2 item 4). Records the phone's settings first and restores them
// exactly in `finally`. (1) "Remove animations" (the three animation scales at 0; Chromium's prefers-reduced-motion
// follows the animator scale, read when the WebView process starts, so Rora is relaunched): the query matches, and
// the phone menu sheet opens and closes with fades only. (2) Font scale 2.0 (relaunched): <html data-rora-text-scale>
// is set and key labels do not clip (scrollWidth > clientWidth). Rora's own elements only.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const ACTIVITY = 'com.rorasocial.app/com.rorasocial.trial.MainActivity';
const OUT = process.argv[2];
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString() };
const get = (ns, key) => adb('shell', 'settings', 'get', ns, key).trim();
const setOrDelete = (ns, key, value) => { if (value === 'null') adb('shell', 'settings', 'delete', ns, key); else adb('shell', 'settings', 'put', ns, key, value); };
let ws = null, id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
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
const menuSheetMotion = () => evaluate(`(async () => {
  history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate'));
  await new Promise((r) => setTimeout(r, 2000));
  const b = document.querySelector('[aria-label="Open menu"]'); if (!b) return JSON.stringify({ menu: false });
  b.click(); await new Promise((r) => setTimeout(r, 60));
  const opening = document.getAnimations().map((a) => a.animationName || (a.effect?.getKeyframes?.() || []).map((k) => Object.keys(k).filter((x) => !['offset', 'easing', 'composite', 'computedOffset'].includes(x)).join('+')).join('/')).filter(Boolean);
  const sheet = document.querySelector('.main-mobile-sheet');
  const cs = sheet ? getComputedStyle(sheet) : null;
  await new Promise((r) => setTimeout(r, 700));
  const cancel = [...document.querySelectorAll('.main-mobile-action-row.is-cancel')].pop(); cancel?.click();
  await new Promise((r) => setTimeout(r, 60));
  const closingStyle = sheet ? { transform: sheet.style.transform || null, opacity: sheet.style.opacity || null } : null;
  await new Promise((r) => setTimeout(r, 700));
  return JSON.stringify({ menu: true, reduceQuery: matchMedia('(prefers-reduced-motion: reduce)').matches, opening, sheetTransition: cs?.transitionProperty + ' ' + cs?.transitionDuration, closingStyle, closed: !document.querySelector('.main-mobile-action-row') });
})()`);
const textScaleState = () => evaluate(`(async () => {
  const attr = document.documentElement.getAttribute('data-rora-text-scale');
  history.pushState({}, '', '/profile/mr.jj'); window.dispatchEvent(new PopStateEvent('popstate'));
  await new Promise((r) => setTimeout(r, 4000));
  const clipped = [...document.querySelectorAll('.main-profile-section button, .main-shell-root button, .main-dock button, header button')]
    .filter((b) => b.getBoundingClientRect().width > 0 && b.textContent.trim())
    .filter((b) => b.scrollWidth > b.clientWidth + 1 || (getComputedStyle(b).textOverflow === 'ellipsis' && b.scrollWidth > b.clientWidth))
    .map((b) => b.textContent.trim().slice(0, 24)).slice(0, 12);
  return JSON.stringify({ attr, cssVar: getComputedStyle(document.documentElement).getPropertyValue('--rora-text-scale').trim() || null, clipped });
})()`);

const original = {
  animator: get('global', 'animator_duration_scale'),
  transition: get('global', 'transition_animation_scale'),
  window: get('global', 'window_animation_scale'),
  font: get('system', 'font_scale'),
};
out.original = original;
try {
  // (0) Default, for comparison.
  await relaunch();
  out.default = JSON.parse(await menuSheetMotion() || '{}');
  out.defaultTextScale = JSON.parse(await textScaleState() || '{}');
  // (1) Remove animations.
  adb('shell', 'settings', 'put', 'global', 'animator_duration_scale', '0');
  adb('shell', 'settings', 'put', 'global', 'transition_animation_scale', '0');
  adb('shell', 'settings', 'put', 'global', 'window_animation_scale', '0');
  await relaunch();
  out.reduced = JSON.parse(await menuSheetMotion() || '{}');
  setOrDelete('global', 'animator_duration_scale', original.animator);
  setOrDelete('global', 'transition_animation_scale', original.transition);
  setOrDelete('global', 'window_animation_scale', original.window);
  // (2) Font scale 2.0.
  adb('shell', 'settings', 'put', 'system', 'font_scale', '2.0');
  await relaunch();
  out.largeText = JSON.parse(await textScaleState() || '{}');
} catch (error) { out.error = String(error?.message || error); }
finally {
  setOrDelete('global', 'animator_duration_scale', original.animator);
  setOrDelete('global', 'transition_animation_scale', original.transition);
  setOrDelete('global', 'window_animation_scale', original.window);
  setOrDelete('system', 'font_scale', original.font);
  out.restored = { animator: get('global', 'animator_duration_scale'), transition: get('global', 'transition_animation_scale'), window: get('global', 'window_animation_scale'), font: get('system', 'font_scale') };
  try { await relaunch(); out.afterRestore = JSON.parse(await evaluate(`JSON.stringify({ reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, attr: document.documentElement.getAttribute('data-rora-text-scale') })`) || '{}'); } catch (error) { out.relaunchError = String(error?.message || error); }
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  try { ws?.close(); } catch { /* closed */ }
}
