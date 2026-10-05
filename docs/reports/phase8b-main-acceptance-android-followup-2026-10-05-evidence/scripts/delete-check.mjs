// B-next author Main delete on the A16 (§7.2 item 1): one Private "[8B test]" Main tweet through the phone menu's
// Create on Main, then the composer's "Posted to Main" panel: Delete post → "Keep it" (cancel) → Delete post →
// Delete; the post must be gone from the server (GET → 404) and a repeat DELETE answers 404 (already gone). Records
// statuses, the panel's own wording, the confirmation's buttons and the created post id. Nobody else can see a Private
// post. Usage: node delete-check.mjs <out.json> [--answer-fail]  (--answer-fail: the first DELETE is failed at the
// request stage through DevTools, to see the inline error and "Try again"; the retry then goes to the server)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const FAIL_FIRST = process.argv.includes('--answer-fail');
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString(), steps: [], requests: [] };
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const bodies = new Map(); let failed = 0;
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = async (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.responseReceived') {
    let u; try { u = new URL(p.response.url); } catch { return; }
    if (/\/rora\/main\/content\/(create|\d+)$/.test(u.pathname)) { out.requests.push(`${new Date().toISOString().slice(11, 23)}Z ${p.response.status} ${u.pathname}`); bodies.set(p.requestId, u.pathname); }
  } else if (m.method === 'Network.loadingFinished' && bodies.has(p.requestId)) {
    const path = bodies.get(p.requestId); bodies.delete(p.requestId);
    if (path.endsWith('/create')) {
      const b = await send('Network.getResponseBody', { requestId: p.requestId });
      try { const j = JSON.parse(b.result?.body || '{}'); out.created = { id: j.id ?? null, visibility: j.visibility ?? null, review: j.review ?? null, authorUserId: j.author?.userId ?? null }; } catch { /* unreadable */ }
    }
  } else if (m.method === 'Fetch.requestPaused') {
    if (FAIL_FIRST && p.request.method === 'DELETE' && failed === 0) { failed += 1; out.requests.push('DELETE failed on purpose (harness, before the server)'); ws.send(JSON.stringify({ id: ++id, method: 'Fetch.failRequest', params: { requestId: p.requestId, errorReason: 'ConnectionReset' } })); }
    else ws.send(JSON.stringify({ id: ++id, method: 'Fetch.continueRequest', params: { requestId: p.requestId } }));
  }
};
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Network.enable');
if (FAIL_FIRST) await send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/content/*', requestStage: 'Request' }] });
const click = (js) => evaluate(`(() => { const el = ${js}; if (!el) return false; el.click(); return true; })()`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && b.getBoundingClientRect().width > 0)`;
const step = async (label, extra = {}) => { const s = { label, at: new Date().toISOString().slice(11, 23) + 'Z', ...extra, ui: JSON.parse(await evaluate(`JSON.stringify({
  composer: Boolean(document.querySelector('.main-composer-overlay')),
  published: document.querySelector('[data-role="composer-create-published"]')?.textContent?.trim() || null,
  held: document.querySelector('[data-role="composer-create-review"]')?.textContent?.trim() || null,
  deleteButton: Boolean(document.querySelector('[data-role="composer-created-delete"]')),
  confirm: (() => { const d = [...document.querySelectorAll('[role="alertdialog"], [role="dialog"]')].filter((x) => /Delete this/.test(x.textContent)).pop(); return d ? { title: d.querySelector('h1,h2,h3')?.textContent?.trim() || null, buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean), alert: d.querySelector('[role="alert"]')?.textContent?.trim() || null, focused: (() => { const a = document.activeElement; if (!a || a === document.body) return 'body'; return (a.getAttribute('aria-label') || a.getAttribute('data-role') || a.tagName + ':' + (a.textContent || '').trim().slice(0, 20)); })() } : null; })(),
})`) || '{}') }; out.steps.push(s); console.log(JSON.stringify(s)); };

try {
  await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  await sleep(2500);
  await click(`document.querySelector('[aria-label="Open menu"]')`); await sleep(900);
  await click(byText('.main-mobile-action-row', 'Create on Main')); await sleep(1800);
  await click(byText('.main-composer-type-switch-btn', 'Tweet')); await sleep(500);
  const text = `[8B test] delete check ${new Date().toISOString().slice(11, 19)}Z`;
  out.text = text;
  await evaluate(`(() => { const t = document.querySelector('.main-composer-overlay textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(500);
  await click(byText('.main-composer-nav-btn', 'Next')); await sleep(1200);
  out.privacy = await evaluate(`(() => { const s = document.querySelector('select[aria-label="Choose who can see this content"]'); if (!s) return 'no select'; const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'private'); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
  await sleep(500);
  await step('before publish');
  await click(byText('.main-composer-nav-btn', 'Publish')); await sleep(4500);
  await step('after publish');
  await click(`document.querySelector('[data-role="composer-created-delete"]')`); await sleep(1200);
  await step('confirmation open');
  await click(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Keep it' && b.getBoundingClientRect().width > 0)`); await sleep(1000);
  await step('after Keep it');
  await click(`document.querySelector('[data-role="composer-created-delete"]')`); await sleep(1200);
  await click(`[...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')].find((b) => b.textContent.trim() === 'Delete' && b.getBoundingClientRect().width > 0)`); await sleep(3000);
  await step('after Delete');
  if (FAIL_FIRST) {
    await click(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Try again' && b.getBoundingClientRect().width > 0)`); await sleep(3000);
    await step('after Try again');
  }
  if (out.created?.id) {
    out.after = JSON.parse(await evaluate(`(async () => {
      const api = 'https://api.rorasocial.com';
      const get = await fetch(api + '/rora/main/content/${out.created.id}', { credentials: 'include' });
      const csrf = await fetch(api + '/rora/main/csrf', { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then((r) => r.json()).then((j) => String(j?.token || ''));
      const again = await fetch(api + '/rora/main/content/${out.created.id}', { method: 'DELETE', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': csrf } });
      return JSON.stringify({ getAfter: get.status, deleteAgain: again.status });
    })()`) || '{}');
  }
} catch (error) { out.error = String(error?.message || error); }
try { await send('Fetch.disable'); } catch { /* closed */ }
out.ended = new Date().toISOString();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ created: out.created, privacy: out.privacy, after: out.after, requests: out.requests, error: out.error || null }));
ws.close();
