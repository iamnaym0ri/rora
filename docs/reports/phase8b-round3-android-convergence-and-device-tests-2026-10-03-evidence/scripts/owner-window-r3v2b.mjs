// Round 3 owner window, PROTOCOL 2 (notifications v2 active for accounts 28 and 30 since 19:11:45Z): adapted from the
// protocol-1 owner-window-r3.mjs, which stays as historical evidence. Paced by the A16 (mr.jj) in the DM with the owner's
// iPhone account. Before each step the A16 sends a short "[8B test] ok N" cue; the owner replies E1..E8 as it asks.
// Only real deliveries are counted: no fixture credential, fixture server or debug delivery is used, and nothing
// here clears the phone's real notification binding. Expected v2 outcomes are recorded beside each actual one.
//   1  chat open: E1 and E2 back to back around the A16's own read credit (the echo fold must not swallow E2)
//   2  own send with its response lost (durable sending: one message, found by the check), the iPhone reading it,
//      then E3 right after (a recipient read must not swallow a new message)
//   3  behind the list: E4 arrives with the list on screen, then the conversation is opened (read credit)
//   4  background, process alive: E5's conversation notification (v2: posted at once, then named), tapped (warm tap)
//   5  process killed (am kill; if that leaves it alive, SIGKILL from the app's own uid, as the low-memory killer
//      does; never force-stop): E6's notification, tapped (cold tap)
//   6  background, then resumed from the launcher without a tap: E7 shown, credited, notification state recorded
//   7  lock screen and Doze: the phone locks, deep idle is forced, and the owner's E8 must arrive as a real
//      conversation notification; Doze is released; the keyguard is read with "show content" on (the original),
//      off and on again (v2: VISIBILITY_PRIVATE, so "off" shows the public version "Rora / You have N new
//      messages"); the original is restored in all cases; then the owner unlocks.
//      No lock-screen screenshots are kept (text from the keyguard dump only, deleted at once).
// Privacy: only the owner's E-words and Rora's notification wording are read; names are redacted.
// Usage: node owner-window-r3v2.mjs [--dry]   (--dry: open the DM and check the controls, send nothing)
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const RUN = `r3-owner-window-v2b${process.argv.includes('--dry') ? '-dry' : ''}-from${Number((process.argv.find((a) => a.startsWith('--from=')) || '--from=1').split('=')[1]) || 1}`;
const OUT = `${SP}/private/${RUN}.json`;
const LOG = `${SP}/private/${RUN}.log`;
const DRY = process.argv.includes('--dry');
const FROM = Number((process.argv.find((a) => a.startsWith('--from=')) || '--from=1').split('=')[1]) || 1;
const PREFIX = ((process.argv.find((a) => a.startsWith('--prefix=')) || '--prefix=E').split('=')[1] || 'E').toUpperCase();
const W = (k) => k <= 3 ? `E${k}` : `${PREFIX}${k}`;
const REPLY_WAIT_MS = 8 * 60 * 1000;
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const adbQuiet = (...args) => { try { return adb(...args); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString().slice(11, 23) + 'Z';
writeFileSync(LOG, '');
const log = (line) => appendFileSync(LOG, `${utc()} ${line}\n`);
const result = { started: new Date().toISOString(), dry: DRY, steps: {}, network: [] };
const save = () => writeFileSync(OUT, JSON.stringify(result, null, 1));

// ── DevTools: one session at a time; re-attached after a cold start (new process, new socket name) ──────────────
let ws = null, id = 0, fetchHandler = null;
const pending = new Map();
function send(method, params = {}, timeoutMs = 8000) {
  return new Promise((resolve) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) { resolve({ error: { message: 'no session' } }); return; }
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); resolve({ error: { message: 'timeout' } }); }, timeoutMs);
    pending.set(n, (m) => { clearTimeout(timer); resolve(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
}
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
function onMessage(sock, ev) {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    const path = u.pathname, method = p.request.method;
    if (method === 'POST' && /\/messages\/threads\/[^/]+\/read$/.test(path)) result.network.push(`${utc()} read credit POST`);
    else if (method === 'GET' && /\/messages\/threads\/[^/]+$/.test(path)) result.network.push(`${utc()} thread fetch (${u.search.includes('since') ? 'since' : 'full'})`);
    else if (method === 'POST' && path === '/rora/main/messages/send') {
      const key = Object.entries(p.request.headers || {}).find(([k]) => k.toLowerCase() === 'idempotency-key')?.[1] || 'none';
      result.network.push(`${utc()} send POST key=${String(key).slice(0, 8)}`);
    } else if (method === 'GET' && path.startsWith('/rora/main/actions/main_message/')) result.network.push(`${utc()} send check`);
    else if (method === 'POST' && path === '/rora/main/push/resolve') result.network.push(`${utc()} push resolve`);
    else if (method === 'GET' && /\/rora\/main\/me$/.test(path)) result.network.push(`${utc()} session check /me`);
  } else if (m.method === 'Network.eventSourceMessageReceived') {
    result.network.push(`${utc()} realtime "${p.eventName}"`);
  } else if (m.method === 'Fetch.requestPaused') {
    const reply = (method, params) => sock.send(JSON.stringify({ id: ++id, method, params }));
    if (fetchHandler) fetchHandler(p, reply); else reply('Fetch.continueRequest', { requestId: p.requestId });
  }
}
const pidOf = () => adbQuiet('shell', 'pidof', PKG).trim().split(/\s+/)[0] || null;
async function attach(timeoutMs = 30000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const pid = pidOf();
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const list = await (await fetch('http://127.0.0.1:9222/json')).json();
        const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          if (ws) { try { ws.close(); } catch { /* gone */ } }
          const sock = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
          ws = sock;
          sock.onmessage = (ev) => onMessage(sock, ev);
          sock.onclose = () => { if (ws === sock) ws = null; };
          await send('Network.enable');
          return pid;
        }
      }
    } catch { /* not ready yet */ }
    await sleep(600);
  }
  return null;
}

// ── The conversation ──────────────────────────────────────────────────────────────────────────────────────────────
const NORM = `(s) => String(s || '').replace(/[^a-z0-9]/gi, '').toUpperCase()`;
const ROWS = `[...document.querySelectorAll('.main-messages-center .main-chat-row')]`;
const countIncoming = (word) => evaluate(`(() => { const norm = ${NORM}; return ${ROWS}.filter((r) => !r.classList.contains('is-self') && norm(r.querySelector('.main-chat-text')?.textContent) === ${JSON.stringify(word)}).length; })()`);
const selfRows = (text) => evaluate(`JSON.stringify(${ROWS}.filter((r) => r.classList.contains('is-self') && (r.querySelector('.main-chat-text')?.textContent || '').trim() === ${JSON.stringify(text)}).map((r) => r.classList.contains('is-failed') ? 'failed' : r.classList.contains('is-pending') ? 'pending' : 'sent'))`);
const view = () => evaluate(`JSON.stringify({ route: location.pathname, view: document.querySelector('.main-messages-section')?.getAttribute('data-phone-view') || null, composer: Boolean(document.querySelector('.main-chat-compose textarea')) })`);
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return location.pathname; })()`);
const THREAD_ROW = `[...document.querySelectorAll('.main-thread-row')].find((x) => /missMakim4|iamnaym0ri/i.test(x.innerText))`;
const openDm = async () => { await go('/main/messages'); await sleep(2500); const ok = await evaluate(`(() => { const r = ${THREAD_ROW}; if (r) r.click(); return Boolean(r); })()`); await sleep(2500); return ok; };
const listRowUnread = () => evaluate(`(() => {
  const r = ${THREAD_ROW};
  if (!r) return JSON.stringify({ row: false });
  const preview = (r.querySelector('.main-thread-row-copy p')?.textContent || '').trim();
  const badge = (r.querySelector('.main-thread-row-top small')?.textContent || '').trim();
  return JSON.stringify({ row: true, preview: /new messages?$/.test(preview) ? preview : '<text>', badge: /^\\d+$/.test(badge) ? badge : null, unread: /new messages?$/.test(preview) || /^\\d+$/.test(badge) });
})()`);
const listRowHas = (word) => evaluate(`(() => { const norm = ${NORM}; const r = ${THREAD_ROW}; if (!r) return JSON.stringify({ row: false }); return JSON.stringify({ row: true, shows: [...r.querySelectorAll('*')].some((e) => e.childElementCount === 0 && norm(e.textContent) === ${JSON.stringify(word)}) || new RegExp('(^|[^A-Za-z0-9])' + ${JSON.stringify(word)} + '([^A-Za-z0-9]|$)', 'i').test(r.innerText), unreadMark: Boolean(r.querySelector('[class*=unread], [class*=badge], [class*=dot]')) || /unread/.test(r.className) }); })()`);
const typeAndSend = (text) => evaluate(`(() => {
  const t = document.querySelector('.main-chat-compose textarea');
  if (!t) return 'no composer';
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)});
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return new Promise((resolve) => setTimeout(() => { const b = document.querySelector('.main-chat-send-btn'); if (!b) { resolve('no send button'); return; } b.click(); resolve('sent'); }, 150));
})()`);
async function cue(n, text, { lose = false } = {}) {
  const body = `[8B test] ok ${n} · ${text}`;
  if (lose) {
    let lost = false;
    fetchHandler = (p, reply) => {
      if (!lost && p.request.method === 'POST' && p.responseStatusCode) { lost = true; log(`cue ${n}: response lost on purpose (status ${p.responseStatusCode})`); reply('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionReset' }); }
      else reply('Fetch.continueRequest', { requestId: p.requestId });
    };
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/messages/send*', requestStage: 'Response' }] });
  }
  const sent = await typeAndSend(body);
  const timeline = [];
  let last = '';
  const until = Date.now() + (lose ? 30000 : 15000);
  while (Date.now() < until) {
    const s = await selfRows(body);
    if (s !== last) { timeline.push(`${utc()} ${s}`); last = s; }
    if (s === '["sent"]' && (!lose || timeline.length > 1)) break;
    await sleep(250);
  }
  if (lose) { await send('Fetch.disable'); fetchHandler = null; }
  log(`cue ${n} ${sent}: ${timeline.join(' | ')}`);
  return { body, timeline, final: last };
}
async function messageIds(words) {
  return evaluate(`(async () => {
    try {
      const threads = (await (await fetch('https://api.rorasocial.com/rora/main/messages/threads', { credentials: 'include' })).json()).threads || [];
      const t = threads.find((x) => /missMakim4|iamnaym0ri/i.test(JSON.stringify(x)));
      if (!t) return JSON.stringify({ thread: null });
      const json = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/' + t.id + '?limit=40', { credentials: 'include' })).json();
      const norm = (v) => String(v || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
      const out = { thread: t.id };
      for (const w of ${JSON.stringify(words)}) out[w] = (json.messages || []).filter((m) => norm(m.body || m.text) === w).map((m) => m.id);
      return JSON.stringify(out);
    } catch (e) { return JSON.stringify({ error: e.message }); }
  })()`);
}
async function waitIncoming(word, baseline, ms = REPLY_WAIT_MS) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const c = await countIncoming(word);
    if (Number(c) > baseline) return { shownAt: utc(), waitedMs: Date.now() - t };
    await sleep(250);
  }
  return null;
}

// ── Notifications (parser from notif-watch.mjs; names redacted) ───────────────────────────────────────────────────
const FIXED = new Set(['Rora', 'New message', 'You have a new message.']);
const safe = (s) => (s == null ? null : FIXED.has(s) || /^You have (1|[2-9]|9\+) new messages?$/.test(s) ? s : /sent you/.test(s) ? '<name> ' + s.slice(s.indexOf('sent you')) : '<named>');
function records() {
  const text = adb('shell', 'dumpsys', 'notification', '--noredact');
  const head = 'NotificationRecord(';
  const found = new Map();
  const active = text.indexOf('mArchive');
  const scope = active > 0 ? text.slice(0, active) : text;
  for (let i = scope.indexOf(head); i >= 0; i = scope.indexOf(head, i + 1)) {
    const line = scope.slice(i, scope.indexOf('\n', i));
    if (!line.includes(`pkg=${PKG}`)) continue;
    const rest = scope.slice(i + head.length);
    const next = rest.indexOf(head);
    const block = next < 0 ? rest.slice(0, 12000) : rest.slice(0, next);
    const key = (line.match(/key=([^:\s]+)/) || [])[1] || line;
    found.set(key, {
      when: (block.match(/\bwhen=(\d+)/) || [])[1],
      channel: (block.match(/channel=([A-Za-z0-9_.-]+)/) || [])[1],
      title: safe(([...block.matchAll(/android\.title=String \(([^)]*)\)/g)][0] || [])[1] ?? null),
      text: safe(([...block.matchAll(/android\.text=String \(([^)]*)\)/g)][0] || [])[1] ?? null),
      vis: (block.match(/vis=([A-Z]+)/) || [])[1] || null,
      tag: ((line.match(/tag=([0-9a-f]{32})/) || [])[1] || '').slice(0, 8) || null,
      event: (block.match(/rora\.e=String \((\d+)\)/) || [])[1] || null,
      count: (block.match(/rora\.n=String \((\d+)\)/) || [])[1] || null,
      quiet: /rora\.quiet=Boolean \(true\)/.test(block),
      onlyAlertOnce: /ONLY_ALERT_ONCE/.test(block.slice(0, 1500)),
    });
  }
  return found;
}
const snapshot = () => new Map([...records()].map(([k, r]) => [k, JSON.stringify(r)]));
async function waitNewNotification(before, ms = REPLY_WAIT_MS) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const now = records();
    for (const [k, r] of now) if (before.get(k) !== JSON.stringify(r)) return { at: utc(), waitedMs: Date.now() - t, record: r };
    await sleep(400);
  }
  return null;
}
function uiDump(name) {
  adbQuiet('shell', 'uiautomator', 'dump', '/sdcard/rora-ui.xml');
  adbQuiet('pull', '/sdcard/rora-ui.xml', `${SP}/private/${name}.xml`);
  adbQuiet('shell', 'rm', '-f', '/sdcard/rora-ui.xml');
  // Read, then deleted at once: a shade or keyguard dump can hold the owner's other notifications.
  const file = `${SP}/private/${name}.xml`;
  let xml = '';
  try { xml = readFileSync(file, 'utf8'); } catch { /* no dump */ }
  try { unlinkSync(file); } catch { /* none */ }
  return xml;
}
async function tapNotification() {
  adbQuiet('shell', 'cmd', 'statusbar', 'expand-notifications');
  await sleep(1800);
  const xml = uiDump('owner-window-shade');
  const at = (re) => { const m = xml.match(re); return m ? { x: Math.round((+m[1] + +m[3]) / 2), y: Math.round((+m[2] + +m[4]) / 2) } : null; };
  const spot = at(/text="sent you (?:\d+|9\+) new messages?"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    || at(/text="You have (?:\d+|9\+) new messages?"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    || at(/text="You have a new message\.?"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    || at(/text="New message"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    || at(/text="You have \d+ new messages?"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (!spot) { adbQuiet('shell', 'cmd', 'statusbar', 'collapse'); return { tapped: false }; }
  adb('shell', 'input', 'tap', String(spot.x), String(spot.y));
  return { tapped: true, at: utc(), spot };
}
const home = () => adbQuiet('shell', 'input', 'keyevent', 'KEYCODE_HOME');

// ── The window ────────────────────────────────────────────────────────────────────────────────────────────────────
const LOCK_KEY = 'lock_screen_allow_private_notifications';
const originalPreview = adbQuiet('shell', 'settings', 'get', 'secure', LOCK_KEY).trim();
result.originalPreviewSetting = originalPreview;
let dozeForced = false;
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  result.source = { pid: pidOf() };
  result.protocolAtStart = { bindingStatus: await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => r.status).catch((e) => 'error ' + e.message)`), at: utc() };
  result.steps.open = { opened: await openDm(), view: JSON.parse(await view() || '{}') };
  const base = {};
  for (const w of ['E1', 'E2', 'E3', W(4), W(5), W(6), W(7), W(8)]) base[w] = Number(await countIncoming(w)) || 0;
  result.run = { from: FROM, prefix: PREFIX };
  result.baseline = base;
  log(`open ${JSON.stringify(result.steps.open)} baseline ${JSON.stringify(base)}`);
  if (DRY) { result.dry = { sendButton: await evaluate(`Boolean(document.querySelector('.main-chat-send-btn'))`), notifications: records().size }; throw new Error('dry run: nothing sent'); }

  let before = snapshot();
  if (FROM <= 1) {
  // 1. Chat open: E1 and E2 back to back.
  const s1 = { cue: await cue(1, 'please reply E1 and E2, back to back') };
  s1.E1 = await waitIncoming('E1', base.E1);
  s1.E2 = s1.E1 && await waitIncoming('E2', base.E2, 60000);
  await sleep(3000);
  s1.notificationsWhileOpen = [...records()].filter(([k, r]) => before.get(k) !== JSON.stringify(r)).map(([, r]) => r);
  s1.expected = 'v2: no notification while the conversation is on screen (open-thread suppression); E1 and E2 both shown and credited';
  result.steps.s1 = s1; save(); log(`s1 ${JSON.stringify(s1)}`);
  if (!s1.E1 || !s1.E2) throw new Error('E1/E2 not received');
  }

  if (FROM <= 2) {
  // 2. Own send with the response lost, then E3.
  const s2 = { cue: await cue(2, 'now reply E3', { lose: true }) };
  s2.copiesOnScreen = JSON.parse(await selfRows(s2.cue.body) || '[]').length;
  s2.E3 = await waitIncoming('E3', base.E3);
  s2.copiesOnServer = await evaluate(`(async () => {
    const id = new URLSearchParams(location.search).get('threadId') || (await (await fetch('https://api.rorasocial.com/rora/main/messages/threads', { credentials: 'include' })).json()).threads?.find((t) => /missMakim4|iamnaym0ri/i.test(JSON.stringify(t)))?.id;
    if (!id) return 'thread id unknown';
    const json = await (await fetch('https://api.rorasocial.com/rora/main/messages/threads/' + id + '?limit=40', { credentials: 'include' })).json();
    return (json.messages || []).filter((m) => String(m.body || m.text || '').trim() === ${JSON.stringify(s2.cue.body)}).length;
  })()`);
  s2.expected = 'one copy of the cue on the server and on screen (the retry reuses its key); E3 shown';
  result.steps.s2 = s2; save(); log(`s2 ${JSON.stringify(s2)}`);
  if (!s2.E3) throw new Error('E3 not received');
  }

  // 3. Behind the list: E4 with the list on screen, then open the conversation.
  const s3 = { cue: await cue(3, `in about 10 s, reply ${W(4)}`) };
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(1500);
  s3.viewAfterBack = JSON.parse(await view() || '{}');
  const before3 = snapshot();
  const t3 = Date.now();
  while (Date.now() - t3 < REPLY_WAIT_MS) { const r = JSON.parse(await listRowUnread() || '{}'); if (r.unread) { s3.listShowedUnread = { at: utc(), preview: r.preview, badge: r.badge }; break; } await sleep(300); }
  s3.newestIncomingIs = JSON.parse(await messageIds([W(4)]) || '{}');
  const readsBefore = result.network.filter((l) => l.includes('read credit')).length;
  await evaluate(`(() => { const r = ${THREAD_ROW}; if (r) r.click(); return Boolean(r); })()`);
  await sleep(3500);
  s3.notificationBehindList = [...records()].filter(([k, r]) => before3.get(k) !== JSON.stringify(r)).map(([, r]) => r);
  s3.afterOpen = { view: JSON.parse(await view() || '{}'), shown: Number(await countIncoming(W(4))) > base[W(4)], readCredits: result.network.filter((l) => l.includes('read credit')).length - readsBefore };
  await sleep(1500);
  s3.notificationsAfterOpen = [...records().values()];
  s3.expected = 'v2: the list shows E4; a conversation notification is posted (the conversation is not on screen); opening it credits the read and removes that notification';
  result.steps.s3 = s3; save(); log(`s3 ${JSON.stringify(s3)}`);
  if (!s3.listShowedUnread) throw new Error(`${W(4)} not seen on the list`);

  // 4. Background, process alive: E5's notification, tapped (warm).
  const s4 = { cue: await cue(4, `in about 10 s, reply ${W(5)}`) };
  await go('/profile/mr.jj'); await sleep(800);
  before = snapshot(); home(); await sleep(1200);
  s4.processAlive = Boolean(pidOf());
  s4.notification = await waitNewNotification(before);
  if (!s4.notification) throw new Error('no notification for E5');
  await sleep(1500);
  s4.tap = await tapNotification();
  const t4 = Date.now(); await sleep(1200); await attach();
  s4.reply = await waitIncoming(W(5), base[W(5)], 20000);
  s4.landed = { afterTapMs: Date.now() - t4, ...JSON.parse(await view() || '{}') };
  s4.samePid = pidOf() === result.source.pid;
  await sleep(1500);
  s4.notificationAfter = [...records().values()];
  s4.expected = 'v2: a conversation notification within seconds (generic at once, then named); the tap lands in the DM with E5; the notification goes once read';
  result.steps.s4 = s4; save(); log(`s4 ${JSON.stringify(s4)}`);

  // 5. Process killed (am kill, not force-stop): E6's notification, tapped (cold).
  if (!s4.reply) await openDm();
  const s5 = { cue: await cue(5, `in about 15 s, reply ${W(6)}`) };
  before = snapshot(); home(); await sleep(1000);
  for (let i = 0; i < 4 && pidOf(); i += 1) { adbQuiet('shell', 'am', 'kill', PKG); await sleep(700); }
  s5.killedBy = pidOf() ? 'sigkill' : 'am kill';
  if (pidOf()) { adbQuiet('shell', 'run-as', PKG, 'kill', '-9', pidOf()); await sleep(800); }
  s5.processAfterKill = pidOf() ? 'alive' : 'gone';
  if (ws) { try { ws.close(); } catch { /* gone */ } ws = null; }
  s5.notification = await waitNewNotification(before);
  s5.processStartedByPush = Boolean(pidOf());
  if (!s5.notification) throw new Error('no notification for E6');
  await sleep(1500);
  s5.tap = await tapNotification();
  const t5 = Date.now(); await sleep(1500); s5.attachedPid = await attach(30000);
  s5.reply = await waitIncoming(W(6), base[W(6)], 25000);
  s5.landed = { afterTapMs: Date.now() - t5, ...JSON.parse(await view() || '{}') };
  await sleep(1500);
  s5.notificationAfter = [...records().values()];
  result.source.coldPid = pidOf();
  s5.expected = 'v2: the high-priority data message starts the killed process; the notification is posted (generic at once, then named); the tap cold-starts straight into the DM with E6';
  result.steps.s5 = s5; save(); log(`s5 ${JSON.stringify(s5)}`);

  // 6. Background, then resumed from the launcher (no tap).
  if (!s5.reply) await openDm();
  const s6 = { cue: await cue(6, `in about 10 s, reply ${W(7)}`) };
  before = snapshot(); home(); await sleep(1000);
  s6.notification = await waitNewNotification(before);
  await sleep(2000);
  const reads6 = result.network.filter((l) => l.includes('read credit')).length;
  adbQuiet('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  const t6 = Date.now(); await sleep(1000); await attach();
  s6.reply = await waitIncoming(W(7), base[W(7)], 20000);
  s6.resumed = { afterLaunchMs: Date.now() - t6, ...JSON.parse(await view() || '{}') };
  await sleep(3000);
  s6.readCredits = result.network.filter((l) => l.includes('read credit')).length - reads6;
  s6.notificationAfter = [...records().values()];
  s6.expected = 'v2: a notification for E7 while in the background; resuming from the launcher shows the DM, credits E7 and removes the notification';
  s6.ids = JSON.parse(await messageIds(['E1', 'E2', 'E3', 'E4', 'E5', W(4), W(5), W(6), W(7)]) || '{}');
  result.steps.s6 = s6; save(); log(`s6 ${JSON.stringify(s6)}`);

  // 7. Lock screen and Doze with the owner's real E8 (protocol 2), then both preview settings, original restored.
  const s7 = { cue: await cue(7, `the A16 now locks for a lock-screen check. Please reply ${W(8)} in about 90 s. The A16 then turns its screen on and off by itself for about half a minute; unlock it after that`) };
  const keyguardText = (name) => {
    const xml = uiDump(name);
    const texts = [...xml.matchAll(/text="([^"]*)"/g)].map((m) => m[1]);
    return {
      privateBody: texts.filter((t) => /^sent you (?:\d+|9\+) new messages?$/.test(t)),
      publicVersion: texts.filter((t) => /^You have (?:\d+|9\+) new messages?$/.test(t) || t === 'Rora'),
      hiddenNote: texts.filter((t) => /content(s)? hidden|hidden content|sensitive/i.test(t)),
      keyguard: /isKeyguardShowing=true/.test(adbQuiet('shell', 'dumpsys', 'window')),
    };
  };
  // Past the 5 s "lock after" delay, so the keyguard is really up whatever the side-button setting is.
  const relock = async () => { adbQuiet('shell', 'input', 'keyevent', 'KEYCODE_SLEEP'); await sleep(6500); adbQuiet('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); await sleep(3000); };
  const beforeE8 = snapshot();
  home(); await sleep(800);
  adbQuiet('shell', 'input', 'keyevent', 'KEYCODE_SLEEP'); await sleep(6500);
  dozeForced = true;
  s7.doze = { forced: adbQuiet('shell', 'dumpsys', 'deviceidle', 'force-idle').trim().slice(0, 80), stateAfterForce: adbQuiet('shell', 'dumpsys', 'deviceidle', 'get', 'deep').trim(), keyguard: /isKeyguardShowing=true/.test(adbQuiet('shell', 'dumpsys', 'window')), at: utc() };
  s7.doze.E8 = await waitNewNotification(beforeE8, 5 * 60 * 1000);
  s7.doze.stateAtArrival = adbQuiet('shell', 'dumpsys', 'deviceidle', 'get', 'deep').trim();
  await sleep(4000); // enrichment, if any, lands while still idle
  s7.doze.recordAfterEnrichment = [...records().values()];
  adbQuiet('shell', 'dumpsys', 'deviceidle', 'unforce'); dozeForced = false;
  s7.doze.stateAfterRelease = adbQuiet('shell', 'dumpsys', 'deviceidle', 'get', 'deep').trim();
  log(`s7 doze ${JSON.stringify(s7.doze)}`);
  adbQuiet('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); await sleep(3000);
  s7.previewOn = keyguardText('keyguard-preview-on');
  adb('shell', 'settings', 'put', 'secure', LOCK_KEY, '0');
  await relock();
  s7.previewOff = keyguardText('keyguard-preview-off');
  adb('shell', 'settings', 'put', 'secure', LOCK_KEY, originalPreview || '1');
  await relock();
  s7.previewRestored = keyguardText('keyguard-preview-restored');
  s7.settingNow = adbQuiet('shell', 'settings', 'get', 'secure', LOCK_KEY).trim();
  s7.expected = 'v2: E8 arrives during forced deep idle (first of a run: high priority); keyguard with content on shows the named version, with content off only "Rora / You have N new messages"';
  log(`s7 captured ${JSON.stringify(s7)}`);
  // The owner unlocks.
  const t7 = Date.now();
  while (Date.now() - t7 < 10 * 60 * 1000 && /isKeyguardShowing=true/.test(adbQuiet('shell', 'dumpsys', 'window'))) await sleep(1000);
  s7.unlocked = !/isKeyguardShowing=true/.test(adbQuiet('shell', 'dumpsys', 'window'));
  await sleep(1500); await attach();
  s7.ids = JSON.parse(await messageIds([W(8)]) || '{}');
  result.protocolAtEnd = { bindingStatus: await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => r.status).catch((e) => 'error ' + e.message)`), at: utc() };
  result.steps.s7 = s7; save(); log(`s7 ${JSON.stringify(s7)}`);
} catch (e) {
  result.stopped = String(e.message).slice(0, 200);
  log(`stopped: ${result.stopped}`);
} finally {
  // Always: the original preview setting back, Doze released, no paused requests.
  if (originalPreview && adbQuiet('shell', 'settings', 'get', 'secure', LOCK_KEY).trim() !== originalPreview) adbQuiet('shell', 'settings', 'put', 'secure', LOCK_KEY, originalPreview);
  result.previewSettingAtEnd = adbQuiet('shell', 'settings', 'get', 'secure', LOCK_KEY).trim();
  if (dozeForced) adbQuiet('shell', 'dumpsys', 'deviceidle', 'unforce');
  result.dozeAtEnd = adbQuiet('shell', 'dumpsys', 'deviceidle', 'get', 'deep').trim();
  await send('Fetch.disable').catch(() => {});
  result.finished = new Date().toISOString();
  save();
  if (ws) { try { ws.close(); } catch { /* gone */ } }
  console.log(JSON.stringify({ stopped: result.stopped ?? null, steps: Object.keys(result.steps), out: OUT }));
  process.exit(0);
}
