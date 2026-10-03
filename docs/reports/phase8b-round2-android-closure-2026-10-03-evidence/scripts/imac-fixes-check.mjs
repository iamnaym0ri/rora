// Round 2 A1: the iMac's shared fixes on the A16, in the open conversation with the owner's other account.
// - 1ae72ceb: the last message's "…" menu opens upward and fully visible; the first visible message's opens
//   downward; asking to delete keeps the confirmation visible (it is CANCELLED, never confirmed).
// - 2a756c2d: at the bottom, opening the keyboard keeps the newest message in view; scrolled up, the place is kept.
// - 5d36d89a: with the keyboard up, an in-place notice is positioned on screen (the fixed-origin probe reads 0,0).
// Geometry only; no message text is read out.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const evaluate = (expression) => new Promise((r) => { const n = ++id; pending.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { returnByValue: true, awaitPromise: true, expression } })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
out.view = await evaluate(`location.pathname + ' ' + ([...document.querySelectorAll('[data-phone-view]')].map((el) => el.dataset.phoneView)[0] || '-')`);
// Scroll to the bottom first.
await evaluate(`(() => { const s = document.querySelector('.main-chat-list, [class*=chat-scroll], [class*=messages-scroll]'); const sc = s || [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); if (sc) sc.scrollTop = sc.scrollHeight; return Boolean(sc); })()`);
await sleep(600);
const menuState = (which) => `(() => {
  const rows = [...document.querySelectorAll('.main-chat-row')].filter((r) => r.checkVisibility());
  const row = ${which === 'last' ? 'rows[rows.length - 1]' : 'rows.find((r) => r.getBoundingClientRect().top > 120)'};
  const details = row && row.querySelector('details.rora-msg-actions');
  if (!details) return JSON.stringify({ error: 'no menu on that row' });
  details.open = true; details.dispatchEvent(new Event('toggle'));
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const pop = details.querySelector('.rora-msg-actions-popover');
    const r = pop.getBoundingClientRect();
    let top = 0, bottom = innerHeight;
    for (let n = details.parentElement; n; n = n.parentElement) { if (/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowY)) { const b = n.getBoundingClientRect(); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); } }
    const composer = document.querySelector('.main-chat-composer, [class*=composer]');
    const c = composer ? composer.getBoundingClientRect() : null;
    const result = { drop: details.dataset.drop || 'down', menuTop: Math.round(r.top), menuBottom: Math.round(r.bottom), visibleTop: Math.round(top), visibleBottom: Math.round(bottom), fullyVisible: r.top >= top - 1 && r.bottom <= bottom + 1, overlapsComposer: c ? (r.bottom > c.top + 1 && r.top < c.bottom) : null, items: pop.querySelectorAll('[role=menuitem]').length };
    details.open = false; details.dispatchEvent(new Event('toggle'));
    done(JSON.stringify(result));
  })));
})()`;
out.lastMessageMenu = JSON.parse(await evaluate(menuState('last')));
await sleep(300);
out.upperMessageMenu = JSON.parse(await evaluate(menuState('upper')));
// Delete confirmation on the newest OWN message: open the menu, ask to delete, measure, then cancel.
out.deleteConfirm = JSON.parse(await evaluate(`(async () => {
  const rows = [...document.querySelectorAll('.main-chat-row')].filter((r) => r.checkVisibility() && r.querySelector('details.rora-msg-actions'));
  const own = rows.reverse().find((r) => [...r.querySelectorAll('.rora-msg-actions-popover [role=menuitem]')].some((b) => /delete/i.test(b.textContent)));
  if (!own) return JSON.stringify({ skipped: 'no own message with Delete on screen' });
  const details = own.querySelector('details.rora-msg-actions');
  details.open = true; details.dispatchEvent(new Event('toggle'));
  await new Promise((r) => setTimeout(r, 150));
  const del = [...details.querySelectorAll('[role=menuitem]')].find((b) => /delete/i.test(b.textContent));
  del.click();
  await new Promise((r) => setTimeout(r, 400));
  const confirm = [...document.querySelectorAll('button')].find((b) => b.checkVisibility() && /^(confirm|delete|yes)/i.test(b.textContent.trim()) && b !== del);
  const cancel = [...document.querySelectorAll('button')].find((b) => b.checkVisibility() && /^(cancel|keep|no)/i.test(b.textContent.trim()));
  const pop = details.querySelector('.rora-msg-actions-popover');
  const pr = pop && details.open ? pop.getBoundingClientRect() : null;
  const cr = (confirm || cancel)?.getBoundingClientRect();
  const result = { confirmShown: Boolean(confirm || cancel), confirmTop: cr ? Math.round(cr.top) : null, confirmBottom: cr ? Math.round(cr.bottom) : null, innerHeight, drop: details.dataset.drop || 'down', popoverBottom: pr ? Math.round(pr.bottom) : null };
  if (cancel) cancel.click(); else { details.open = false; details.dispatchEvent(new Event('toggle')); }
  await new Promise((r) => setTimeout(r, 300));
  result.cancelled = Boolean(cancel);
  return JSON.stringify(result);
})()`));
// Keyboard: bottom-follow. Tap the composer field with a real touch so the soft keyboard opens.
const field = JSON.parse(await evaluate(`(() => { const f = document.querySelector('.main-chat-composer textarea, textarea[placeholder]'); if (!f) return 'null'; const r = f.getBoundingClientRect(); return JSON.stringify({ x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }); })()`));
const scrollerState = `(() => { const sc = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); if (!sc) return 'null'; const rows = [...sc.querySelectorAll('.main-chat-row')]; const last = rows[rows.length - 1].getBoundingClientRect(); const box = sc.getBoundingClientRect(); return JSON.stringify({ distanceFromBottom: Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight), clientHeight: sc.clientHeight, lastRowBottom: Math.round(last.bottom), scrollerBottom: Math.round(box.bottom), newestVisible: last.bottom <= box.bottom + 2 && last.top < box.bottom, jumpButton: Boolean([...document.querySelectorAll('button')].find((b) => b.checkVisibility() && /latest|newest|jump|down/i.test(b.getAttribute('aria-label') || ''))) }); })()`;
out.atBottomBeforeKeyboard = JSON.parse(await evaluate(scrollerState));
if (field) { adb('shell', 'input', 'tap', String(field.x), String(field.y)); await sleep(1500); }
out.atBottomWithKeyboard = JSON.parse(await evaluate(scrollerState));
out.keyboardInset = await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-inset') || getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset') || 'n/a'`);
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1000);
// Scrolled up: the place is kept through the keyboard.
await evaluate(`(() => { const sc = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); sc.scrollTop = Math.max(0, sc.scrollHeight - sc.clientHeight - 1400); return true; })()`);
await sleep(800);
const upBefore = JSON.parse(await evaluate(scrollerState));
if (field) { adb('shell', 'input', 'tap', String(field.x), String(field.y)); await sleep(1500); }
const upWith = JSON.parse(await evaluate(scrollerState));
out.scrolledUp = { before: upBefore, withKeyboard: upWith };
// The fixed-origin probe with the keyboard up (5d36d89a): AppNoticeHost reads it to place notices.
out.fixedOriginWithKeyboard = await evaluate(`(() => { const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0'; document.body.appendChild(p); const r = p.getBoundingClientRect(); p.remove(); return JSON.stringify({ x: r.left, y: r.top, visualViewportOffsetTop: Math.round(window.visualViewport?.offsetTop || 0) }); })()`);
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(800);
await evaluate(`(() => { const sc = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); if (sc) sc.scrollTop = sc.scrollHeight; return true; })()`);
ws.close();
console.log(JSON.stringify(out, null, 1));
