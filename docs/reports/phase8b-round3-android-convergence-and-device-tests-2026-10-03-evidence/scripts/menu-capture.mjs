// PRIVATE capture of the DM screen with a message's actions menu opened by a real long press (adb swipe in place),
// for a pixel comparison across builds; then Android Back, and whether Back closed the menu (or left the screen).
// Prints focus/marker facts only. Usage: node menu-capture.mjs <name>
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const name = process.argv[2] || 'menu';
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const evaluate = (expression) => new Promise((r) => { const n = ++id; pending.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
// The last incoming message's bubble, in device pixels (the conversation is already open at its newest message).
const spot = JSON.parse(await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.main-messages-center .main-chat-row')].filter((r) => !r.classList.contains('is-self') && r.checkVisibility());
  const row = rows[rows.length - 1]; if (!row) return 'null';
  const b = (row.querySelector('.main-chat-text') || row).getBoundingClientRect();
  return JSON.stringify({ x: Math.round((b.left + Math.min(b.width, 120) / 2) * devicePixelRatio), y: Math.round((b.top + b.height / 2) * devicePixelRatio) });
})()`));
if (!spot) { console.log(JSON.stringify({ error: 'no incoming row' })); process.exit(1); }
adb('shell', 'input', 'swipe', String(spot.x), String(spot.y), String(spot.x), String(spot.y), '900');
await sleep(1500);
const facts = JSON.parse(await evaluate(`(() => {
  const open = document.querySelector('details.rora-msg-actions[open]');
  const a = document.activeElement;
  return JSON.stringify({ menuOpen: Boolean(open), focusRole: a?.getAttribute?.('role') || a?.tagName || null, focusInMenu: Boolean(open && open.contains(a)), marker: open?.dataset?.input ?? null, items: open ? open.querySelectorAll('[role=menuitem]').length : 0 });
})()`));
adb('shell', 'screencap', '-p', '/sdcard/rora-cmp.png');
adb('pull', '/sdcard/rora-cmp.png', `${SP}/private/${name}.png`);
adb('shell', 'rm', '-f', '/sdcard/rora-cmp.png');
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(1200);
facts.afterBack = JSON.parse(await evaluate(`JSON.stringify({ menuOpen: Boolean(document.querySelector('details.rora-msg-actions[open]')), view: document.querySelector('[data-phone-view]')?.dataset.phoneView || null, focus: document.activeElement?.className?.toString().slice(0, 40) || document.activeElement?.tagName })`));
// Leave no row selected.
await evaluate(`document.activeElement?.blur?.()`);
ws.close();
adb('forward', '--remove', 'tcp:9222');
console.log(JSON.stringify({ captured: name, ...facts }));
