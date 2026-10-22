// Read-only live cookie inventory; only names, metadata and SHA-256 leave memory.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8' }).trim();
if (adb('forward', '--list')) throw new Error('Existing forward; no takeover');
const pid = adb('shell', 'pidof', 'com.rorasocial.app').split(/\s+/)[0];
if (!pid) throw new Error('Ordinary app must already be running');
let ws;
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
try {
  const pages = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = pages.find(p => p.type === 'page' && p.url.startsWith('https://localhost'));
  if (!page) throw new Error('Ordinary WebView not found');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const message = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Cookie read timeout')), 10000);
    ws.onmessage = event => { const value = JSON.parse(event.data); if (value.id === 1) { clearTimeout(timer); resolve(value); } };
    ws.send(JSON.stringify({ id: 1, method: 'Network.getCookies', params: { urls: ['https://api.rorasocial.com/'] } }));
  });
  if (message.error) throw new Error('CDP cookie read failed');
  const rows = message.result.cookies.map(c => ({ host: c.domain, name: c.name, hash: createHash('sha256').update(c.value).digest('hex'), session: c.session, expires: c.expires, secure: c.secure, httpOnly: c.httpOnly }));
  writeFileSync(new URL('./cookie-live.json', import.meta.url), JSON.stringify({ at: new Date().toISOString(), source: 'read-only Network.getCookies, ordinary WebView', rows }, null, 2) + '\n');
  process.stdout.write(JSON.stringify(rows.map(c => ({ name: c.name, session: c.session, secure: c.secure }))));
} finally {
  ws?.close();
  adb('forward', '--remove', 'tcp:9222');
}
