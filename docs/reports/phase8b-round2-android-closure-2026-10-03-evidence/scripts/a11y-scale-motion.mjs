// Round 2 A4 accessibility, isolated (no owner), on the A16:
//  1. Large text: system font_scale 1.3. The activity does not handle fontScale, so it is recreated, and the new
//     WebView takes the system scale as its text zoom (the app never overrides it).
//  2. Display size: wm density 510 (from 450; "larger"), font scale back at 1.0.
//  Per main screen and per setting: a 16px probe's rendered height, the viewport, horizontal overflow, text cut off
//  with no ellipsis (overflow hidden), dock fit, and the composer's send button in view.
//  3. Reduced motion: the three animation scales at 0 ("Remove animations") -> prefers-reduced-motion, and running
//     animations right after a dock section switch, against the default.
// The originals are restored in all cases (font_scale, density override, animation scales). Element classes and
// numbers only; no page text is recorded.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const q = (...a) => { try { return adb(...a); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, id = 0; const pending = new Map();
async function attach() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const pid = q('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          if (ws) { try { ws.close(); } catch { /* gone */ } }
          ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
          const ready = await evaluate('document.readyState');
          if (ready === 'complete') return true;
        }
      }
    } catch { /* not ready */ }
    await sleep(700);
  }
  return false;
}
const send = (method, params = {}) => new Promise((r) => { if (!ws) { r({}); return; } const n = ++id; const t = setTimeout(() => { pending.delete(n); r({}); }, 8000); pending.set(n, (m) => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return 1; })()`);
const METRICS = `JSON.stringify((() => {
  const probe = document.createElement('span'); probe.textContent = 'Xg';
  probe.style.cssText = 'position:fixed;left:-999px;top:0;font-size:16px;line-height:normal;';
  document.body.appendChild(probe); const h = probe.getBoundingClientRect().height; probe.remove();
  let hardClipped = 0, truncated = 0; const classes = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!e.checkVisibility() || !e.getClientRects().length) continue;
    const cs = getComputedStyle(e);
    const overX = e.scrollWidth > e.clientWidth + 1 && /hidden|clip/.test(cs.overflowX);
    const overY = e.clientHeight > 0 && e.scrollHeight > e.clientHeight + 2 && /hidden|clip/.test(cs.overflowY);
    if (!overX && !overY) continue;
    if (cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')) { truncated += 1; continue; }
    hardClipped += 1; classes.add(e.tagName.toLowerCase() + '.' + String(e.className || '').split(/\\s+/).filter(Boolean).slice(0, 2).join('.'));
  }
  const dock = document.querySelector('nav, [class*=dock]'); const dr = dock?.getBoundingClientRect();
  const sendBtn = document.querySelector('.main-chat-send-btn'); const sr = sendBtn?.getBoundingClientRect();
  return {
    route: location.pathname, line16px: Math.round(h * 10) / 10, viewport: innerWidth + 'x' + innerHeight, dpr: devicePixelRatio,
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    hardClipped, truncatedWithEllipsis: truncated, clippedClasses: [...classes].slice(0, 8),
    dockInView: dr ? dr.top >= 0 && dr.bottom <= innerHeight + 1 : null,
    dockLabelsCut: dock ? [...dock.querySelectorAll('*')].filter((x) => x.childElementCount === 0 && x.textContent.trim() && x.scrollWidth > x.clientWidth + 1).length : null,
    sendButtonInView: sr ? sr.top >= 0 && sr.bottom <= innerHeight + 1 && sr.right <= innerWidth + 1 : null,
  };
})())`;
async function screens(label) {
  const rows = [];
  for (const path of ['/main/feed', '/main/messages', '/main/verses', '/main/overview', '/profile/mr.jj', '/settings']) {
    await go(path); await sleep(2200);
    rows.push(JSON.parse(await evaluate(METRICS) || '{}'));
  }
  await go('/main/messages'); await sleep(2000);
  await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => /missMakim4|iamnaym0ri/i.test(x.innerText)); (r?.querySelector('.main-thread-row-body') || r)?.click(); return Boolean(r); })()`);
  await sleep(2500);
  rows.push({ ...JSON.parse(await evaluate(METRICS) || '{}'), route: 'conversation' });
  await go('/main/feed'); await sleep(1500);
  return { label, rows };
}
const orig = {
  font_scale: q('shell', 'settings', 'get', 'system', 'font_scale').trim(),
  density: q('shell', 'wm', 'density'),
  animator_duration_scale: q('shell', 'settings', 'get', 'global', 'animator_duration_scale').trim(),
  transition_animation_scale: q('shell', 'settings', 'get', 'global', 'transition_animation_scale').trim(),
  window_animation_scale: q('shell', 'settings', 'get', 'global', 'window_animation_scale').trim(),
};
const densityOverride = (orig.density.match(/Override density: (\d+)/) || [])[1] || null;
const out = { originals: { ...orig, density: densityOverride ? `override ${densityOverride}` : 'physical, no override' } };
const motion = async () => {
  await go('/main/feed'); await sleep(1500);
  const reduce = await evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`);
  await evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => /messages/i.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return 1; })()`);
  await sleep(60);
  const running = await evaluate(`document.getAnimations().filter((a) => a.playState === 'running').length`);
  await sleep(1200);
  return { prefersReducedMotion: reduce, runningAnimationsAfterSwitch: running };
};
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  out.baseline = await screens('font 1.0, density 450');
  out.motionDefault = await motion();
  // 1. Large text.
  q('shell', 'settings', 'put', 'system', 'font_scale', '1.3');
  await sleep(6000); await attach(); await sleep(3000);
  out.largeText = await screens('font 1.3, density 450');
  q('shell', 'settings', 'put', 'system', 'font_scale', orig.font_scale || '1.0');
  await sleep(6000); await attach(); await sleep(2000);
  // 2. Display size.
  q('shell', 'wm', 'density', '510');
  await sleep(5000); await attach(); await sleep(2500);
  out.largeDisplay = await screens('font 1.0, density 510');
  if (densityOverride) q('shell', 'wm', 'density', densityOverride); else q('shell', 'wm', 'density', 'reset');
  await sleep(5000); await attach(); await sleep(2000);
  // 3. Reduced motion.
  for (const k of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) q('shell', 'settings', 'put', 'global', k, '0');
  await sleep(2500);
  out.motionReducedLive = await motion();
  await evaluate('location.reload(); 1'); await sleep(7000); await attach(); await sleep(2500);
  out.motionReducedAfterReload = await motion();
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  q('shell', 'settings', 'put', 'system', 'font_scale', orig.font_scale && orig.font_scale !== 'null' ? orig.font_scale : '1.0');
  if (densityOverride) q('shell', 'wm', 'density', densityOverride); else q('shell', 'wm', 'density', 'reset');
  for (const k of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) {
    if (!orig[k] || orig[k] === 'null') q('shell', 'settings', 'delete', 'global', k); else q('shell', 'settings', 'put', 'global', k, orig[k]);
  }
  await sleep(5000);
  out.restored = {
    font_scale: q('shell', 'settings', 'get', 'system', 'font_scale').trim(),
    density: q('shell', 'wm', 'density').replace(/\s+/g, ' ').trim(),
    animator_duration_scale: q('shell', 'settings', 'get', 'global', 'animator_duration_scale').trim(),
    transition_animation_scale: q('shell', 'settings', 'get', 'global', 'transition_animation_scale').trim(),
    window_animation_scale: q('shell', 'settings', 'get', 'global', 'window_animation_scale').trim(),
  };
  if (await attach()) { await sleep(1500); out.restored.motion = await motion(); out.restored.feed = JSON.parse(await evaluate(METRICS) || '{}'); }
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
