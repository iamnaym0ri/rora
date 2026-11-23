// Shared CDP helpers for list 04 A16 checks (WebView devtools over adb forward tcp:9227).
import { execFileSync } from 'node:child_process';
export const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const S = ['-s', 'R5GL54K932P'];
export const adb = (...args) => execFileSync(ADB, [...S, ...args], { encoding: 'utf8' }).trim();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const PORT = 9227;

export function dropForward() {
  try { execFileSync(ADB, [...S, 'forward', '--remove', `tcp:${PORT}`], { stdio: 'ignore' }); } catch { /* none */ }
}

export async function connect({ timeoutMs = 30000 } = {}) {
  let ws = null;
  const deadline = Date.now() + timeoutMs;
  while (!ws && Date.now() < deadline) {
    try {
      const pid = adb('shell', 'pidof', 'com.rorasocial.app');
      if (pid) {
        dropForward();
        adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid.split(/\s+/)[0]}`);
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
      }
    } catch { /* not ready yet */ }
    if (!ws) await sleep(100);
  }
  if (!ws) throw new Error('no WebView page');
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    for (const fn of listeners) { try { fn(msg); } catch { /* keep going */ } }
  };
  const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression, { awaitPromise = false } = {}) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (res?.result?.exceptionDetails) throw new Error('eval: ' + JSON.stringify(res.result.exceptionDetails).slice(0, 300));
    return res?.result?.result?.value;
  };
  const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');
  async function tap(expr, { tries = 100 } = {}) {
    for (let i = 0; i < tries; i += 1) {
      const p = await evaluate(`(() => { const el = (${expr}); if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2; return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null; })()`);
      if (p) {
        if (!front()) throw new Error('Rora not in front');
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
        await sleep(40);
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        return true;
      }
      await sleep(100);
    }
    throw new Error('never tappable: ' + expr);
  }
  const close = () => { try { ws.close(); } catch { /* closed */ } dropForward(); };
  return { ws, send, evaluate, tap, front, close, on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
}
