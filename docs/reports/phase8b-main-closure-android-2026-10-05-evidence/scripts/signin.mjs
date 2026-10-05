// Signs the A16 in as mr.jj on Rora's login screen (Main closure). The password arrives on STDIN only: it is never
// on the command line, in a file, a log or a report, and it is dropped from memory right after the field is filled.
// Usage:  node signin.mjs <username>  < (password on stdin)
// Prints only statuses: the login request's status, /me's account id, the registration's status and protocol.
import { execFileSync } from 'node:child_process';

const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const username = process.argv[2];
if (!username) { console.error('usage: node signin.mjs <username> < password'); process.exit(2); }
let password = '';
for await (const chunk of process.stdin) password += chunk;
password = password.replace(/\r?\n$/, '');
if (!password) { console.error('no password on stdin'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const seen = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.responseReceived') {
    let u; try { u = new URL(m.params.response.url); } catch { return; }
    if (/\/(login|me|push\/installations|push\/display\/binding)$/.test(u.pathname)) seen.push(`${new Date().toISOString().slice(11, 23)}Z ${u.pathname} ${m.params.response.status}`);
  }
};
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Network.enable');

const onLogin = await evaluate(`Boolean(document.getElementById('login-identifier') && document.getElementById('login-password'))`);
if (!onLogin) { console.log(JSON.stringify({ error: 'login form not on screen', route: await evaluate('location.pathname') })); ws.close(); process.exit(1); }
await evaluate(`(() => { const el = document.getElementById('login-identifier'); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, ${JSON.stringify(username)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const filled = await evaluate(`(() => { const el = document.getElementById('login-password'); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, ${JSON.stringify(password)}); el.dispatchEvent(new Event('input', { bubbles: true })); return 'filled'; })()`);
password = '';
const submitted = await evaluate(`(() => { const form = document.getElementById('login-password')?.closest('form'); if (form?.requestSubmit) { form.requestSubmit(); return 'submitted'; } const b = form?.querySelector('button[type=submit]'); if (b) { b.click(); return 'clicked'; } return 'no submit'; })()`);
// Clear the field's value from the DOM in case the screen stays (a refused login).
await sleep(6000);
await evaluate(`(() => { const el = document.getElementById('login-password'); if (el) { const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); } return true; })()`);
const me = await evaluate(`fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' }).then(async (r) => JSON.stringify({ status: r.status, id: (await r.json().catch(() => ({})))?.user?.id ?? null })).catch((e) => JSON.stringify({ error: e.message }))`);
console.log(JSON.stringify({ filled, submitted, me: JSON.parse(me || 'null'), route: await evaluate('location.pathname'), requests: seen }, null, 1));
ws.close();
