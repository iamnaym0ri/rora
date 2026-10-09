// Exact-R installation preflight. Direct probes read /me, local assets and
// OS/package state. Optional park uses normal UI navigation; launch/navigation
// can perform the app's ordinary lifecycle traffic. No scripted thread/inbox
// fetch, account change, send, or binding-status probe.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2];
if (!OUT || existsSync(OUT)) throw new Error('Supply a new evidence path');
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SERIAL = 'R5GL54K932P';
const PKG = 'com.rorasocial.app';
const adb = (...args) => execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const out = { atUtc: new Date().toISOString(), serial: SERIAL, launchRequested: process.argv.includes('--launch'), observations: [] };
let ws, port, nextId = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 12000);
  pending.set(id, (message) => {
    clearTimeout(timer);
    if (message.error) reject(new Error(`CDP failed: ${method}`));
    else resolve(message.result);
  });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (answer.exceptionDetails) throw new Error('Preflight evaluation failed (private details omitted)');
  return answer.result?.value;
};

try {
  const packageDump = adb('shell', 'dumpsys', 'package', PKG);
  out.package = Object.fromEntries(['userId', 'versionCode', 'versionName', 'firstInstallTime', 'lastUpdateTime'].map((key) => [key, packageDump.match(new RegExp(`\\b${key}=([^\\r\\n]+)`))?.[1]?.trim() || null]));
  if (out.launchRequested) {
    const start = adb('shell', 'am', 'start', '-W', '-n', `${PKG}/com.rorasocial.trial.MainActivity`);
    out.launch = Object.fromEntries(start.split(/\r?\n/).map((line) => line.split(': ')).filter(([key]) => ['Status', 'LaunchState', 'TotalTime', 'WaitTime'].includes(key)));
  }
  const deadline = Date.now() + 25000;
  while (!ws && Date.now() < deadline) {
    try {
      const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
      if (pid) {
        if (!port) port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`).trim();
        const pages = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(2000) })).json();
        const page = pages.find((entry) => entry.type === 'page' && entry.url.startsWith('https://localhost'));
        if (page) {
          const socket = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('WebSocket connect failed')); });
          ws = socket; out.pid = Number(pid);
        }
      }
    } catch { /* Bounded startup wait; never replay an action. */ }
    if (!ws) await pause(250);
  }
  if (!ws) throw new Error('WebView unavailable within startup budget');
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (pending.has(message.id)) { const finish = pending.get(message.id); pending.delete(message.id); finish(message); return; }
    if (message.method === 'Network.requestWillBeSent') {
      const request = message.params.request;
      const url = new URL(request.url);
      if (url.origin !== 'https://api.rorasocial.com') return;
      const kind = url.pathname === '/rora/main/me' ? 'me'
        : url.pathname.startsWith('/rora/main/push/') ? 'push-lifecycle'
        : url.pathname.includes('/messages/send') ? 'message-send'
        : /\/messages\/threads\/\d+/.test(url.pathname) ? 'thread-request' : 'other-api';
      out.observations.push({ atUtc: new Date().toISOString(), method: request.method, kind });
    }
  };
  await send('Network.enable');
  if (out.launchRequested) await pause(8000);
  out.page = await evaluate(`(async () => {
    const digest = async (value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map((v) => v.toString(16).padStart(2, '0')).join('');
    const raw = localStorage.getItem('rora.recovery.v1');
    const rows = raw ? JSON.parse(raw).rows || [] : [];
    const draftValues = rows.filter((row) => row.type === 'draft').map((row) => ({ key: row.key, account: row.account, value: row.value }));
    const actionStates = {};
    for (const row of rows.filter((row) => row.type !== 'draft')) { const state = String(row.value?.state || 'unknown'); actionStates[state] = (actionStates[state] || 0) + 1; }
    const me = await fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' });
    const body = await me.json();
    const entry = [...document.scripts].find((script) => script.type === 'module' && script.src.includes('/assets/'))?.src;
    const asset = entry ? await (await fetch(entry)).arrayBuffer() : null;
    const entrySha256 = asset ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', asset))].map((v) => v.toString(16).padStart(2, '0')).join('') : null;
    return {
      route: location.pathname, documentReady: document.readyState, visibility: document.visibilityState,
      mainShell: Boolean(document.querySelector('.main-shell-root')), conversationOpen: Boolean(document.querySelector('.main-chat-head')),
      native: window.Capacitor?.isNativePlatform(), platform: window.Capacitor?.getPlatform(), online: navigator.onLine,
      account: { status: me.status, id: body?.user?.id ?? null },
      notifications: await window.Capacitor.Plugins.RoraDevice.notificationsEnabled(),
      recovery: { rows: rows.length, draftRows: draftValues.length, draftValuesSha256: await digest(JSON.stringify(draftValues)), actionStates },
      entryPath: entry ? new URL(entry).pathname : null, entrySha256
    };
  })()`);
  const cookies = await send('Network.getCookies', { urls: ['https://api.rorasocial.com/rora/main/me'] });
  const sessions = (cookies.cookies || []).filter((cookie) => cookie.name === 'connect.sid');
  out.session = { count: sessions.length, fingerprints: sessions.map((cookie) => ({ domain: cookie.domain, path: cookie.path, httpOnly: cookie.httpOnly, secure: cookie.secure, sha256: createHash('sha256').update(cookie.value).digest('hex') })) };
  // Values stay in process memory only; published evidence contains hashes.
  if (process.argv.includes('--park')) {
    const back = await evaluate(`(() => {
      const rect = document.querySelector('button[aria-label="Back to conversations"]')?.getBoundingClientRect();
      return rect?.width && rect?.height ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
    })()`);
    if (back) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [back] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await pause(500);
    }
    const point = await evaluate(`(() => {
      const button = document.querySelector('.main-dock-btn[data-tutorial-anchor="nav-verses"]');
      const rect = button?.getBoundingClientRect();
      return rect?.width && rect?.height ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
    })()`);
    if (!point) throw new Error('Verses dock control unavailable; do not navigate by injected history');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pause(1500);
    out.park = await evaluate(`({ route: location.pathname, conversationOpen: Boolean(document.querySelector('.main-chat-head')) })`);
    if (out.park.conversationOpen || out.park.route !== '/main/verses') throw new Error('Could not leave the already-open conversation');
  }
  out.messageSendObserved = out.observations.some((entry) => entry.kind === 'message-send');
  out.finishedAtUtc = new Date().toISOString();
} catch (error) {
  out.error = error.message;
  process.exitCode = 1;
} finally {
  ws?.close();
  if (port) { adb('forward', '--remove', `tcp:${port}`); out.temporaryForwardRemoved = true; }
  writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
}
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
