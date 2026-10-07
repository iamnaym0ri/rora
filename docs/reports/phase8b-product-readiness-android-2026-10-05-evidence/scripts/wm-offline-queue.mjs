// W-M M8 (accepted draft / queue honesty) on the A16, live: conversation 2 open on screen; Wi-Fi and mobile data off
// over adb (USB keeps adb); a labelled send must not show as sent; a draft survives leaving the conversation and an
// app restart; the network back on, the send goes once (retried by a tap if the app asks for one). Network restored in
// every case. Records the cue's copies (pending / failed / sent, Rora's fail label), the composer's draft (only its
// equality to the cue), recovery-store rows (keys, kinds, states) and the server's copies by exact text.
// Usage: node wm-offline-queue.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const PKG = 'com.rorasocial.app';
const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
const QUEUED = `[8B test] WM1 M8 queued ${stamp}`;
const DRAFT = `[8B test] WM1 M8 draft ${stamp}`;
const out = { started: new Date().toISOString(), queued: QUEUED, draft: DRAFT, steps: [] };
let s = null;
const ev = (e) => s.eval(e);
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
const until = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(200); } return false; };
const ON_SCREEN = `(() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return Boolean(b && b.width > 0 && b.height > 0 && document.querySelector('.main-messages-center .main-chat-body .main-chat-row')); })()`;
const openThread = async () => {
  await ev(`(() => { history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2500);
  await ev(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '2'; }); r?.click(); })()`);
  return until(ON_SCREEN);
};
const copies = () => ev(`JSON.stringify([...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].filter((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(QUEUED)})).map((r) => r.classList.contains('is-failed') ? 'failed: ' + (r.querySelector('.main-chat-row-failed')?.textContent || '').trim() : r.classList.contains('is-pending') ? 'pending' : 'sent'))`);
const composer = () => ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); return t ? (t.value === ${JSON.stringify(DRAFT)} ? 'the draft' : (t.value ? 'other text (' + t.value.length + ')' : 'empty')) : 'no composer'; })()`);
const setComposer = (text) => ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); if (!t) return 'no composer'; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return 'set'; })()`);
const recovery = () => ev(`JSON.stringify((() => { try { const j = JSON.parse(localStorage.getItem('rora.recovery.v1') || '{}'); const rows = j.rows || j.entries || j; return Object.entries(rows).filter(([k]) => /:main:2|main_message|message/.test(k)).map(([k, v]) => ({ key: k.slice(0, 40), kind: v?.kind ?? null, state: v?.state ?? v?.status ?? null, hasText: Boolean(v?.draft?.text || v?.text || v?.body) })); } catch (e) { return 'unreadable'; } })())`);
const serverCopies = () => ev(`(async () => { const j = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=40', { credentials: 'include' })).json(); return JSON.stringify((j.messages || []).filter((m) => (m.body || '').trim() === ${JSON.stringify(QUEUED)}).map((m) => m.id)); })()`);
const network = (on) => {
  adb('shell', 'svc', 'wifi', on ? 'enable' : 'disable');
  adb('shell', 'svc', 'data', on ? 'enable' : 'disable');
};
const relaunch = async () => {
  try { s?.close(); } catch { /* closed */ }
  adb('shell', 'am', 'force-stop', PKG);
  await sleep(800);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(9000);
  s = await attach();
  await s.send('Runtime.enable');
};

try {
  s = await attach();
  log('thread on screen', { onScreen: await openThread() });
  network(false);
  const offline = await until(`!navigator.onLine`, 20000);
  log('network off', { pageOffline: offline });
  await setComposer(QUEUED);
  await sleep(200);
  log('send pressed (offline)', { result: await ev(`(() => { const b = document.querySelector('.main-chat-send-btn'); if (!b) return 'no send button'; if (b.disabled) return 'send disabled'; b.click(); return 'clicked'; })()`) });
  let last = '';
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) { const c = await copies(); if (c !== last) { log('copies', { atMs: Date.now() - t0, copies: JSON.parse(c) }); last = c; } await sleep(250); }
  await setComposer(DRAFT);
  await sleep(1500);
  log('draft typed', { composer: await composer() });
  await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2500);
  log('back in the conversation', { onScreen: await openThread(), composer: await composer(), copies: JSON.parse(await copies()) });
  log('recovery store (offline)', { rows: JSON.parse(await recovery()) });
  await relaunch();
  log('after app restart', { onScreen: await openThread(), composer: await composer(), copies: JSON.parse(await copies()), recovery: JSON.parse(await recovery()), online: await ev('navigator.onLine') });
  network(true);
  const online = await until(`navigator.onLine`, 30000);
  log('network on', { pageOnline: online });
  last = '';
  const t1 = Date.now();
  while (Date.now() - t1 < 25000) { const c = await copies(); if (c !== last) { log('copies', { atMs: Date.now() - t1, copies: JSON.parse(c) }); last = c; } await sleep(250); }
  if (JSON.parse(await copies()).some((x) => x.startsWith('failed'))) {
    log('retry tapped', { result: await ev(`(() => { const r = [...document.querySelectorAll('.main-messages-center .main-chat-row.is-self.is-failed')].find((x) => (x.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(QUEUED)})); const b = r?.querySelector('.main-chat-row-failed'); if (!b) return 'no retry'; b.click(); return 'tapped'; })()`) });
    last = '';
    const t2 = Date.now();
    while (Date.now() - t2 < 15000) { const c = await copies(); if (c !== last) { log('copies', { atMs: Date.now() - t2, copies: JSON.parse(c) }); last = c; } await sleep(250); }
  }
  log('server', { ids: JSON.parse(await serverCopies()) });
  await setComposer('');
  await sleep(1200);
  log('draft cleared', { composer: await composer(), recovery: JSON.parse(await recovery()) });
} catch (err) { out.error = String(err?.stack || err); }
finally {
  try { network(true); } catch { /* best effort */ }
  out.networkRestored = { wifi: adb('shell', 'settings', 'get', 'global', 'wifi_on').trim(), mobileData: adb('shell', 'settings', 'get', 'global', 'mobile_data').trim() };
  try { await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`); } catch { /* */ }
  try { s?.close(); } catch { /* */ }
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
