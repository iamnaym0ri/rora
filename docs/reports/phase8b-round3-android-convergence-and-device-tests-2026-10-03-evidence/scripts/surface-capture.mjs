// PRIVATE captures of app surfaces for a pixel comparison across builds (deleted by screen-compare.mjs compare).
// Modes: feed (Feed at the top), comments (the first media card's comments sheet, opened by a real tap and
// closed again), settings (Settings > notifications section). Prints focus facts for the comments sheet.
// Usage: node surface-capture.mjs <mode> <name>
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [mode, name] = process.argv.slice(2);
// The app must be in front: a backgrounded WebView stalls requests and timers.
const focusLine = adb('shell', 'dumpsys', 'window').split('\n').find((line) => line.includes('mCurrentFocus=')) || '';
if (!focusLine.includes('com.rorasocial.app')) { console.log(JSON.stringify({ error: 'Rora is not in front' })); process.exit(2); }
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const evaluate = (expression) => new Promise((r) => { const n = ++id; pending.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
const shot = () => { adb('shell', 'screencap', '-p', '/sdcard/rora-cmp.png'); adb('pull', '/sdcard/rora-cmp.png', `${SP}/private/${name}.png`); adb('shell', 'rm', '-f', '/sdcard/rora-cmp.png'); };
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
const scrollTop = () => evaluate(`(() => { for (const el of document.querySelectorAll('*')) { if (el.scrollTop > 0) el.scrollTop = 0; } window.scrollTo(0, 0); })()`);
const facts = {};
if (mode === 'feed' || mode === 'comments') {
  await go('/main/feed'); await sleep(5000); await scrollTop(); await sleep(2500);
  if (mode === 'comments') {
    const spot = JSON.parse(await evaluate(`(() => {
      const all = [...document.querySelectorAll('.main-media-tile-action')].filter((x) => x.checkVisibility() && /comment/i.test(x.getAttribute('aria-label') || ''));
      let b = all.find((x) => { const q = x.getBoundingClientRect(); return q.top > 90 && q.bottom < innerHeight - 140; });
      if (!b && all[0]) { all[0].scrollIntoView({ block: 'center' }); b = all[0]; }
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) });
    })()`));
    if (!spot) { console.log(JSON.stringify({ error: 'no comment button' })); process.exit(1); }
    adb('shell', 'input', 'tap', String(spot.x), String(spot.y));
    await sleep(2500);
    facts.open = JSON.parse(await evaluate(`(() => {
      const sheet = document.querySelector('.main-media-tile-comments.is-open .main-media-tile-comments-inner');
      const a = document.activeElement;
      return JSON.stringify({ sheetOpen: Boolean(sheet), role: sheet?.getAttribute('role') || null, name: sheet?.getAttribute('aria-label') || null, focusInSheet: Boolean(sheet && sheet.contains(a)), focus: a?.textContent?.trim().slice(0, 20) || a?.tagName, inertSiblings: sheet ? [...sheet.parentElement.parentElement.children].filter((c) => c !== sheet.parentElement && c.inert).length : null });
    })()`));
  }
  await sleep(500);
  shot();
  if (mode === 'comments' && facts.open?.sheetOpen) {
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await sleep(1500);
    facts.afterBack = JSON.parse(await evaluate(`JSON.stringify({ sheetOpen: Boolean(document.querySelector('.main-media-tile-comments.is-open')), route: location.pathname, focus: document.activeElement?.getAttribute?.('aria-label') || document.activeElement?.tagName, inertLeft: [...document.querySelectorAll('[inert]')].length })`));
  }
} else if (mode === 'settings') {
  await go('/settings?section=notifications'); await sleep(4000);
  facts.settings = await evaluate(`(() => {
    const n = document.querySelector('[role=switch][aria-label="Phone notifications"]') ? null : [...document.querySelectorAll('button, a, [role=button]')].find((b) => b.checkVisibility() && /^notifications/i.test((b.textContent || '').trim()));
    if (n) n.click();
    return n ? 'opened notifications section' : (document.querySelector('[role=switch][aria-label="Phone notifications"]') ? 'section shown' : 'no notifications entry: ' + location.pathname + location.search);
  })()`);
  await sleep(2500);
  await scrollTop(); await sleep(800);
  facts.switch = await evaluate(`(() => { const s = document.querySelector('[role=switch][aria-label="Phone notifications"]'); return s ? JSON.stringify({ describedby: s.getAttribute('aria-describedby'), checked: s.getAttribute('aria-checked') }) : 'no switch'; })()`);
  shot();
}
ws.close();
adb('forward', '--remove', 'tcp:9222');
console.log(JSON.stringify({ captured: name, mode, ...facts }));
