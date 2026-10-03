// Round 2 A4: why the gesture-navigation back swipe took Rora home from a profile (gesture-back-test run 3). In
// gesture mode, on a profile opened from a conversation: (a) does the swipe reach the app's backButton listener, and
// what did Android decide (WM Shell back-navigation log lines: type only); (b) the Back key in the same state.
// Navigation restored in all cases. No page text.
import { execFileSync, spawn } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const q = (...a) => { try { return adb(...a); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = 'navigation_bar_gesture_while_hidden';
const OVERLAY = 'com.android.internal.systemui.navbar.gestural';
let ws = null, id = 0; const pending = new Map();
async function attach() {
  for (let i = 0; i < 30; i += 1) {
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
          return true;
        }
      }
    } catch { /* not ready */ }
    await sleep(600);
  }
  return false;
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); r({}); }, 8000); pending.set(n, (m) => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return 1; })()`);
const focus = () => { const l = q('shell', 'dumpsys', 'window').split('\n').find((x) => x.includes('mCurrentFocus=')) || ''; const m = l.match(/ ([A-Za-z0-9_.]+)\/[A-Za-z0-9_.$]+\}/); return m ? m[1] : 'other window'; };
const front = async () => { q('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(2500); await attach(); };
async function toProfile() {
  await go('/main/messages'); await sleep(2000);
  await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => /missMakim4|iamnaym0ri/i.test(x.innerText)); (r?.querySelector('.main-thread-row-body') || r)?.click(); return 1; })()`);
  await sleep(2500);
  await evaluate(`(() => { const l = [...document.querySelectorAll('.main-chat-head-profile-link')].find((x) => x.checkVisibility()); l?.click(); return 1; })()`);
  await sleep(2500);
  await evaluate(`(() => { window.__backSeen = []; window.Capacitor.Plugins.App.addListener('backButton', () => window.__backSeen.push(Date.now())); return 1; })()`);
  return JSON.parse(await evaluate(`JSON.stringify({ route: location.pathname, idx: history.state?.idx ?? null })`) || '{}');
}
const backLog = () => q('logcat', '-d', '-v', 'brief').split('\n').filter((l) => /BackNavigation|BackAnimation|back_navigation|BACK_TYPE|OnBackInvoked|BackTouchTracker|EdgeBackGesture/i.test(l)).map((l) => l.trim().replace(/\s+/g, ' ').slice(0, 170)).slice(-8);
const out = { original: { [KEY]: q('shell', 'settings', 'get', 'global', KEY).trim(), navigation_mode: q('shell', 'settings', 'get', 'secure', 'navigation_mode').trim() } };
try {
  q('shell', 'settings', 'put', 'global', KEY, '1');
  q('shell', 'cmd', 'overlay', 'enable-exclusive', '--category', OVERLAY);
  await sleep(5000);
  out.navigation_mode = q('shell', 'settings', 'get', 'secure', 'navigation_mode').trim();
  // (a) the edge swipe
  await front();
  out.a = { before: await toProfile(), focusBefore: focus() };
  q('logcat', '-c');
  adb('shell', 'input', 'swipe', '5', '1300', '600', '1300', '350');
  await sleep(2200);
  out.a.focusAfter = focus();
  await attach();
  out.a.after = JSON.parse(await evaluate(`JSON.stringify({ route: location.pathname, idx: history.state?.idx ?? null, backSeen: (window.__backSeen || []).length })`) || '{}');
  out.a.systemLog = backLog();
  // (b) the Back key, same state
  await front();
  out.b = { before: await toProfile(), focusBefore: focus() };
  q('logcat', '-c');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(2200);
  out.b.focusAfter = focus();
  out.b.after = JSON.parse(await evaluate(`JSON.stringify({ route: location.pathname, idx: history.state?.idx ?? null, backSeen: (window.__backSeen || []).length })`) || '{}');
  out.b.systemLog = backLog();
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  q('shell', 'cmd', 'overlay', 'disable', OVERLAY);
  q('shell', 'settings', 'put', 'global', KEY, out.original[KEY] || '0');
  await sleep(5000);
  out.restored = { [KEY]: q('shell', 'settings', 'get', 'global', KEY).trim(), navigation_mode: q('shell', 'settings', 'get', 'secure', 'navigation_mode').trim(), overlaysEnabled: q('shell', 'cmd', 'overlay', 'list').split('\n').filter((l) => /navbar/.test(l) && /\[x\]/.test(l)).length };
  await front();
  out.restored.focus = focus();
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
