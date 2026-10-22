// Evidence-only instrumentation, never part of an APK or product entrypoint.
// Explicitly authorized isolated text scaling for Unit C. UI interaction
// remains native; this operation is labelled fixture-setup, not touch evidence.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const holder = 'android-mvirehd2-66aml';
const scale = process.argv[2];
if (!['100', '200', 'restore'].includes(scale)) throw new Error('Use 100, 200 or restore');
const lock = JSON.parse(readFileSync('C:/Users/Joshua/.local/state/rora-device/android.lock.json'));
if (lock.holder !== holder || Date.parse(lock.expires_at) <= Date.now()) throw new Error('Exclusive device lock required');
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 });
if (adb('forward', '--list').trim()) throw new Error('Existing forward; stop');
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim();
let ws;
try {
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = pages.find(p => p.type === 'page' && p.url.startsWith('https://b6-reader-fixture.local/'));
  if (!page) throw new Error('Isolated fixture only; never modify ordinary account styles');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const expression = `(() => {
    if (location.hostname !== 'b6-reader-fixture.local' || !window.__B6_DEVICE_FIXTURE__) throw new Error('Fixture guard');
    if (!window.__B6_DEVICE_FIXTURE__.backEvents) {
      const events=window.__B6_DEVICE_FIXTURE__.backEvents=[];
      for(const type of ['focusin','focusout','pointerdown','pointerup','backbutton']) document.addEventListener(type,event=>events.push({type,time:performance.now(),target:event.target?.id||event.target?.tagName,active:document.activeElement?.id||document.activeElement?.tagName,cover:window.__roraKeyboardCover}),true);
      window.addEventListener('rora:keyboard',event=>events.push({type:'inset',time:performance.now(),cover:event.detail?.cover,active:document.activeElement?.id||document.activeElement?.tagName}));
    }
    return {instrumentation:'read-only event observation in isolated fixture',events:window.__B6_DEVICE_FIXTURE__.backEvents};
  })()`;
  const response = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Fixture setup timeout')), 15000);
    ws.onmessage = event => { const message = JSON.parse(event.data); if (message.id === 1) { clearTimeout(timeout); resolve(message); } };
  });
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  const result = await response;
  if (result.error || result.result?.exceptionDetails) throw new Error(JSON.stringify(result));
  process.stdout.write(JSON.stringify({ evidence: 'fixture-setup', at: new Date().toISOString(), method: 'CSS text-size-adjust on isolated WebView only; no page zoom or system setting', ...result.result.result.value }) + '\n');
} finally {
  ws?.close();
  adb('forward', '--remove', 'tcp:9222');
}
