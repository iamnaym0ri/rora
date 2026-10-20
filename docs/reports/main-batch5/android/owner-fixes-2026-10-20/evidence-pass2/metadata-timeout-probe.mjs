// Dev-build check: fail only GET /rora/main/verses/metadata (as a timeout) through the WebView
// DevTools Fetch domain, open the Verse Hub by a native tap, and read the card heroes; then stop
// failing it, trigger the hub's normal focus refresh, and confirm metadata is fetched again.
// No phone setting changes; no writes. Usage: node metadata-timeout-probe.mjs <outDir>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const S = ['-s', 'R5GL54K932P'];
const out = process.argv[2] || '.';
const adb = (...a) => execFileSync(ADB, [...S, ...a], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim();
adb('forward', 'tcp:9223', `localabstract:webview_devtools_remote_${pid}`);
const log = [];
try {
  const targets = await (await fetch('http://127.0.0.1:9223/json')).json();
  const page = targets.find((t) => t.type === 'page' && /localhost/.test(t.url)) || targets[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map();
  let failing = true; const metadataRequests = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Fetch.requestPaused') {
      const { requestId, request } = msg.params;
      metadataRequests.push({ at: new Date().toISOString(), url: request.url.replace(/^.*\/rora/, '/rora'), failed: failing });
      send(failing ? 'Fetch.failRequest' : 'Fetch.continueRequest', failing ? { requestId, errorReason: 'TimedOut' } : { requestId });
    }
  };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const heroes = `JSON.stringify([...document.querySelectorAll('.main-verses-mobile-card')].slice(0,6).map(c=>{const m=c.querySelector('.main-verses-mobile-card-media');const t=c.querySelector('.main-verses-mobile-card-copy strong');const bg=m?getComputedStyle(m).backgroundImage:'';return [t&&t.textContent,/url\\(/.test(bg)?'image':'black']}))`;
  const where = `JSON.stringify({path:location.pathname,notice:!!document.querySelector('.rora-service-layer'),resume:!!document.querySelector('.rora-service-resume')})`;
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/verses/metadata*', requestStage: 'Request' }] });
  log.push({ step: 'start', where: JSON.parse(await evaluate(where)) });
  // Leave the hub (if on it) and come back so VersesSection mounts and reads metadata.
  const dock = async (label) => {
    const c = JSON.parse(await evaluate(`(()=>{const b=[...document.querySelectorAll('button[aria-label="${label}"]')].pop();const r=b.getBoundingClientRect();return JSON.stringify({x:Math.round((r.left+r.width/2)*devicePixelRatio),y:Math.round((r.top+r.height/2)*devicePixelRatio)})})()`));
    log.push({ tap: label, ...c }); adb('shell', 'input', 'tap', String(c.x), String(c.y));
  };

  await dock('Verse Hub'); await sleep(5000);
  log.push({ step: 'hub with metadata failing', where: JSON.parse(await evaluate(where)), heroes: JSON.parse(await evaluate(heroes)) });
  writeFileSync(`${out}/hub-metadata-failing.png`, execFileSync(ADB, [...S, 'exec-out', 'screencap', '-p']));
  // Stop failing; the hub's own focus refresh reloads the hub, which retries the failed metadata.
  failing = false;
  await evaluate(`window.dispatchEvent(new Event('focus')), true`);
  await sleep(4000);
  log.push({ step: 'after focus refresh, metadata allowed', where: JSON.parse(await evaluate(where)), heroes: JSON.parse(await evaluate(heroes)) });
  await send('Fetch.disable');
  log.push({ metadataRequests });
  ws.close();
} finally {
  try { adb('forward', '--remove', 'tcp:9223'); } catch { /* already gone */ }
}
writeFileSync(`${out}/metadata-timeout-probe.json`, JSON.stringify(log, null, 2) + '\n');
console.log(JSON.stringify(log, null, 1));
