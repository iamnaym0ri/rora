// Round 3: Android Back after the fix for the regression from 0fa65a78 (closed Feed comment sheets carried
// aria-modal, and the hardware back fallback, escapeTopModal, addressed them, so Back did nothing).
// Real hardware Back presses (adb keyevent) on the installed build, DevTools only to read state:
//   A. Messages: open the test DM, Back -> the list (the owner-window failure).
//   B. Feed: census of aria-modal with nothing open; open a post's comments, Back -> comments close, Feed stays.
//   C. The fallback still works on this WebView: a showing unregistered dialog gets Escape from Back, a hidden one
//      that is later in the document does not, and the screen behind does not move. Both probes are 1 px, nearly
//      transparent, and removed at the end whatever happens.
// Prints no message text, token, credential or cookie: views, counts, labels of dialogs, foreground package.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const PKG = 'com.rorasocial.app';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString();
let ws, id = 0; const pending = new Map();
async function attach() {
  for (let i = 0; i < 30; i++) {
    try {
      const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const list = await (await fetch('http://127.0.0.1:9222/json')).json();
      const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
      if (!page) throw new Error('no page');
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
      ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
      return pid;
    } catch { adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(1500); }
  }
  throw new Error('DevTools not reachable');
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const json = async (expression) => JSON.parse(await evaluate(expression) || 'null');
const foreground = () => /mCurrentFocus=[^\n]*com\.rorasocial\.app/.test(adb('shell', 'dumpsys', 'window'));
const back = async (ms = 1500) => { adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(ms); };
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return location.pathname; })()`);
const view = () => json(`JSON.stringify({ route: location.pathname, view: document.querySelector('.main-messages-section')?.getAttribute('data-phone-view') || null })`);
const census = () => json(`JSON.stringify((() => {
  const all = [...document.querySelectorAll('[aria-modal="true"]')];
  const showing = all.filter((m) => !m.closest('[inert], [aria-hidden="true"]') && (typeof m.checkVisibility !== 'function' || m.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })));
  return { ariaModal: all.length, showing: showing.map((m) => m.getAttribute('aria-label') || m.id || String(m.className).split(' ')[0]), commentsOpen: document.querySelectorAll('.main-media-tile-comments.is-open').length };
})())`);
const THREAD_ROW = `[...document.querySelectorAll('.main-thread-row')].find((x) => /missMakim4|iamnaym0ri/i.test(x.innerText))`;

const out = { at: utc(), steps: {} };
const save = () => writeFileSync(`${SP}/private/r3-back-check.json`, JSON.stringify(out, null, 1));
await attach();
for (let i = 0; i < 40 && !(await evaluate(`Boolean(document.querySelector('.main-shell-root'))`)); i++) await sleep(500);
await sleep(2000);
try {
  out.webview = await json(`JSON.stringify({ chrome: (navigator.userAgent.match(/Chrome\\/(\\d+)/) || [])[1] || null, checkVisibility: typeof HTMLElement.prototype.checkVisibility === 'function' })`);
  out.foregroundAtStart = foreground();

  // A. Thread -> list.
  await go('/main/messages'); await sleep(2500);
  const opened = await evaluate(`(() => { const r = ${THREAD_ROW}; if (r) r.click(); return Boolean(r); })()`);
  await sleep(2500);
  const A = { opened, before: await view(), censusInThread: await census() };
  await back();
  Object.assign(A, { after: await view(), foreground: foreground(), censusAfter: await census() });
  A.pass = A.before?.view === 'thread' && A.after?.view === 'list' && A.after?.route === '/main/messages' && A.foreground;
  out.steps.A_threadToList = A; save();

  // C. The fallback, on the list (no registered layer is open here).
  await evaluate(`(() => {
    window.__r3probe = [];
    const make = (id, style) => { const d = document.createElement('div'); d.id = id; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('style', 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;z-index:2147483647;' + style); d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { window.__r3probe.push(id); if (id === 'r3-probe-shown') d.remove(); } }); document.body.appendChild(d); return d; };
    make('r3-probe-shown', '');
    make('r3-probe-hidden', 'visibility:hidden;');
    return true;
  })()`);
  const C = { before: await view(), census: await census() };
  await back();
  Object.assign(C, { escapeReached: await json(`JSON.stringify(window.__r3probe)`), after: await view(), foreground: foreground(), shownStillThere: await evaluate(`Boolean(document.getElementById('r3-probe-shown'))`) });
  C.pass = JSON.stringify(C.escapeReached) === '["r3-probe-shown"]' && C.after?.view === C.before?.view && C.after?.route === C.before?.route && C.foreground && !C.shownStillThere;
  out.steps.C_fallbackStillWorks = C; save();
  await evaluate(`(() => { document.getElementById('r3-probe-shown')?.remove(); document.getElementById('r3-probe-hidden')?.remove(); delete window.__r3probe; return true; })()`);

  // B. Feed comments.
  await go('/main/feed'); await sleep(3500);
  const B = { route: (await view())?.route, censusNothingOpen: await census() };
  B.commentButton = await evaluate(`(() => {
    const b = [...document.querySelectorAll('.main-media-tile-action')].find((x) => /comments?$/.test(x.getAttribute('aria-label') || ''));
    if (!b) return false;
    b.scrollIntoView({ block: 'center' }); b.click(); return true;
  })()`);
  if (B.commentButton) {
    await sleep(1500);
    B.censusOpen = await census();
    await back(1500);
    Object.assign(B, { censusAfterBack: await census(), routeAfterBack: (await view())?.route, foreground: foreground() });
    B.pass = B.censusNothingOpen.showing.length === 0 && B.censusOpen.commentsOpen === 1 && B.censusOpen.showing.includes('Comments') && B.censusAfterBack.commentsOpen === 0 && B.routeAfterBack === '/main/feed' && B.foreground;
  } else {
    B.pass = null; B.note = 'no post with a comments control in the feed';
  }
  out.steps.B_feedComments = B; save();
} finally {
  try { await evaluate(`(() => { document.getElementById('r3-probe-shown')?.remove(); document.getElementById('r3-probe-hidden')?.remove(); return true; })()`); } catch { /* gone */ }
  try { ws.close(); } catch { /* closed */ }
  try { adb('forward', '--remove', 'tcp:9222'); } catch { /* none */ }
  out.foregroundAtEnd = foreground();
  save();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
