// Does the delete confirmation (a sheet over the composer, itself a modal) take REAL taps and focus? DevTools
// clicks bypass `inert`; a finger does not. Publishes one Private "[8B test]" tweet (as delete-check.mjs), opens the
// confirmation, reads whether it sits inside an inert subtree and where focus is, then taps "Keep it" and later
// "Delete" with adb (real touch). Cleans up: if the real tap cannot delete, the post is deleted through the API.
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
let id = 0; const pending = new Map(); const bodies = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = async (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.responseReceived') { let u; try { u = new URL(p.response.url); } catch { return; } if (/\/rora\/main\/content\/create$/.test(u.pathname) && p.response.status === 201) bodies.set(p.requestId, true); if (/\/rora\/main\/content\/\d+$/.test(u.pathname)) (out.deletes ||= []).push(`${p.response.status}`); }
  else if (m.method === 'Network.loadingFinished' && bodies.has(p.requestId)) { bodies.delete(p.requestId); const b = await send('Network.getResponseBody', { requestId: p.requestId }); try { out.postId = JSON.parse(b.result?.body || '{}').id; } catch { /* unreadable */ } }
};
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Network.enable');
const click = (js) => evaluate(`(() => { const el = ${js}; if (!el) return false; el.click(); return true; })()`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && b.getBoundingClientRect().width > 0)`;
const confirmState = () => evaluate(`JSON.stringify((() => {
  const d = [...document.querySelectorAll('[role="alertdialog"], [role="dialog"]')].filter((x) => /Delete this/.test(x.textContent)).pop();
  if (!d) return { open: false };
  const a = document.activeElement;
  const btn = (t) => { const b = [...d.querySelectorAll('button')].find((x) => x.textContent.trim() === t); if (!b) return null; const r = b.getBoundingClientRect(); const z = window.devicePixelRatio; return { x: Math.round((r.left + r.width / 2) * z), y: Math.round((r.top + r.height / 2) * z) }; };
  return { open: true, inertAncestor: Boolean(d.closest('[inert]')), focusInside: d.contains(a), focus: !a || a === document.body ? 'body' : (a.getAttribute('aria-label') || a.textContent.trim().slice(0, 20)), keep: btn('Keep it'), del: btn('Delete') };
})())`);

try {
  await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`); await sleep(2500);
  await click(`document.querySelector('[aria-label="Open menu"]')`); await sleep(900);
  await click(byText('.main-mobile-action-row', 'Create on Main')); await sleep(1800);
  await click(byText('.main-composer-type-switch-btn', 'Tweet')); await sleep(500);
  await evaluate(`(() => { const t = document.querySelector('.main-composer-overlay textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, '[8B test] delete real-tap ' + new Date().toISOString().slice(11, 19) + 'Z'); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`); await sleep(400);
  await click(byText('.main-composer-nav-btn', 'Next')); await sleep(1200);
  await evaluate(`(() => { const s = document.querySelector('select[aria-label="Choose who can see this content"]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'private'); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`); await sleep(400);
  await click(byText('.main-composer-nav-btn', 'Publish')); await sleep(4500);
  await click(`document.querySelector('[data-role="composer-created-delete"]')`); await sleep(1500);
  out.opened = JSON.parse(await confirmState() || '{}');
  if (out.opened.keep) adb('shell', 'input', 'tap', String(out.opened.keep.x), String(out.opened.keep.y));
  await sleep(1500);
  out.afterRealKeep = JSON.parse(await confirmState() || '{}');
  if (out.afterRealKeep.open) { await click(byText('button', 'Keep it')); await sleep(900); out.keepNeededJsClick = true; }
  await click(`document.querySelector('[data-role="composer-created-delete"]')`); await sleep(1500);
  const again = JSON.parse(await confirmState() || '{}');
  out.reopened = again;
  if (again.del) adb('shell', 'input', 'tap', String(again.del.x), String(again.del.y));
  await sleep(3500);
  out.afterRealDelete = { confirm: JSON.parse(await confirmState() || '{}'), composer: await evaluate(`Boolean(document.querySelector('.main-composer-overlay'))`) };
} catch (error) { out.error = String(error?.message || error); }
// Cleanup: a post the real tap could not delete goes through the API.
if (out.postId) {
  out.cleanup = await evaluate(`(async () => {
    const api = 'https://api.rorasocial.com';
    const g = await fetch(api + '/rora/main/content/${out.postId}', { credentials: 'include' });
    if (g.status === 404) return 'already gone';
    const csrf = await fetch(api + '/rora/main/csrf', { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then((r) => r.json()).then((j) => String(j?.token || ''));
    const d = await fetch(api + '/rora/main/content/${out.postId}', { method: 'DELETE', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': csrf } });
    return 'deleted through the API: ' + d.status;
  })()`);
  // Close a composer left open.
  await evaluate(`(() => { const d = document.querySelector('[data-role="composer-published-done"]'); if (d) d.click(); return true; })()`);
}
out.ended = new Date().toISOString();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
ws.close();
