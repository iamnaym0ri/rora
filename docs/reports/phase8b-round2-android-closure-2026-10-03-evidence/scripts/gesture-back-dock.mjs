// Round 2 A4 UI/gestures, isolated: gesture navigation on the A16 (Android's gestural overlay + One UI's setting, as
// its own switch does), reached ONLY through in-app navigation (the dock), so the router keeps its history index.
// (Runs 1-3 navigated with a raw history.pushState, which leaves history.state.idx null; the app's back handler then
// rightly treats Back as "no history" and minimizes: a harness artifact, shown by gesture-probe.mjs.)
// Path: dock Messages -> the owner's DM -> header profile -> edge swipe (back to the same conversation, same place)
// -> edge swipe (the list). Navigation restored in all cases. No page text.
import { execFileSync } from 'node:child_process';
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
const focus = () => { const l = q('shell', 'dumpsys', 'window').split('\n').find((x) => x.includes('mCurrentFocus=')) || ''; const m = l.match(/ ([A-Za-z0-9_.]+)\/[A-Za-z0-9_.$]+\}/); return m ? m[1] : 'other window'; };
const SCROLLER = `[...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row'))`;
const state = async () => JSON.parse(await evaluate(`JSON.stringify({ focus: null, route: location.pathname, view: document.querySelector('.main-messages-section')?.getAttribute('data-phone-view') || null, idx: history.state?.idx ?? null, scrollFromBottom: (() => { const sc = ${SCROLLER}; return sc ? Math.round(sc.scrollHeight - sc.clientHeight - sc.scrollTop) : null; })(), backSeen: (window.__backSeen || []).length })`) || '{}');
const swipe = () => adb('shell', 'input', 'swipe', '5', '1300', '600', '1300', '350');
const out = { original: { [KEY]: q('shell', 'settings', 'get', 'global', KEY).trim(), navigation_mode: q('shell', 'settings', 'get', 'secure', 'navigation_mode').trim() } };
try {
  q('shell', 'settings', 'put', 'global', KEY, '1');
  q('shell', 'cmd', 'overlay', 'enable-exclusive', '--category', OVERLAY);
  await sleep(5000);
  out.navigation_mode = q('shell', 'settings', 'get', 'secure', 'navigation_mode').trim();
  q('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(2500);
  await attach();
  await evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => /messages/i.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return 1; })()`);
  await sleep(2200);
  await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => x.checkVisibility() && /missMakim4|iamnaym0ri/i.test(x.innerText)); (r?.querySelector('.main-thread-row-body') || r)?.click(); return 1; })()`);
  await sleep(2500);
  await evaluate(`(() => { const sc = ${SCROLLER}; if (sc) sc.scrollTop = Math.max(0, sc.scrollHeight - sc.clientHeight - 600); return 1; })()`);
  await sleep(800);
  out.conversation = await state();
  await evaluate(`(() => { window.__backSeen = []; window.Capacitor.Plugins.App.addListener('backButton', () => window.__backSeen.push(Date.now())); const l = [...document.querySelectorAll('.main-chat-head-profile-link')].find((x) => x.checkVisibility()); l?.click(); return 1; })()`);
  await sleep(2500);
  out.profile = { ...(await state()), focus: focus() };
  swipe(); await sleep(2600);
  out.afterSwipe1 = { ...(await state()), focus: focus() };
  swipe(); await sleep(2400);
  out.afterSwipe2 = { ...(await state()), focus: focus() };
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  q('shell', 'cmd', 'overlay', 'disable', OVERLAY);
  q('shell', 'settings', 'put', 'global', KEY, out.original[KEY] || '0');
  await sleep(5000);
  out.restored = { [KEY]: q('shell', 'settings', 'get', 'global', KEY).trim(), navigation_mode: q('shell', 'settings', 'get', 'secure', 'navigation_mode').trim(), overlaysEnabled: q('shell', 'cmd', 'overlay', 'list').split('\n').filter((l) => /navbar/.test(l) && /\[x\]/.test(l)).length };
  q('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(2000);
  out.restored.focus = focus();
  if (await attach()) out.restored.dock = JSON.parse(await evaluate(`JSON.stringify((() => { const d = document.querySelector('nav, [class*=dock]'); const r = d.getBoundingClientRect(); return { dockBottom: Math.round(r.bottom), gap: Math.round(innerHeight - r.bottom) }; })())`) || '{}');
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
