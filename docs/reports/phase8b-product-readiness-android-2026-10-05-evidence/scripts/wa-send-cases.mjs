// W-A step 1 (coordinated Main physical acceptance): sends and history on the A16, C4, thread 2 (accounts 30 -> 28).
// Adapted from the Main-closure msgs-closure-check.mjs for C4: cue labels "[8B test] <run> 1<case>", older history
// loads by itself near the top (no "Load older" button since 21c6ba73), and every send's operation is resolved on the
// server (GET /rora/main/actions/main_message/<Idempotency-Key>) for cardinality: one operation, one message.
// One scenario per run:  node wa-send-cases.mjs <scenario> [--run=WA1] [--thread=2]
//   rst        the send's answer is cut after the server's 201 (ConnectionReset)          [harness-lost response]
//   hang       the send's answer never comes (held at the response stage), then a follow-up send
//   late       the send's answer is held 4 s, then released
//   twins      two identical messages sent back to back (both answers normal): two operations, two messages
//   twins-rst  two identical messages, the first answer cut
//   attach     a generated 8x8 PNG with its answer cut
//   away       answer held 6 s while the sender leaves Messages (Feed) and comes back
//   older-cap  the whole history loaded by scrolling, the reader parked in it, our own send rereads: every row kept;
//              the view then goes to the reader's own new message by design (useMessageScroll: lastMessageMine)
//   race       an older page held 3 s while our own send rereads the conversation
// Every sample counts the cue's copies on screen (pending / sent / failed) every 50 ms; the server's copies are
// counted from the thread API by the cue's exact text. Only the cue texts written here are read. Privacy: no
// other message text, names or ids leave the phone; the thread is the controlled DM of accounts 30 and 28.
// Tiers: the server answers and stores for real; a cut/held/late answer is a harness condition at the response stage.
import { appendFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const RUN = (process.argv.find((a) => a.startsWith('--run=')) || '--run=WA1').split('=')[1];
const OUT_DIR = `C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/runs/${RUN.toLowerCase()}`;
mkdirSync(OUT_DIR, { recursive: true });
const SCENARIO = process.argv[2];
const THREAD = Number((process.argv.find((a) => a.startsWith('--thread=')) || '--thread=2').split('=')[1]);
const API = 'https://api.rorasocial.com';
const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
const OUT = `${OUT_DIR}/1-${SCENARIO}-${stamp}.json`;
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
    if (method === 'POST' && path === '/rora/main/messages/send') {
      const headers = p.request.headers || {};
      const op = headers['Idempotency-Key'] || headers['idempotency-key'] || null;
      if (op) { result.operations = result.operations || []; if (!result.operations.includes(op)) result.operations.push(op); }
      result.network.push(`${utc()} send POST (operation ${op ? op.slice(0, 8) : 'none'})`);
    }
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
  // The row is found by its thread (React key = thread id): it is labelled with the person's display name, not the
  // username. A conversation selected behind the phone's list is in the DOM but not on screen, so "open" means the
  // conversation pane has a size.
  const ok = await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === '${THREAD}'; }); if (r) r.click(); return Boolean(r); })()`);
  await sleep(3000);
  const open = JSON.parse(await evaluate(`(() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return JSON.stringify({ rows: document.querySelectorAll('.main-messages-center .main-chat-row').length, onScreen: Boolean(b && b.width > 0 && b.height > 0) }); })()`));
  log(`thread row ${ok ? 'tapped' : 'NOT FOUND'}; ${open.rows} rows; conversation ${open.onScreen ? 'on screen' : 'NOT on screen'}`);
  if (!open.rows || !open.onScreen) throw new Error('the conversation is not open on screen');
};
const copies = (text) => evaluate(`JSON.stringify(${ROWS}.filter((r) => r.classList.contains('is-self') && (r.querySelector('.main-chat-text')?.textContent || '').trim() === ${JSON.stringify(text)}).map((r) => r.classList.contains('is-failed') ? 'failed' : r.classList.contains('is-pending') ? 'pending' : 'sent'))`);
const typeAndSend = (text) => evaluate(`(() => {
  const t = document.querySelector('.main-chat-compose textarea');
  if (!t) return 'no composer';
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)});
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return new Promise((resolve) => setTimeout(() => { const b = document.querySelector('.main-chat-send-btn'); if (!b) { resolve('no send button'); return; } b.click(); resolve('sent'); }, 150));
})()`);
// As a tap on the attach button does: NativeFileInput opens Rora's chooser and captures the session first; files
// delivered without that are ignored by design (account boundary), which would make this case send text only.
const attachPng = () => evaluate(`(async () => {
  const input = document.querySelector('.main-chat-attach-input');
  if (!input) return 'no input';
  input.click();
  await new Promise((r) => setTimeout(r, 400));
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
// Older history state since 21c6ba73: no button; a note above the list says "loading" or "failed" (data-older).
const loadOlderState = () => evaluate(`JSON.stringify({ older: document.querySelector('.main-messages-center .main-chat-older')?.getAttribute('data-older') || 'none', button: [...document.querySelectorAll('.main-messages-center button.main-inline-btn')].some((b) => /Load older/.test(b.textContent)), rows: ${ROWS}.length })`);
// Each send's operation as the server holds it: one operation must stand for exactly one message (ids only).
const resolveOperations = async () => {
  const ops = result.operations || [];
  if (!ops.length) return [];
  return JSON.parse(await evaluate(`(async () => {
    const out = [];
    for (const op of ${JSON.stringify(ops)}) {
      const r = await fetch('${API}/rora/main/actions/main_message/' + encodeURIComponent(op), { credentials: 'include' });
      let b = null; try { b = await r.json(); } catch {}
      const ids = [b?.result?.id, b?.result?.messageId, b?.messageId, b?.resourceId, b?.result?.message?.id].filter((x) => x != null);
      out.push({ operation: op.slice(0, 8), status: r.status, state: b?.state ?? b?.status ?? null, messageId: ids[0] ?? null });
    }
    return JSON.stringify(out);
  })()`));
};
// The reader's place: the first row whose top is inside the list's viewport, and where it sits (px from the top of
// the list). Compared before and after a reread: a jump is the same row moving, or the row disappearing.
const anchor = () => evaluate(`JSON.stringify((() => {
  const scroller = document.querySelector('.main-messages-center .main-chat-body');
  if (!scroller) return null;
  const top = scroller.getBoundingClientRect().top;
  const rows = ${ROWS};
  const index = rows.findIndex((r) => r.getBoundingClientRect().top >= top);
  if (index < 0) return null;
  return { index, key: rows[index].getAttribute('data-message-id') || rows[index].id || null, offset: Math.round(rows[index].getBoundingClientRect().top - top), scrollTop: Math.round(scroller.scrollTop) };
})())`);
// Older pages load by themselves within about a screen of the top (olderHistory.js), never in the 2 s settle window
// after opening: scroll to the top like a reader, page by page, until the list stops growing.
const loadAllOlder = async (maxPages = 8) => {
  await sleep(2200);
  let pages = 0;
  for (let i = 0; i < maxPages; i += 1) {
    const before = Number(await evaluate(`${ROWS}.length`));
    await evaluate(`(() => { const s = document.querySelector('.main-messages-center .main-chat-body'); s.scrollTop = 0; s.dispatchEvent(new Event('scroll')); return s.scrollTop; })()`);
    let grew = false;
    for (let w = 0; w < 30; w += 1) { await sleep(200); if (Number(await evaluate(`${ROWS}.length`)) > before) { grew = true; break; } }
    if (!grew) break;
    pages += 1;
    await sleep(2400); // the landed page's settle window (the view is held while it decodes)
  }
  return pages;
};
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
// "[8B test] <run> <step>" (runbook), plus the minute, so a rerun's text never matches an earlier copy.
// The run's own time to the second, so a rerun's cue never shares its text with an earlier run's message (the copy
// count and the server count are by exact text). Before 15:31Z on 6 Oct this read stamp.slice(9, 13), the "6T15"
// of the date and hour, so reruns within an hour shared their texts.
const cueStamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
const cueText = (tag) => `[8B test] ${RUN} 1-${tag} ${cueStamp}`;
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
  } else if (SCENARIO === 'older-cap') {
    // The whole history loaded (the controlled DM had 131 messages, under the server's 200), the reader parked in the
    // older pages, then our own send's doorbell rereads the conversation: every row stays, and older loading stops
    // only because nothing older exists. The view goes to the reader's own new message (by design).
    result.pagesLoaded = await loadAllOlder();
    await sleep(1500);
    result.afterAllOlder = JSON.parse(await loadOlderState());
    await evaluate(`(() => { const s = document.querySelector('.main-messages-center .main-chat-body'); s.scrollTop = Math.round(s.scrollHeight * 0.3); return s.scrollTop; })()`);
    await sleep(800);
    result.anchorBefore = JSON.parse(await anchor() || 'null');
    const text = cueText('older-cap');
    log(`send: ${await typeAndSend(text)}`);
    await watch(text, { deadlineMs: 12000 });
    await sleep(4000);
    result.afterReread = JSON.parse(await loadOlderState());
    result.anchorAfter = JSON.parse(await anchor() || 'null');
    result.server = JSON.parse(await serverCopies(text));
  } else if (SCENARIO === 'peer') {
    // Peer edit / delete / new message with the conversation open (the owner acts on the iPhone when asked): every
    // change shows without reopening, the older pages and the reader's place stay. Prompts go to the console.
    await loadAllOlder(1);
    result.anchorStart = JSON.parse(await anchor() || 'null');
    const snapshot = () => evaluate(`JSON.stringify(${ROWS}.slice(-8).map((r) => ({ self: r.classList.contains('is-self'), edited: Boolean(r.querySelector('.main-chat-row-edited')), text: (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith('[8B test]') ? (r.querySelector('.main-chat-text')?.textContent || '').trim() : '<other>' })))`);
    for (const ask of ['send "[8B test] P1"', 'edit P1 to "[8B test] P1 edited"', 'delete P1', 'send "[8B test] P2"']) {
      log(`OWNER: ${ask}, then wait`);
      const t0 = Date.now(); let last = await snapshot(); let changedAfterMs = null;
      while (Date.now() - t0 < 120000) { await sleep(500); const now = await snapshot(); if (now !== last) { changedAfterMs = Date.now() - t0; last = now; break; } }
      result[`peer:${ask}`] = { changedAfterMs, tail: JSON.parse(last), state: JSON.parse(await loadOlderState()), anchor: JSON.parse(await anchor() || 'null') };
      await sleep(3000);
    }
  } else if (SCENARIO === 'race') {
    // An older page held 5 s while our own send's doorbell rereads the conversation. Since older pages load by
    // themselves (no button), the send waits until the older page is actually asked for and held; a run where it
    // never is says so instead of passing as a race.
    let olderHeld = false;
    fetchHandler = (p, reply) => {
      if (/[?&]before=/.test(p.request.url)) { olderHeld = true; log('older page held 5 s'); setTimeout(() => reply('Fetch.continueRequest', { requestId: p.requestId }), 5000); }
      else reply('Fetch.continueRequest', { requestId: p.requestId });
    };
    await send('Fetch.enable', { patterns: [{ urlPattern: `*/messages/threads/${THREAD}?*`, requestStage: 'Request' }] });
    // The older page is asked for by scrolling near the top (no button), past the opening settle window.
    await sleep(2200);
    await evaluate(`(() => { const s = document.querySelector('.main-messages-center .main-chat-body'); s.scrollTop = 0; s.dispatchEvent(new Event('scroll')); return true; })()`);
    for (let w = 0; w < 40 && !olderHeld; w += 1) await sleep(150);
    result.olderRequestHeld = olderHeld;
    if (!olderHeld) log('older page was not asked for: no race');
    const text = cueText('race');
    log(`send: ${await typeAndSend(text)}`);
    await sleep(9000);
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
  // Server cardinality: every operation this run sent, as the server resolved it.
  await sleep(1500);
  result.operationsResolved = await resolveOperations();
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
