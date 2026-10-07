// W-M (owner report, 6 Oct): a message the server refused must stay in its conversation, "Not sent", until the user
// retries or deletes it. On the A16, conversation 2 open: one labelled send is refused by the harness (its POST is
// answered 413 at the request stage, so nothing reaches the server); then the user goes to another conversation and
// comes back, then leaves Messages and comes back, then Rora restarts. Records the cue's row each time (Rora's
// labels only). Usage: node wm-failed-persist.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const PKG = 'com.rorasocial.app';
const TEXT = `[8B test] WM1 refused ${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`;
const out = { started: new Date().toISOString(), cue: TEXT, steps: [] };
let s = null;
const ev = (e) => s.eval(e);
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
const openThread = async (id) => {
  await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(3000);
  const r = await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '${id}'; }); if (!r) return 'missing'; r.click(); return 'ok'; })()`);
  await sleep(3500);
  return r;
};
const row = () => ev(`JSON.stringify([...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].filter((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(TEXT)})).map((r) => r.classList.contains('is-failed') ? 'failed: ' + (r.querySelector('.main-chat-row-failed')?.textContent || '').trim() : r.classList.contains('is-pending') ? 'pending' : 'sent'))`);
const store = () => ev(`JSON.stringify((() => { const j = JSON.parse(localStorage.getItem('rora.recovery.v1') || 'null'); const rows = j ? (Array.isArray(j.rows) ? j.rows : Object.values(j.rows || {})) : []; return rows.map((r) => String(r?.key || '').slice(0, 48)); })())`);

try {
  s = await attach({ start: false });
  log('conversation 2', { open: await openThread(2) });
  let refused = 0;
  s.on(async (m) => {
    if (m.method !== 'Fetch.requestPaused') return;
    const p = m.params;
    try {
      if (p.request.method === 'POST' && /\/rora\/main\/messages\/send/.test(p.request.url)) {
        refused += 1;
        await s.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 413,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'https://localhost' }, { name: 'Access-Control-Allow-Credentials', value: 'true' }],
          body: Buffer.from(JSON.stringify({ message: 'File too large' })).toString('base64') });
        return;
      }
      await s.send('Fetch.continueRequest', { requestId: p.requestId });
    } catch { /* gone */ }
  });
  await s.send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/messages/send*', requestStage: 'Request' }] });
  await ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(TEXT)}); t.dispatchEvent(new Event('input', { bubbles: true })); setTimeout(() => document.querySelector('.main-chat-send-btn')?.click(), 150); })()`);
  await sleep(6000);
  log('refused send', { posts: refused, row: JSON.parse(await row()), store: JSON.parse(await store()) });
  await s.send('Fetch.disable');
  log('another conversation (group 209)', { open: await openThread(209) });
  log('back in conversation 2', { open: await openThread(2), row: JSON.parse(await row()), store: JSON.parse(await store()) });
  await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2500);
  log('Messages left and reopened', { open: await openThread(2), row: JSON.parse(await row()) });
  try { s.close(); } catch { /* */ }
  adb('shell', 'am', 'force-stop', PKG); await sleep(800);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(9000);
  s = await attach({ start: false });
  log('after a restart', { open: await openThread(2), row: JSON.parse(await row()), store: JSON.parse(await store()) });
  const server = await ev(`(async () => { const j = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=10', { credentials: 'include' })).json(); return JSON.stringify((j.messages || []).filter((m) => (m.body || '').trim() === ${JSON.stringify(TEXT)}).map((m) => m.id)); })()`);
  log('server copies (expected none)', { ids: JSON.parse(server) });
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally {
  try { await s.send('Fetch.disable'); } catch { /* */ }
  try { await ev(`(() => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`); } catch { /* */ }
  try { s.close(); } catch { /* */ }
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
