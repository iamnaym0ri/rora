// Same build, same screen: does the hidden message-actions trigger paint anything? Captures the DM thread as-is,
// then with `visibility: hidden` forced on every trigger (the pre-ea39f47c rendering), and compares (PRIVATE
// screenshots, deleted by the compare). Also reports the trigger's computed style on an unselected row.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const css = process.argv[2] || 'visibility: hidden !important';
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const evaluate = (expression) => new Promise((r) => { const n = ++id; pending.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
const shot = (name) => { adb('shell', 'screencap', '-p', '/sdcard/rora-cmp.png'); adb('pull', '/sdcard/rora-cmp.png', `${SP}/private/${name}.png`); adb('shell', 'rm', '-f', '/sdcard/rora-cmp.png'); };
const style = await evaluate(`(() => {
  const t = [...document.querySelectorAll('.main-chat-row:not(.is-selected) summary.rora-msg-actions-trigger')].find((el) => el.getBoundingClientRect().height > 0);
  if (!t) return 'no trigger';
  const s = getComputedStyle(t); const r = t.getBoundingClientRect();
  return JSON.stringify({ opacity: s.opacity, visibility: s.visibility, backdrop: s.backdropFilter || s.webkitBackdropFilter, background: s.backgroundColor, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], triggers: document.querySelectorAll('summary.rora-msg-actions-trigger').length });
})()`);
shot('trig-as-is');
await evaluate(`(() => { const st = document.createElement('style'); st.id = 'probe-trigger'; st.textContent = 'summary.rora-msg-actions-trigger { ${css} }'; document.head.appendChild(st); return true; })()`);
await sleep(800);
shot('trig-forced');
await evaluate(`document.getElementById('probe-trigger')?.remove()`);
ws.close();
adb('forward', '--remove', 'tcp:9222');
console.log(style);
