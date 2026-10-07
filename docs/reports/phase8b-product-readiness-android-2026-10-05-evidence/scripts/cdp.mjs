// Minimal CDP helper for the A16's Rora WebView (adb forward + DevTools websocket).
// Usage: import { attach } from './cdp.mjs'; const s = await attach(); await s.eval('1+1'); s.close();
import { execFileSync } from 'node:child_process';
export const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
export const PKG = 'com.rorasocial.app';
export const ACTIVITY = 'com.rorasocial.app/com.rorasocial.trial.MainActivity';
export const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
export const quiet = (...args) => { try { return adb(...args); } catch { return ''; } };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function attach({ start = true, timeoutMs = 20000, port = 9222 } = {}) {
  let pid = quiet('shell', 'pidof', PKG).trim().split(/\s+/)[0];
  if (!pid && start) { quiet('shell', 'am', 'start', '-n', ACTIVITY); }
  const t0 = Date.now();
  let ws = null;
  while (Date.now() - t0 < timeoutMs && !ws) {
    try {
      pid = quiet('shell', 'pidof', PKG).trim().split(/\s+/)[0];
      if (pid) {
        adb('forward', `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          const sock = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
          ws = sock;
        }
      }
    } catch { /* not ready */ }
    if (!ws) await sleep(200);
  }
  if (!ws) throw new Error('DevTools did not come up');
  let id = 0; const pending = new Map(); const listeners = new Set();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    for (const l of listeners) l(m);
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({ timeout: true }); }, 30000);
    pending.set(n, (m) => { clearTimeout(t); resolve(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
    return r.result?.result?.value;
  };
  return { pid, send, eval: evaluate, on: (fn) => listeners.add(fn), off: (fn) => listeners.delete(fn), close: () => ws.close() };
}
