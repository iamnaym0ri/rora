// W-A step 3 (coordinated Main physical acceptance; adapted from the B-next inbox-check.mjs): real-UI section
// gestures on C4, plus real taps on every tab (the tap alternative) and a count of inbox POSTs (must stay 0: opening,
// swiping and tapping tabs never acknowledges or reads). Original description:
// B-next inbox checks on the A16 (§2A, the parts that need no new traffic): open the inbox overlay, read its tabs,
// and drive real touch swipes through adb: left through every section to the last, a further left at the last
// (no wrap), right back to the first, a further right at the first, a swipe starting at the screen edge (left to
// the back gestures), a slow short drag (settles back), and a vertical swipe (scrolls, no section change). Then
// how DM rows render today (name or "View profile"; picture, default avatar or letter). Rora's own labels only;
// no row text is read except whether it says "Someone".
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString(), steps: [] };
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
const inboxPosts = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST' && /\/rora\/main\/inbox/.test(m.params.request.url)) inboxPosts.push(new URL(m.params.request.url).pathname); };
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const state = async () => JSON.parse(await evaluate(`JSON.stringify((() => {
  const tabs = [...document.querySelectorAll('.main-inbox-tabs [role="tab"]')];
  const panel = document.getElementById('main-inbox-panel');
  const list = document.querySelector('.main-inbox-list');
  return {
    open: Boolean(document.querySelector('.main-inbox-overlay.is-visible, #main-inbox-overlay')),
    tabs: tabs.map((t) => ({ label: t.textContent.trim(), selected: t.getAttribute('aria-selected') === 'true', tabIndex: t.tabIndex })),
    panelLabelledBy: panel?.getAttribute('aria-labelledby') || null,
    panelRole: panel?.getAttribute('role') || null,
    listScrollTop: list ? Math.round(list.scrollTop) : null,
    listRect: list ? (() => { const r = list.getBoundingClientRect(); const d = window.devicePixelRatio; return { x: Math.round(r.left * d), y: Math.round(r.top * d), w: Math.round(r.width * d), h: Math.round(r.height * d) }; })() : null,
    rows: document.querySelectorAll('.main-inbox-row').length,
  };
})())`) || '{}');
const selected = (s) => (s.tabs || []).find((t) => t.selected)?.label || null;
const swipe = (x1, y1, x2, y2, ms) => adb('shell', 'input', 'swipe', String(x1), String(y1), String(x2), String(y2), String(ms));
// --wait=<ms> between a gesture and its reading (default 1300).
const WAIT = Number((process.argv.find((a) => a.startsWith('--wait=')) || '--wait=1300').split('=')[1]);
out.waitMs = WAIT;
async function step(label, action) { if (action) action(); await sleep(WAIT); const s = await state(); out.steps.push({ label, selected: selected(s), scrollTop: s.listScrollTop }); console.log(`${label}: ${selected(s)} (scrollTop ${s.listScrollTop})`); return s; }

await send('Network.enable');
try {
  // The inbox may already be open (W-A step 3 opens it before the live message): the button toggles, so it is only
  // pressed when the inbox is closed.
  out.alreadyOpen = await evaluate(`Boolean(document.querySelector('.main-inbox-overlay.is-visible'))`);
  if (!out.alreadyOpen) {
    await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
    await sleep(2500);
    out.openButton = await evaluate(`(() => { const b = [...document.querySelectorAll('button[aria-label^="Open inbox"]')].find((x) => x.getBoundingClientRect().width > 0); if (!b) return null; const label = b.getAttribute('aria-label'); b.click(); return label; })()`);
    await sleep(2500);
  }
  const s0 = await state();
  out.initial = s0;
  if (!s0.listRect) throw new Error('inbox list not on screen');
  // The inbox sheet is as tall as its section: every swipe is placed inside the CURRENT list (an empty section's
  // list is short; a swipe below it lands on the backdrop, outside the inbox).
  const at = async () => { const r = (await state()).listRect; return { r, midY: r.y + Math.round(r.h / 2), right: r.x + Math.round(r.w * 0.8), left: r.x + Math.round(r.w * 0.2) }; };
  const swipeLeft = async () => { const g = await at(); swipe(g.right, g.midY, g.left, g.midY, 180); };
  const swipeRight = async () => { const g = await at(); swipe(g.left, g.midY, g.right, g.midY, 180); };
  async function stepAsync(label, act) { await act(); return step(label); }
  // Back to the first section if needed (tap the first tab).
  await evaluate(`document.querySelector('.main-inbox-tabs [role="tab"]')?.click()`); await sleep(1200);
  const n = (s0.tabs || []).length;
  for (let i = 0; i < n - 1; i += 1) await stepAsync(`swipe left ${i + 1}`, swipeLeft);
  await stepAsync('swipe left at the last section (expect no wrap)', swipeLeft);
  for (let i = 0; i < n - 1; i += 1) await stepAsync(`swipe right ${i + 1}`, swipeRight);
  await stepAsync('swipe right at the first section (expect no wrap)', swipeRight);
  await stepAsync('edge start (x=8) swipe left (expect no change)', async () => { const g = await at(); swipe(8, g.midY, Math.round(g.r.w * 0.6), g.midY, 180); });
  await stepAsync('slow short drag left (expect settle back)', async () => { const g = await at(); swipe(g.right, g.midY, g.right - 80, g.midY, 700); });
  await stepAsync('vertical swipe up (expect scroll, same section)', async () => { const g = await at(); swipe(g.r.x + Math.round(g.r.w / 2), g.r.y + Math.round(g.r.h * 0.85), g.r.x + Math.round(g.r.w / 2) + 20, g.r.y + Math.round(g.r.h * 0.2), 300); });
  // Tap alternative: a real tap on each tab, first to last (adb input tap at the tab's centre).
  const tabRects = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('.main-inbox-tabs [role="tab"]')].map((t) => { const r = t.getBoundingClientRect(); const d = window.devicePixelRatio; return { label: t.textContent.trim(), x: Math.round((r.left + r.width / 2) * d), y: Math.round((r.top + r.height / 2) * d) }; }))`) || '[]');
  out.tabTaps = [];
  for (const t of tabRects) { adb('shell', 'input', 'tap', String(t.x), String(t.y)); await sleep(1100); const st = await state(); out.tabTaps.push({ tapped: t.label, selected: selected(st) }); }
  out.rows = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('.main-inbox-row')].slice(0, 12).map((row) => {
    const link = row.querySelector('.main-inbox-actor-link');
    const img = row.querySelector('.main-inbox-row-avatar img');
    return { someone: /\\bSomeone\\b/.test(row.textContent), actorLink: link ? (link.textContent.trim() === 'View profile' ? 'View profile' : 'named') : null,
      avatar: img ? (/default|pfp/i.test(img.getAttribute('src') || '') ? 'default-or-picture' : 'picture') : (row.querySelector('.main-inbox-row-avatar svg') ? 'icon' : 'letter') };
  }))`) || '[]');
  out.closeBack = (() => { adb('shell', 'input', 'keyevent', '4'); return 'back'; })();
  await sleep(1500);
  out.afterBack = await state();
} catch (error) { out.error = String(error?.message || error); }
out.inboxPosts = inboxPosts;
out.ended = new Date().toISOString();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ inboxPosts: out.inboxPosts, tabTaps: out.tabTaps, openButton: out.openButton, tabs: out.initial?.tabs?.map((t) => t.label), panelRole: out.initial?.panelRole, rows: out.rows, afterBackOpen: out.afterBack?.open, error: out.error || null }));
ws.close();
