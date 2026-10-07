// The message menu opened from its trigger as a keyboard or screen reader would (a key press, then activation):
// does focus move to the first item, does Escape close it with focus back on the trigger, and does Android Back
// close it without leaving the conversation? Reads focus facts only; sends nothing.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const key = async (k, code, keyCode) => {
  const text = k === 'Enter' ? String.fromCharCode(13) : k === ' ' ? ' ' : undefined;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, ...(text ? { text, unmodifiedText: text } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
};
const facts = () => evaluate(`(() => {
  const open = document.querySelector('details.rora-msg-actions[open]');
  const a = document.activeElement;
  const trig = window.__probeTrigger;
  return JSON.stringify({ menuOpen: Boolean(open), focus: a === trig ? 'trigger' : (a?.getAttribute?.('role') || a?.tagName), focusText: a?.getAttribute?.('role') === 'menuitem' ? a.textContent.trim().slice(0, 30) : null, marker: (open || trig?.parentElement)?.dataset?.input ?? null, triggerOpacity: trig ? getComputedStyle(trig).opacity : null, view: document.querySelector('[data-phone-view]')?.dataset.phoneView || null });
})()`);
const out = {};
out.setup = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.main-messages-center .main-chat-row')].filter((r) => !r.classList.contains('is-self') && r.checkVisibility());
  const row = rows[rows.length - 1];
  const trig = row?.querySelector('summary.rora-msg-actions-trigger');
  window.__probeTrigger = trig || null;
  if (!trig) return 'no trigger';
  return 'ok';
})()`);
// A key first (Tab), so the app knows a keyboard is in use, then focus on the trigger, as Tab would.
await key('Tab', 'Tab', 9);
await evaluate(`window.__probeTrigger.focus()`);
await sleep(300);
out.focusedTrigger = JSON.parse(await facts());
await key('Enter', 'Enter', 13);
await sleep(600);
out.afterEnter = JSON.parse(await facts());
await key('Escape', 'Escape', 27);
await sleep(600);
out.afterEscape = JSON.parse(await facts());
// Open again with Enter, then Android's Back button.
await key('Enter', 'Enter', 13);
await sleep(600);
out.reopened = JSON.parse(await facts());
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(1000);
out.afterAndroidBack = JSON.parse(await facts());
await evaluate(`(() => { document.activeElement?.blur?.(); delete window.__probeTrigger; })()`);
ws.close();
adb('forward', '--remove', 'tcp:9222');
console.log(JSON.stringify(out, null, 1));
