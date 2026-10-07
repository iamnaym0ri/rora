// Round 2, isolated, nothing sent:
//  1. Keyboard-first Back (A2): in the owner's DM with the keyboard up, Back closes the keyboard only (same
//     conversation); the next Back goes to the list.
//  2. Draft kept (97680afd, "no network error silently loses the draft"): a typed, unsent draft survives the WebView
//     going offline, the app going Home and coming back offline, and the network returning; no banner, no sign-out.
//     The draft is cleared again at the end.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const q = (...a) => { try { return adb(...a); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const keyboardUp = () => /mInputShown=true/.test(q('shell', 'dumpsys', 'input_method'));
const where = async () => JSON.parse(await evaluate(`JSON.stringify({ route: location.pathname, view: document.querySelector('.main-messages-section')?.getAttribute('data-phone-view') || null, idx: history.state?.idx ?? null })`) || '{}');
const DRAFT = '[8B test] draft kept offline (not sent)';
const draftValue = () => evaluate(`document.querySelector('.main-chat-compose textarea')?.value ?? null`);
const setDraft = (text) => evaluate(`(() => { const t = document.querySelector('.main-chat-compose textarea'); if (!t) return 'no composer'; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return 'set'; })()`);
const offline = (on) => send('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
const banner = () => evaluate(`[...document.querySelectorAll('*')].some((e) => e.childElementCount === 0 && e.checkVisibility() && /can.t be reached/i.test(e.textContent || ''))`);
const openDm = async () => {
  await evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => /messages/i.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return 1; })()`);
  await sleep(2200);
  await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => x.checkVisibility() && /missMakim4|iamnaym0ri/i.test(x.innerText)); (r?.querySelector('.main-thread-row-body') || r)?.click(); return 1; })()`);
  await sleep(2500);
};
const out = {};
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  // 1. Keyboard-first Back.
  await openDm();
  out.keyboardBack = { start: await where() };
  const at = JSON.parse(await evaluate(`(() => { const t = document.querySelector('.main-chat-compose textarea'); const r = t.getBoundingClientRect(); return JSON.stringify({ x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }); })()`));
  adb('shell', 'input', 'tap', String(at.x), String(at.y));
  await sleep(1500);
  out.keyboardBack.keyboardAfterTap = keyboardUp();
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1500);
  out.keyboardBack.afterBack1 = { keyboard: keyboardUp(), ...(await where()) };
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1800);
  out.keyboardBack.afterBack2 = { keyboard: keyboardUp(), ...(await where()) };
  // 2. Draft kept through offline + Home + resume + online.
  await openDm();
  out.draft = { set: await setDraft(DRAFT) };
  await sleep(800);
  await send('Network.enable');
  await offline(true); await evaluate(`window.dispatchEvent(new Event('offline')); 1`);
  await sleep(1500);
  q('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(2000);
  q('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(3000);
  await attach(); await send('Network.enable');
  await offline(true); await evaluate(`window.dispatchEvent(new Event('offline')); 1`);
  await sleep(3000);
  out.draft.offlineAfterResume = { kept: (await draftValue()) === DRAFT, banner: await banner(), signedIn: await evaluate(`Boolean(document.querySelector('.main-chat-compose textarea'))`), ...(await where()) };
  await offline(false); await evaluate(`window.dispatchEvent(new Event('online')); 1`);
  await sleep(3500);
  out.draft.online = { kept: (await draftValue()) === DRAFT, banner: await banner(), ...(await where()) };
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  try { await offline(false); } catch { /* gone */ }
  try { out.draftCleared = (await setDraft('')) === 'set' && (await draftValue()) === ''; } catch { /* gone */ }
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
