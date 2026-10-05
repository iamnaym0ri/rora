// B-next: the profile of someone the viewer blocked (810dd7e1). 30 blocks the controlled fixture 54 (rora, not a
// friend) from its profile sheet; the profile must then say "You blocked @rora." with Unblock (not a dead Retry);
// Unblock is tapped with a real touch, the block dialog's primary is confirmed with a real touch, and the relation
// must be back to none with the profile showing again. Restores the relation through the API if anything fails.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString() };
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const relation = async () => JSON.parse(await evaluate(`fetch('https://api.rorasocial.com/rora/main/settings/blocks/relation/54', { credentials: 'include' }).then((r) => r.json()).then((j) => JSON.stringify({ relation: j.relation, blocked: j.blocked }))`) || '{}');
const centre = async (js) => JSON.parse(await evaluate(`(() => { const el = ${js}; if (!el) return 'null'; const r = el.getBoundingClientRect(); const z = window.devicePixelRatio; return JSON.stringify({ x: Math.round((r.left + r.width / 2) * z), y: Math.round((r.top + r.height / 2) * z) }); })()`) || 'null');
const view = () => evaluate(`JSON.stringify({ route: location.pathname, blockedView: document.querySelector('[data-role="profile-blocked-by-viewer"]')?.textContent?.trim() || null, retry: [...document.querySelectorAll('.main-profile-section button')].some((b) => b.textContent.trim() === 'Retry'), more: Boolean(document.querySelector('.main-profile-mobile-action.is-more')) })`);
try {
  out.before = await relation();
  await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`); await sleep(2000);
  await evaluate(`(() => { history.pushState({}, '', '/profile/rora'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`); await sleep(4000);
  await evaluate(`(async () => { document.querySelector('.main-profile-mobile-action.is-more')?.click(); await new Promise((r) => setTimeout(r, 900)); [...document.querySelectorAll('.main-mobile-action-row')].find((b) => b.textContent.trim() === 'Block')?.click(); return true; })()`); await sleep(1500);
  const blockBtn = await centre(`[...document.querySelectorAll('.rora-mod-foot .rora-mod-btn.is-primary')].pop()`);
  if (blockBtn) adb('shell', 'input', 'tap', String(blockBtn.x), String(blockBtn.y)); // a real tap on "Block rora"
  await sleep(4000);
  out.afterBlock = { relation: await relation(), view: JSON.parse(await view() || '{}') };
  const unblockBtn = await centre(`document.querySelector('[data-role="profile-blocked-by-viewer"] button')`);
  if (unblockBtn) adb('shell', 'input', 'tap', String(unblockBtn.x), String(unblockBtn.y)); // real tap: Unblock
  await sleep(1800);
  out.dialog = JSON.parse(await evaluate(`JSON.stringify({ primary: [...document.querySelectorAll('.rora-mod-foot .rora-mod-btn.is-primary')].pop()?.textContent?.trim() || null, note: document.querySelector('.rora-mod-note')?.textContent?.trim() || null })`) || '{}');
  const liftBtn = await centre(`[...document.querySelectorAll('.rora-mod-foot .rora-mod-btn.is-primary')].pop()`);
  if (liftBtn) adb('shell', 'input', 'tap', String(liftBtn.x), String(liftBtn.y)); // real tap: "Unblock rora"
  await sleep(4500);
  out.afterUnblock = { relation: await relation(), view: JSON.parse(await view() || '{}') };
} catch (error) { out.error = String(error?.message || error); }
// Restore if anything above failed to lift the block.
const final = await relation();
if (final.blocked) {
  out.restoredThroughApi = await evaluate(`(async () => { const api = 'https://api.rorasocial.com'; const csrf = await fetch(api + '/rora/main/csrf', { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then((r) => r.json()).then((j) => String(j?.token || '')); const r = await fetch(api + '/rora/main/settings/blocks/54', { method: 'DELETE', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': csrf } }); return String(r.status); })()`);
}
out.final = await relation();
out.ended = new Date().toISOString();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
ws.close();
