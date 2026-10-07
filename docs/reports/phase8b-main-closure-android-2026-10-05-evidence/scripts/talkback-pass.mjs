// Main closure L2: real TalkBack (Samsung TalkBack 16.2) operating Rora on the A16. TalkBack is switched on for the
// run and off again in `finally` (the phone's setting was off: services null, enabled 0). Focus is moved the way a
// TalkBack user does by touch (a tap explores: it focuses, it does not activate) and by TalkBack's keyboard keys
// (Alt+Right next, Alt+Left previous, Alt+Enter activate); Back is the system Back key. After each step: a frame
// (read privately, deleted after the review) and Rora's own DOM state (which layer is open, where DOM focus is).
// Usage: node talkback-pass.mjs <out.json> <flow: menu|dm|comments|all>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const SVC = 'com.samsung.android.accessibility.talkback/com.samsung.android.marvin.talkback.TalkBackService';
const FRAMES = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/36af3c69-c49a-4663-9d91-b29b684a8a87/scratchpad/mc/tb';
const OUT = process.argv[2];
const FLOW = process.argv[3] || 'all';
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { flow: FLOW, started: new Date().toISOString(), steps: [] };
let ws, id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
async function attach() {
  const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
}
// Device pixels of an element's centre (CSS px × devicePixelRatio; the WebView fills the screen below the status bar).
const centre = async (selectorJs) => JSON.parse(await evaluate(`(() => { const el = ${selectorJs}; if (!el) return 'null'; const r = el.getBoundingClientRect(); const dpr = window.devicePixelRatio; return JSON.stringify({ x: Math.round((r.left + r.width / 2) * dpr), y: Math.round((r.top + r.height / 2) * dpr + (screen.height * dpr - window.innerHeight * dpr > 0 ? 0 : 0)), w: Math.round(r.width * dpr), h: Math.round(r.height * dpr), dpr }); })()`) || 'null');
const dom = async () => JSON.parse(await evaluate(`JSON.stringify({
  route: location.pathname,
  sheetRows: [...document.querySelectorAll('.main-mobile-action-row')].map((b) => b.textContent.trim()).slice(0, 9),
  dialogs: [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.checkVisibility ? d.checkVisibility() : true).map((d) => d.getAttribute('aria-label') || d.getAttribute('aria-labelledby') || d.className.slice(0, 40)),
  menus: [...document.querySelectorAll('[role="menu"]')].filter((d) => d.checkVisibility ? d.checkVisibility() : true).length,
  active: (() => { const a = document.activeElement; if (!a || a === document.body) return 'body'; return (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 50); })(),
})`) || '{}');
let frameNo = 0;
async function step(label, action) {
  if (action) action();
  await sleep(1600);
  const n = ++frameNo;
  const file = `${FRAMES}/tbp-${String(n).padStart(2, '0')}.png`;
  adb('shell', 'screencap', '-p', `/sdcard/rora-tbp-${n}.png`);
  adb('pull', `/sdcard/rora-tbp-${n}.png`, file);
  adb('shell', 'rm', `/sdcard/rora-tbp-${n}.png`);
  const s = { n, label, at: new Date().toISOString().slice(11, 23) + 'Z', dom: await dom(), frame: file.split('/').pop() };
  out.steps.push(s);
  console.log(JSON.stringify(s));
  return s;
}
const key = (...codes) => () => adb('shell', 'input', 'keycombination', ...codes.map(String));
const tap = (p) => () => adb('shell', 'input', 'tap', String(p.x), String(p.y));
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);

try {
  await attach();
  out.settingsBefore = { services: adb('shell', 'settings', 'get', 'secure', 'enabled_accessibility_services').trim(), enabled: adb('shell', 'settings', 'get', 'secure', 'accessibility_enabled').trim() };
  if (FLOW === 'menu' || FLOW === 'all') {
    await go('/main/feed'); await sleep(3000);
    const menuBtn = await centre(`document.querySelector('[aria-label="Open menu"]')`);
    out.menuButton = menuBtn;
    adb('shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', SVC);
    adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1');
    await sleep(4500);
    await step('TalkBack on (Feed)');
    await step('touch-explore the menu button', tap(menuBtn));
    await step('Alt+Enter: activate', key(57, 66));
    await step('Alt+Right: next item in the sheet', key(57, 22));
    await step('Alt+Right: next item', key(57, 22));
    await step('Back: close the sheet', () => adb('shell', 'input', 'keyevent', '4'));
  }
  if (FLOW === 'dm' || FLOW === 'all') {
    if (FLOW === 'dm') { adb('shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', SVC); adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1'); await sleep(4500); }
    await go('/main/messages'); await sleep(3500);
    const row = await centre(`[...document.querySelectorAll('.main-messages-center .main-chat-row')].filter((r) => r.getBoundingClientRect().top > 300).slice(-2)[0]`);
    out.dmRow = row;
    if (row) {
      await step('touch-explore a message', tap(row));
      await step('Alt+Shift+Enter: long press (actions)', key(57, 59, 66));
      await step('Alt+Right: next in the menu', key(57, 22));
      await step('Back: close the menu', () => adb('shell', 'input', 'keyevent', '4'));
    } else out.dmNote = 'no message row on screen';
  }
  if (FLOW === 'comments' || FLOW === 'all') {
    if (FLOW === 'comments') { adb('shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', SVC); adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1'); await sleep(4500); }
    await go('/main/feed'); await sleep(3500);
    const commentBtn = await centre(`[...document.querySelectorAll('button[aria-label^="Comment"], button[aria-label*="comment"]')].find((b) => { const r = b.getBoundingClientRect(); return r.top > 250 && r.bottom < window.innerHeight - 120; })`);
    out.commentButton = commentBtn;
    if (commentBtn) {
      await step('touch-explore a comment button', tap(commentBtn));
      await step('Alt+Enter: open comments', key(57, 66));
      await step('Alt+Right: next inside the sheet', key(57, 22));
      await step('Back: close the sheet', () => adb('shell', 'input', 'keyevent', '4'));
    } else out.commentsNote = 'no comment button in view';
  }
} catch (error) { out.error = String(error?.message || error); }
finally {
  try { adb('shell', 'settings', 'delete', 'secure', 'enabled_accessibility_services'); } catch { /* gone */ }
  try { adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '0'); } catch { /* gone */ }
  await sleep(1500);
  out.settingsAfter = { services: adb('shell', 'settings', 'get', 'secure', 'enabled_accessibility_services').trim(), enabled: adb('shell', 'settings', 'get', 'secure', 'accessibility_enabled').trim(), front: (adb('shell', 'dumpsys', 'activity', 'activities').match(/topResumedActivity=ActivityRecord\{[^ ]+ [^ ]+ ([^ }]+)/) || [])[1] || 'unknown' };
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ settingsBefore: out.settingsBefore, settingsAfter: out.settingsAfter, error: out.error || null, menuButton: out.menuButton || null, dmRow: out.dmRow || null, commentButton: out.commentButton || null }));
  try { ws?.close(); } catch { /* closed */ }
}
