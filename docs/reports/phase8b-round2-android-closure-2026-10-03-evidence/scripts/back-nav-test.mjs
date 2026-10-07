// Round 2 A2, approved default 7: system Back from a profile opened inside a conversation returns to that
// conversation (thread view, same scroll), the next Back closes it to the list, and nothing loops. Also: the DM
// header's profile link opens by username (no pullUser), a sheet open on the profile closes first, and a profile
// reached with no conversation behind it falls back as before. Records routes, the phone view, scroll and the
// profile requests; no message text.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const back = () => execFileSync(ADB, ['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map(); const reqs = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.requestWillBeSent') {
    const u = new URL(m.params.request.url);
    if (/\/rora\/main\/(pullUser|profile)/.test(u.pathname) && m.params.request.method !== 'OPTIONS') reqs.push(`${m.params.request.method} ${u.pathname.replace(/\/\d+(?=\/|$)/g, '/:id').replace(/resolve\/[^/]+/, 'resolve/:name')}`);
  }
};
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = async () => JSON.parse(await evaluate(`JSON.stringify({ route: location.pathname, view: [...document.querySelectorAll('[data-phone-view]')].map((el) => el.dataset.phoneView)[0] || null, idx: history.state?.idx ?? null, scroll: (() => { const sc = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); return sc ? Math.round(sc.scrollTop) : null; })() })`));
await send('Network.enable', {});
const out = { steps: [] };
const step = async (label) => { out.steps.push({ label, ...(await state()) }); };
// Start on the list, open the conversation, scroll up a little so "same scroll" is meaningful.
await evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => /messages/i.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return true; })()`);
await sleep(2500);
if ((await state()).view === 'thread') { back(); await sleep(1200); }
await evaluate(`(() => { const row = [...document.querySelectorAll('.main-thread-row')].find((r) => r.checkVisibility() && /missMakim4/.test(r.textContent)); (row?.querySelector('.main-thread-row-body') || row)?.click(); return Boolean(row); })()`);
await sleep(3500);
await evaluate(`(() => { const sc = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); if (sc) sc.scrollTop = Math.max(0, sc.scrollHeight - sc.clientHeight - 600); return true; })()`);
await sleep(800);
await step('chat open, scrolled up 600');
// 1. The DM header's name opens the profile.
reqs.length = 0;
const t0 = Date.now();
await evaluate(`(() => { const l = [...document.querySelectorAll('.main-chat-head-profile-link')].find((x) => x.checkVisibility()); l?.click(); return Boolean(l); })()`);
let opened = null;
for (let i = 0; i < 40; i += 1) { await sleep(150); const s = await state(); if (s.route.startsWith('/profile/')) { opened = Date.now() - t0; break; } }
await sleep(3500);
out.headerProfile = { routeAfterMs: opened, requests: [...reqs] };
await step('profile from the header');
// 2. A sheet on the profile closes first: open the actions sheet if there is one.
const sheet = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.checkVisibility() && /more profile actions|profile actions/i.test(x.getAttribute('aria-label') || '')); if (!b) return false; b.click(); return true; })()`);
await sleep(900);
if (sheet) { await step('profile actions sheet open'); back(); await sleep(900); await step('Back 1: sheet closed'); }
// 3. System Back: the conversation, then the list, then away.
back(); await sleep(2500); await step('Back: from the profile');
back(); await sleep(1500); await step('Back: from the conversation');
back(); await sleep(1500); await step('Back: from the list');
// 4. A profile with no conversation behind it: open one from the dock search result path is not available, so
//    use the own profile's friends row (no messageThreadReturn) and press Back.
await evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => /profile/i.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return true; })()`);
await sleep(3000);
await evaluate(`(() => { const r = document.querySelector('.main-profile-friend-row'); r?.click(); return Boolean(r); })()`);
await sleep(3500);
await step('friend profile from the own profile');
back(); await sleep(2500); await step('Back: from that profile');
ws.close();
console.log(JSON.stringify(out, null, 1));
