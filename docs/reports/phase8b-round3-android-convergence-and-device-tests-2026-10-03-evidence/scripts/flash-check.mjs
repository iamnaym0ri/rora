// Round 3: does an opening conversation say "No messages yet." before its messages land? (A2's C2 cold tap showed it
// for 0.7 s.) Reproduced without the owner: Rora's process is killed (am kill; SIGKILL from the app's uid if needed),
// then the DM is opened cold by a Rora link (https://app.rorasocial.com/main/messages?threadId=2), DevTools attaches as
// soon as the WebView exists, and the chat body is sampled every 40 ms: loading / "No messages yet." / messages.
// The thread requests (full or since, start and end) and realtime events are recorded beside it.
// Usage: node flash-check.mjs <label> [runs]
// Records states, counts and times only: no message text, token or cookie.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const LABEL = process.argv[2] || 'run';
const RUNS = Number(process.argv[3] || 3);
const LINK = 'https://app.rorasocial.com/main/messages?threadId=2';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const q = (...args) => { try { return adb(...args); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pidOf = () => q('shell', 'pidof', PKG).trim().split(/\s+/)[0] || null;

async function oneRun(n) {
  const t0 = Date.now();
  const at = () => Date.now() - t0;
  const run = { n, states: [], requests: [], realtime: [] };
  q('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(600);
  q('shell', 'am', 'kill', PKG); await sleep(1200);
  if (pidOf()) { q('shell', 'run-as', PKG, 'kill', '-9', pidOf()); await sleep(800); }
  run.killed = !pidOf();
  const tStart = Date.now();
  q('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', LINK, '-p', PKG);
  run.linkAt = at();
  let ws = null, id = 0; const pending = new Map(); const reqs = new Map();
  for (let i = 0; i < 200 && !ws; i++) {
    try {
      const pid = pidOf();
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          const sock = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
          ws = sock;
        }
      }
    } catch { /* not yet */ }
    if (!ws) await sleep(100);
  }
  if (!ws) { run.error = 'DevTools never attached'; return run; }
  run.attachedAt = at();
  const send = (method, params = {}) => new Promise((r) => { const k = ++id; const t = setTimeout(() => { pending.delete(k); r({}); }, 4000); pending.set(k, (m) => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ id: k, method, params })); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    const p = m.params || {};
    if (m.method === 'Network.requestWillBeSent') {
      let u; try { u = new URL(p.request.url); } catch { return; }
      if (/\/rora\/main\/messages\/threads\/[^/]+$/.test(u.pathname) && p.request.method === 'GET') reqs.set(p.requestId, { start: at(), kind: u.search.includes('since') ? 'since' : 'full' });
    } else if (m.method === 'Network.loadingFinished' && reqs.has(p.requestId)) {
      const r = reqs.get(p.requestId); reqs.delete(p.requestId); run.requests.push({ ...r, end: at() });
    } else if (m.method === 'Network.loadingFailed' && reqs.has(p.requestId)) {
      const r = reqs.get(p.requestId); reqs.delete(p.requestId); run.requests.push({ ...r, end: at(), failed: true });
    } else if (m.method === 'Network.eventSourceMessageReceived') {
      run.realtime.push({ at: at(), event: p.eventName });
    }
  };
  await send('Network.enable');
  const probe = `(() => {
    const s = document.querySelector('.main-messages-section');
    if (!s) return 'no-section';
    const body = s.querySelector('.main-chat-body');
    const view = s.getAttribute('data-phone-view');
    if (!body) return 'view:' + view + ' no-body';
    if (body.querySelector('.main-chat-row')) return 'view:' + view + ' messages';
    if (body.querySelector('.main-chat-empty-center')) return 'view:' + view + ' EMPTY';
    if (body.querySelector('.main-empty-state.is-error, .main-empty-state .is-error')) return 'view:' + view + ' error';
    if (body.querySelector('.main-empty-state')) return 'view:' + view + ' loading';
    return 'view:' + view + ' other';
  })()`;
  let last = '';
  const until = Date.now() + 14000;
  while (Date.now() < until) {
    const v = (await send('Runtime.evaluate', { expression: probe, returnByValue: true })).result?.result?.value || 'eval-failed';
    if (v !== last) { run.states.push({ at: at(), state: v }); last = v; }
    await sleep(40);
  }
  run.sawEmpty = run.states.some((s) => s.state.endsWith('EMPTY'));
  const firstMessages = run.states.find((s) => s.state.endsWith('messages'));
  run.messagesAt = firstMessages ? firstMessages.at : null;
  run.linkToMessagesMs = firstMessages ? firstMessages.at - (tStart - t0) : null;
  try { ws.close(); } catch { /* gone */ }
  q('forward', '--remove', 'tcp:9222');
  return run;
}

const out = { label: LABEL, at: new Date().toISOString(), runs: [] };
for (let n = 1; n <= RUNS; n++) {
  const r = await oneRun(n);
  out.runs.push(r);
  console.log(JSON.stringify({ n, sawEmpty: r.sawEmpty, linkToMessagesMs: r.linkToMessagesMs, states: r.states.map((s) => `${s.at} ${s.state}`), requests: r.requests.map((x) => `${x.kind} ${x.start}-${x.end}${x.failed ? ' failed' : ''}`), realtime: r.realtime.slice(0, 6).map((e) => `${e.at} ${e.event}`) }));
  await sleep(1500);
}
// Leave the conversation (it is the website-to-mr.jj thread).
q('shell', 'input', 'keyevent', 'KEYCODE_BACK');
writeFileSync(`${SP}/private/flash-check-${LABEL}.json`, JSON.stringify(out, null, 1));
process.exit(0);
