// Evidence-only instrumentation, never part of an APK or product entrypoint.
// Explicitly authorized isolated text scaling for I6-SLICE-04. UI interaction
// remains native; this operation is labelled fixture-setup, not touch evidence.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const holder = 'android-mvht1f5g-t4636';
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
    const root = document.documentElement;
    const properties = ['-webkit-text-size-adjust', 'text-size-adjust'];
    const proof = window.__B6_DEVICE_FIXTURE__;
    proof.originalTextAdjust ||= properties.map(name => [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)]);
    if (${JSON.stringify(scale)} === 'restore') {
      for (const [name, value, priority] of proof.originalTextAdjust) {
        if (value) root.style.setProperty(name, value, priority); else root.style.removeProperty(name);
      }
    } else {
      for (const name of properties) root.style.setProperty(name, ${JSON.stringify(scale + '%')});
    }
    const probe = document.createElement('span');
    probe.textContent = 'M';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:-10000px;visibility:hidden;display:block;font-size:16px;line-height:1;padding:0;border:0;margin:0';
    root.append(probe);
    const measuredPx = probe.getBoundingClientRect().height;
    const computedFont = getComputedStyle(probe).fontSize;
    probe.remove();
    return { origin: location.origin, requested: ${JSON.stringify(scale)}, properties: properties.map(name => [name, root.style.getPropertyValue(name)]), measuredPx, computedFont, viewport: { width: innerWidth, height: innerHeight, scale: visualViewport.scale }, systemSettingsChanged: false };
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
