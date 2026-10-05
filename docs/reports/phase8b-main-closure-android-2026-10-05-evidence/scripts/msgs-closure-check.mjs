// Phase 8B Main closure, A2 messaging checks on the A16 (debug build, DevTools on localhost:9222).
// One scenario per run:  node msgs-closure-check.mjs <scenario> [--thread=2]
//   rst        the send's answer is cut after the server's 201 (ConnectionReset)
//   hang       the send's answer never comes (held at the response stage until the request is let go)
//   late       the send's answer is held 4 s, then released
//   twins      two identical messages sent back to back (both answers normal)
//   twins-rst  two identical messages, the first answer cut
//   attach     a generated 8x8 PNG with its answer cut
//   away       answer held 6 s while the sender leaves Messages (Feed) and comes back
//   older      Load older survives a since load and a reread (own send), and stays contiguous
//   race       an older page held 3 s while our own send rereads the conversation
// Every sample counts the cue's copies on screen (pending / sent / failed) every 50 ms; the server's copies are
// counted from the thread API by the cue's exact text. Only the cue texts written here are read. Privacy: no
// other message text, names or ids leave the phone; the thread is the controlled DM of accounts 30 and 28.
import { appendFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT_DIR = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/36af3c69-c49a-4663-9d91-b29b684a8a87/scratchpad/mc/runs';
const SCENARIO = process.argv[2];
const THREAD = Number((process.argv.find((a) => a.startsWith('--thread=')) || '--thread=2').split('=')[1]);
const API = 'https://api.rorasocial.com';
const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
const OUT = `${OUT_DIR}/${SCENARIO}-${stamp}.json`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString().slice(11, 23) + 'Z';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const result = { scenario: SCENARIO, thread: THREAD, started: new Date().toISOString(), log: [], network: [] };
const log = (line) => { const l = `${utc()} ${line}`; result.log.push(l); console.log(l); };
const save = () => writeFileSync(OUT, JSON.stringify(result, null, 1));

// ── DevTools ────────────────────────────────────────────────────────────────────────────────────────────────────
let ws = null, id = 0, fetchHandler = null;
const pending = new Map();
function send(method, params = {}, timeoutMs = 10000) {
  return new Promise((resolve) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) { resolve({ error: { message: 'no session' } }); return; }
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); resolve({ error: { message: 'timeout' } }); }, timeoutMs);
    pending.set(n, (m) => { clearTimeout(timer); resolve(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
}
const evaluate = async (expression) => {
  const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'evaluate failed');
  return m.result?.result?.value;
};
function onMessage(ev) {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    const path = u.pathname, method = p.request.method;
    if (method === 'POST' && path === '/rora/main/messages/send') result.network.push(`${utc()} send POST`);
    else if (method === 'GET' && path.startsWith('/rora/main/actions/main_message/')) result.network.push(`${utc()} operation check`);
    else if (method === 'GET' && new RegExp(`/messages/threads/${THREAD}$`).test(path)) {
      const q = u.searchParams;
      result.network.push(`${utc()} thread ${q.get('since') ? 'since' : q.get('before') ? 'older' : 'full'} limit=${q.get('limit')}`);
    } else if (method === 'POST' && /\/messages\/threads\/\d+\/read$/.test(path)) result.network.push(`${utc()} read POST`);
  } else if (m.method === 'Network.loadingFailed') {
    result.network.push(`${utc()} request failed (${p.errorText}${p.canceled ? ', canceled' : ''})`);
  } else if (m.method === 'Fetch.requestPaused') {
    const reply = (method, params) => ws.send(JSON.stringify({ id: ++id, method, params }));
    if (fetchHandler) fetchHandler(p, reply); else reply('Fetch.continueRequest', { requestId: p.requestId });
  }
}
async function attach() {
  const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
  if (!pid) throw new Error('Rora is not running');
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const list = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  if (!page) throw new Error('no Rora page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = onMessage;
  await send('Network.enable');
  result.pid = pid;
}

// ── The conversation ────────────────────────────────────────────────────────────────────────────────────────────
const ROWS = `[...document.querySelectorAll('.main-messages-center .main-chat-row')]`;
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return location.pathname + location.search; })()`);
// The controlled DM (thread 2, accounts 30 and 28), opened the way a person does: Messages, then its row. A Verse
// route is left through Main first (its own back handling owns popstate there).
const openThread = async () => {
  if (!/^\/main\//.test(await evaluate('location.pathname'))) { await go('/main/feed'); await sleep(2500); }
  await go('/main/messages'); await sleep(2500);
  const ok = await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => /iamnaym0ri/i.test(x.innerText)); if (r) r.click(); return Boolean(r); })()`);
  await sleep(3000);
  const open = await evaluate(`document.querySelectorAll('.main-messages-center .main-chat-row').length`);
  log(`thread row ${ok ? 'tapped' : 'NOT FOUND'}; ${open} rows on screen`);
  if (!open) throw new Error('the conversation did not open');
};
const copies = (text) => evaluate(`JSON.stringify(${ROWS}.filter((r) => r.classList.contains('is-self') && (r.querySelector('.main-chat-text')?.textContent || '').trim() === ${JSON.stringify(text)}).map((r) => r.classList.contains('is-failed') ? 'failed' : r.classList.contains('is-pending') ? 'pending' : 'sent'))`);
const typeAndSend = (text) => evaluate(`(() => {
  const t = document.querySelector('.main-chat-compose textarea');
  if (!t) return 'no composer';
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)});
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return new Promise((resolve) => setTimeout(() => { const b = document.querySelector('.main-chat-send-btn'); if (!b) { resolve('no send button'); return; } b.click(); resolve('sent'); }, 150));
})()`);
const attachPng = () => evaluate(`(async () => {
  const input = document.querySelector('.main-chat-attach-input');
  if (!input) return 'no input';
  const c = document.createElement('canvas'); c.width = 8; c.height = 8;
  const g = c.getContext('2d'); g.fillStyle = '#8b5cf6'; g.fillRect(0, 0, 8, 8);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const dt = new DataTransfer(); dt.items.add(new File([blob], '8b-test-closure.png', { type: 'image/png' }));
  input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  return 'attached';
})()`);
// The server's copies of a cue, by its exact text, in the newest 60 messages (ids and counts only).
const serverCopies = (text) => evaluate(`(async () => {
  const j = await (await fetch('${API}/rora/main/messages/threads/${THREAD}?limit=60', { credentials: 'include' })).json();
  const rows = (j.messages || []).filter((m) => (m.body || '').trim() === ${JSON.stringify(text)});
  return JSON.stringify({ count: rows.length, ids: rows.map((m) => m.id), attachments: rows.map((m) => (m.attachments || m.meta?.attachments || []).length) });
})()`);
const loadOlderState = () => evaluate(`JSON.stringify({ button: [...document.querySelectorAll('.main-messages-center button.main-inline-btn')].some((b) => /Load older/.test(b.textContent)), rows: ${ROWS}.length })`);
const rowIds = () => evaluate(`JSON.stringify(${ROWS}.map((r) => r.getAttribute('data-message-id') || r.id || '').filter(Boolean))`);

// Watches a cue until it settles as one sent copy (or the deadline), sampling every 50 ms.
async function watch(text, { deadlineMs = 40000, expect = 1 } = {}) {
  const timeline = []; let last = ''; let maxCopies = 0; let doubledMs = 0; let doubledSince = null;
  const t0 = Date.now();
  while (Date.now() - t0 < deadlineMs) {
    const s = await copies(text);
    const n = JSON.parse(s).length;
    maxCopies = Math.max(maxCopies, n);
    if (n > expect && doubledSince === null) doubledSince = Date.now();
    if (n <= expect && doubledSince !== null) { doubledMs += Date.now() - doubledSince; doubledSince = null; }
    if (s !== last) { timeline.push(`+${Date.now() - t0}ms ${s}`); last = s; }
    if (s === JSON.stringify(Array(expect).fill('sent')) && Date.now() - t0 > 1500) break;
    await sleep(50);
  }
  if (doubledSince !== null) doubledMs += Date.now() - doubledSince;
  return { timeline, final: last, maxCopies, moreThanExpectedMs: doubledMs };
}
const cueText = (tag) => `[8B test] closure ${tag} ${stamp.slice(9, 15)}`;
const interceptSend = async (handler) => { fetchHandler = handler; await send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/messages/send*', requestStage: 'Response' }] }); };
const stopIntercept = async () => { fetchHandler = null; await send('Fetch.disable'); };

async function main() {
  await attach();
  log(`attached to pid ${result.pid}; scenario ${SCENARIO}`);
  await openThread();
  result.before = JSON.parse(await loadOlderState());
  if (['rst', 'hang', 'late', 'attach', 'twins-rst'].includes(SCENARIO)) {
    const text = cueText(SCENARIO);
    let held = 0;
    await interceptSend((p, reply) => {
      if (p.request.method !== 'POST' || !p.responseStatusCode) { reply('Fetch.continueRequest', { requestId: p.requestId }); return; }
      held += 1;
      if (held > 1) { reply('Fetch.continueRequest', { requestId: p.requestId }); return; }
      log(`answer intercepted (status ${p.responseStatusCode})`);
      if (SCENARIO === 'hang') return; // never answered: the page lets it go, or the 30 s limit does
      if (SCENARIO === 'late') { setTimeout(() => { log('answer released (4 s late)'); reply('Fetch.continueRequest', { requestId: p.requestId }); }, 4000); return; }
      reply('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionReset' });
    });
    if (SCENARIO === 'attach') log(`attach: ${await attachPng()}`);
    log(`send: ${await typeAndSend(text)}`);
    if (SCENARIO === 'twins-rst') { await sleep(120); log(`send twin: ${await typeAndSend(text)}`); }
    result.watch = await watch(text, { expect: SCENARIO === 'twins-rst' ? 2 : 1 });
    await stopIntercept();
    await sleep(1500);
    result.after = JSON.parse(await copies(text));
    result.server = JSON.parse(await serverCopies(text));
    // The queue is free again: a follow-up goes through at once.
    if (SCENARIO === 'hang') {
      const follow = cueText('hang-next');
      const t0 = Date.now(); log(`follow-up send: ${await typeAndSend(follow)}`);
      result.followUp = { ...(await watch(follow, { deadlineMs: 15000 })), msToSent: Date.now() - t0 };
    }
  } else if (SCENARIO === 'twins') {
    const text = cueText('twins');
    log(`send: ${await typeAndSend(text)}`); await sleep(120); log(`send twin: ${await typeAndSend(text)}`);
    result.watch = await watch(text, { expect: 2 });
    await sleep(1500);
    result.after = JSON.parse(await copies(text));
    result.server = JSON.parse(await serverCopies(text));
  } else if (SCENARIO === 'away') {
    const text = cueText('away');
    await interceptSend((p, reply) => {
      if (p.request.method !== 'POST' || !p.responseStatusCode) { reply('Fetch.continueRequest', { requestId: p.requestId }); return; }
      log('answer held 6 s');
      setTimeout(() => { log('answer released'); reply('Fetch.continueRequest', { requestId: p.requestId }); }, 6000);
    });
    log(`send: ${await typeAndSend(text)}`);
    await sleep(400);
    log(`leave: ${await go('/main/feed')}`);
    await sleep(9000);
    await stopIntercept();
    log(`back: ${await go(`/main/messages?threadId=${THREAD}`)}`);
    result.watch = await watch(text, { deadlineMs: 12000 });
    await sleep(1500);
    result.after = JSON.parse(await copies(text));
    result.server = JSON.parse(await serverCopies(text));
  } else if (SCENARIO === 'older') {
    // 1. "Load older" after the opening load and the read echo's since load.
    await sleep(2500);
    result.afterSince = JSON.parse(await loadOlderState());
    // 2. Load older: more rows; then our own send rereads the conversation (doorbell): nothing older is lost.
    await evaluate(`(() => { const b = [...document.querySelectorAll('.main-messages-center button.main-inline-btn')].find((x) => /Load older/.test(x.textContent)); if (b) b.click(); return Boolean(b); })()`);
    await sleep(3000);
    result.afterOlder = JSON.parse(await loadOlderState());
    const text = cueText('older');
    log(`send: ${await typeAndSend(text)}`);
    await watch(text, { deadlineMs: 10000 });
    await sleep(4000);
    result.afterReread = JSON.parse(await loadOlderState());
  } else if (SCENARIO === 'older-ro') {
    // Reads only (no message sent): "Load older" after the opening load and the since load a conversation owes
    // when it joins an open stream; then Load older; then a stream drop and reconnect (offline 6 s, online),
    // whose resync rereads the open conversation in full: the older page must stay, and Load older must stay right.
    await sleep(3000);
    result.afterOpen = JSON.parse(await loadOlderState());
    result.idsAfterOpen = JSON.parse(await rowIds()).length;
    const clicked = await evaluate(`(() => { const b = [...document.querySelectorAll('.main-messages-center button.main-inline-btn')].find((x) => /Load older/.test(x.textContent)); if (b) b.click(); return Boolean(b); })()`);
    log(`load older clicked: ${clicked}`);
    await sleep(3500);
    result.afterOlder = JSON.parse(await loadOlderState());
    log('offline 6 s');
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await sleep(6000);
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    log('online');
    await sleep(12000);
    result.afterReconnect = JSON.parse(await loadOlderState());
    // The server's newest rows of the count on screen: what a covering reread shows.
    result.serverCheck = JSON.parse(await evaluate(`(async () => {
      const n = ${ROWS}.length;
      const j = await (await fetch('${API}/rora/main/messages/threads/${THREAD}?limit=' + Math.min(200, n), { credentials: 'include' })).json();
      return JSON.stringify({ shownRows: n, serverRowsForThatLimit: (j.messages || []).length, serverHasMore: j.pagination?.hasMore ?? null });
    })()`));
  } else if (SCENARIO === 'race') {
    // An older page held 3 s while our own send's doorbell rereads the conversation.
    fetchHandler = (p, reply) => {
      if (/[?&]before=/.test(p.request.url)) { log('older page held 3 s'); setTimeout(() => reply('Fetch.continueRequest', { requestId: p.requestId }), 3000); }
      else reply('Fetch.continueRequest', { requestId: p.requestId });
    };
    await send('Fetch.enable', { patterns: [{ urlPattern: `*/messages/threads/${THREAD}?*`, requestStage: 'Request' }] });
    await evaluate(`(() => { const b = [...document.querySelectorAll('.main-messages-center button.main-inline-btn')].find((x) => /Load older/.test(x.textContent)); if (b) b.click(); return Boolean(b); })()`);
    const text = cueText('race');
    await sleep(200);
    log(`send: ${await typeAndSend(text)}`);
    await sleep(8000);
    await stopIntercept();
    result.afterRace = JSON.parse(await loadOlderState());
    // Contiguity: the ids on screen against the server's newest rows of the same count.
    const shown = JSON.parse(await evaluate(`(async () => {
      const n = ${ROWS}.length;
      const j = await (await fetch('${API}/rora/main/messages/threads/${THREAD}?limit=' + Math.min(200, n), { credentials: 'include' })).json();
      return JSON.stringify({ shownRows: n, serverRows: (j.messages || []).length });
    })()`));
    result.contiguity = shown;
  } else {
    throw new Error(`unknown scenario ${SCENARIO}`);
  }
}

try { await main(); } catch (error) { result.error = String(error?.message || error); log(`ERROR ${result.error}`); }
finally {
  try { await send('Fetch.disable'); } catch { /* closed */ }
  try { await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); } catch { /* closed */ }
  result.ended = new Date().toISOString();
  save();
  try { ws?.close(); } catch { /* closed */ }
  console.log(`saved ${OUT}`);
  appendFileSync(`${OUT_DIR}/index.txt`, `${result.started} ${SCENARIO} ${result.error ? 'ERROR' : 'done'} ${OUT}\n`);
}
