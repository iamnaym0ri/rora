// The Feed's generic card (RendererFamilies): does its like button now send the like, and does its comment count
// open the post's Verse? SAFE: every POST whose path contains "like" is failed by DevTools before it leaves the
// phone, so nothing changes on the server; the comment count only navigates, and the probe returns to the Feed.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let id = 0; const pending = new Map(); const blocked = [];
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Fetch.requestPaused') {
    const { requestId, request } = m.params;
    if (request.method === 'POST' && /like/i.test(new URL(request.url).pathname)) {
      blocked.push(new URL(request.url).pathname.replace(/\/\d+(?=\/|$)/g, '/:n').replace(/[0-9a-f-]{20,}/gi, '<id>'));
      ws.send(JSON.stringify({ id: ++id, method: 'Fetch.failRequest', params: { requestId, errorReason: 'BlockedByClient' } }));
    } else {
      ws.send(JSON.stringify({ id: ++id, method: 'Fetch.continueRequest', params: { requestId } }));
    }
  }
};
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Fetch.enable', { patterns: [{ urlPattern: '*like*', requestStage: 'Request' }] });
await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
await sleep(5000);
const out = {};
out.card = await evaluate(`(async () => {
  for (let i = 0; i < 12 && !document.querySelector('.vf-actions'); i++) {
    const s = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 400 && /auto|scroll/.test(getComputedStyle(el).overflowY));
    if (s) s.scrollTop += 1200; else window.scrollBy(0, 1200);
    await new Promise((r) => setTimeout(r, 900));
  }
  const actions = document.querySelector('.vf-actions');
  if (!actions) return 'no generic card';
  actions.scrollIntoView({ block: 'center' });
  const [like, comment] = actions.querySelectorAll('.vf-action');
  return JSON.stringify({ likeLabel: like?.getAttribute('aria-label'), commentLabel: comment?.getAttribute('aria-label') });
})()`);
await sleep(800);
await evaluate(`document.querySelector('.vf-actions .vf-action')?.click()`);
await sleep(2500);
out.likeRequestsBlocked = blocked.slice();
const before = await evaluate('location.pathname');
await evaluate(`document.querySelectorAll('.vf-actions .vf-action')[1]?.click()`);
await sleep(3000);
out.commentNavigated = { from: before, to: (await evaluate('location.pathname')).replace(/\/[^/]{12,}$/, '/<id>') };
await send('Fetch.disable');
await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
await sleep(1500);
ws.close();
adb('forward', '--remove', 'tcp:9222');
console.log(JSON.stringify(out, null, 1));
