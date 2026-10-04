// Round 3 window B: D3, the same account (mr.jj, 30) signed in on both phones; signing out on the A16 must detach only
// the A16 (server plan: docs/reports/phase8b-round3-server-device-support-2026-10-03-evidence/d3-same-account-window.md).
// The A16 drives; the iPhone (switched to mr.jj by the owner beforehand) and the server only observe; the website
// (iamnaym0ri, 28) sends D3-a and D3-b. Phases, each with UTC:
//   pre       the A16 is signed in as 30; binding status; native state
//   register  a real foreground (Home, then the launcher) so the A16 registers; its answer (protocol, prefixes); Home
//   D3-a      a Rora notification is expected on the A16 (background)
//   logout    Settings, the header's "Log out" (the real control); requests and statuses; the login screen; native
//             state after (Rora notifications shown, display credential stored, notification owner marker, binding)
//   D3-b      Home; no Rora notification may appear on the A16; watched until private/d3-stop exists (at most 10 min)
//   restore   sign-in as mr.jj on the login screen (the round 2 helper's way: the password the owner gave in round 2 is
//             read from that session's transcript inside this process only, put into the field through the page, and
//             never printed, written or put on a command line); registration and binding back
// Records only routes, statuses, prefixes, counts and redacted notification records: no message text, no token,
// credential, cookie value or password.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const OUT = `${SP}/private/r3-d3-window.json`;
const LOG = `${SP}/private/r3-d3-window.log`;
const STOP = `${SP}/private/d3-stop`;
const ROUND2_TRANSCRIPT = '<the round 2 session transcript; omitted from the evidence copy>';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const q = (...args) => { try { return adb(...args); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString().slice(11, 23) + 'Z';
writeFileSync(LOG, '');
try { unlinkSync(STOP); } catch { /* none */ }
const log = (line) => appendFileSync(LOG, `${utc()} ${line}\n`);
const out = { started: new Date().toISOString(), requests: [], registrations: [] };
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1));

// ── DevTools ──────────────────────────────────────────────────────────────────────────────────────────────────────
let ws = null, id = 0; const pending = new Map(); const tracked = new Map();
const pidOf = () => q('shell', 'pidof', PKG).trim().split(/\s+/)[0] || null;
const send = (method, params = {}) => new Promise((r) => {
  if (!ws) { r({}); return; }
  const n = ++id; const t = setTimeout(() => { pending.delete(n); r({}); }, 10000);
  pending.set(n, (m) => { clearTimeout(t); r(m); });
  ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
async function onMessage(ev) {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    const path = u.pathname.replace('/rora/main', '');
    if (p.request.method !== 'OPTIONS' && /^\/(logout|login|me|push\/installations(\/detach)?|push\/display\/binding)$/.test(path)) {
      tracked.set(p.requestId, { at: utc(), method: p.request.method, path });
    }
  } else if (m.method === 'Network.responseReceived' && tracked.has(p.requestId)) {
    tracked.get(p.requestId).status = p.response.status;
  } else if (m.method === 'Network.loadingFinished' && tracked.has(p.requestId)) {
    const t = tracked.get(p.requestId);
    tracked.delete(p.requestId);
    out.requests.push(`${t.at} ${t.method} ${t.path} ${t.status ?? '?'}`);
    if (t.method === 'POST' && t.path === '/push/installations') {
      const r = await send('Network.getResponseBody', { requestId: p.requestId });
      try {
        const reg = JSON.parse(r.result?.body || '{}').registration || {};
        out.registrations.push({ at: t.at, status: t.status, protocol: reg.protocol ?? null, installation: String(reg.installationId || '').slice(0, 8), tag: String(reg.attachmentTag || '').slice(0, 8), display: reg.display ? (reg.display.credential ? 'present' : 'no credential') : 'absent' });
      } catch { out.registrations.push({ at: t.at, status: t.status, unreadable: true }); }
      log(`registration ${JSON.stringify(out.registrations.at(-1))}`);
    }
  } else if (m.method === 'Network.loadingFailed' && tracked.has(p.requestId)) {
    const t = tracked.get(p.requestId); tracked.delete(p.requestId);
    out.requests.push(`${t.at} ${t.method} ${t.path} failed`);
  }
}
async function attach(timeoutMs = 30000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const pid = pidOf();
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((x) => x.type === 'page' && x.url.startsWith('https://localhost'));
        if (page) {
          if (ws) { try { ws.close(); } catch { /* gone */ } }
          const sock = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
          ws = sock;
          sock.onmessage = onMessage;
          sock.onclose = () => { if (ws === sock) ws = null; };
          await send('Network.enable');
          return pid;
        }
      }
    } catch { /* not ready */ }
    await sleep(600);
  }
  return null;
}
const route = () => evaluate('location.pathname');
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return location.pathname; })()`);
const account = async () => JSON.parse(await evaluate(`fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' }).then(async (r) => { const j = await r.json().catch(() => ({})); return JSON.stringify({ status: r.status, id: j?.user?.id ?? null, username: j?.user?.username ?? null }); }).catch((e) => JSON.stringify({ error: e.message }))`) || 'null');
const bindingStatus = () => evaluate(`Promise.race([window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => r.status), new Promise((r) => setTimeout(() => r('no answer in 8 s'), 8000))]).catch((e) => 'error ' + e.message)`);
const credentialStored = () => q('shell', 'run-as', PKG, 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
const ownerMarker = () => evaluate(`localStorage.getItem('rora.push.notificationOwner.v1') ? 'set' : 'none'`);
const home = () => q('shell', 'input', 'keyevent', 'KEYCODE_HOME');
const launcher = () => q('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');

// ── Notifications (the owner-window parser; names redacted) ───────────────────────────────────────────────────────
const FIXED = new Set(['Rora', 'New message', 'You have a new message.']);
const safe = (s) => (s == null ? null : FIXED.has(s) || /^You have (1|[2-9]|9\+) new messages?$/.test(s) ? s : /sent you/.test(s) ? '<name> ' + s.slice(s.indexOf('sent you')) : '<named>');
function records() {
  const text = q('shell', 'dumpsys', 'notification', '--noredact');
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
      onlyAlertOnce: /ONLY_ALERT_ONCE/.test(block.slice(0, 1500)),
    });
  }
  return found;
}
const snapshot = () => new Map([...records()].map(([k, r]) => [k, JSON.stringify(r)]));
async function waitNewNotification(before, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    for (const [k, r] of records()) if (before.get(k) !== JSON.stringify(r)) return { at: utc(), waitedMs: Date.now() - t, record: r };
    await sleep(400);
  }
  return null;
}

// ── Sign-in (restore) ─────────────────────────────────────────────────────────────────────────────────────────────
// round2Password() is omitted from this evidence copy: it reads the password the owner gave in round 2 from that
// session's local transcript, inside the process only (never printed, written or put on a command line).
function round2Password() { throw new Error('omitted from the evidence copy'); }
async function signIn(username) {
  const center = async (selector) => JSON.parse(await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'null'; const r = el.getBoundingClientRect(); const d = window.devicePixelRatio; return JSON.stringify({ x: Math.round((r.left + r.width / 2) * d), y: Math.round((r.top + r.height / 2) * d) }); })()`) || 'null');
  const userField = await center('#login-identifier');
  const passField = await center('#login-password');
  if (!userField || !passField) return { error: 'login form not on screen' };
  let password = round2Password();
  if (!password) return { error: 'the round 2 password was not found' };
  adb('shell', 'input', 'tap', String(userField.x), String(userField.y)); await sleep(900);
  adb('shell', 'input', 'text', username); await sleep(400);
  adb('shell', 'input', 'tap', String(passField.x), String(passField.y)); await sleep(900);
  const filled = await evaluate(`(() => { const el = document.getElementById('login-password'); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, ${JSON.stringify(password)}); el.dispatchEvent(new Event('input', { bubbles: true })); return 'filled'; })()`);
  password = null;
  await sleep(700);
  const t = Date.now();
  adb('shell', 'input', 'keyevent', '66');
  let path = '';
  while (Date.now() - t < 25000) { await sleep(700); path = await route() || path; if (path && !/^\/(login|register|signin|auth)\b/.test(path)) break; }
  return { filled, landedOn: path, landedAfterMs: Date.now() - t };
}

// ── The window ────────────────────────────────────────────────────────────────────────────────────────────────────
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  out.pre = { at: utc(), account: await account(), binding: await bindingStatus(), credentialStored: credentialStored(), roraShown: records().size };
  log(`pre ${JSON.stringify(out.pre)}`);
  if (out.pre.account?.id !== 30) throw new Error('the A16 is not signed in as mr.jj (30)');

  // Register by a real foreground, then background.
  home(); await sleep(1500);
  const regsBefore = out.registrations.length;
  launcher();
  await attach();
  for (let i = 0; i < 40 && out.registrations.length === regsBefore; i++) await sleep(500);
  await sleep(1500);
  out.register = { at: utc(), registered: out.registrations.length > regsBefore, binding: await bindingStatus(), route: await route() };
  // The website-to-mr.jj conversation stays closed on both phones throughout (plan): leave it for the Feed.
  await go('/main/feed'); await sleep(1500);
  out.register.leftOn = await route();
  home(); await sleep(1000);
  out.register.backgroundedAt = utc();
  save(); log(`READY_FOR_D3A ${JSON.stringify(out.register)}`);

  // D3-a.
  const beforeA = snapshot();
  out.d3a = await waitNewNotification(beforeA, 60 * 60 * 1000);
  if (!out.d3a) throw new Error('no D3-a notification on the A16 within 60 min');
  await sleep(4000);
  out.d3a.recordsAfterEnrichment = [...records().values()];
  save(); log(`D3A_SEEN ${JSON.stringify(out.d3a)}`);

  // Logout from Settings, after the owner has had time to look at the iPhone.
  await sleep(20000);
  launcher(); await sleep(2500);
  await attach();
  await go('/settings'); await sleep(2500);
  out.logout = { clickedAt: utc(), clicked: await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.checkVisibility() && /^log out$/i.test(x.textContent.trim())); b?.click(); return Boolean(b); })()`) };
  if (!out.logout.clicked) throw new Error('no visible Log out control in Settings');
  for (let i = 0; i < 40; i++) { await sleep(400); if (/^\/login/.test(await route() || '')) break; }
  out.logout.loginScreenAt = utc();
  await sleep(1500);
  out.afterLogout = { at: utc(), route: await route(), roraShown: records().size, credentialStored: credentialStored(), owner: await ownerMarker(), binding: await bindingStatus(), account: await account() };
  save(); log(`LOGGED_OUT ${JSON.stringify(out.afterLogout)}`);

  // D3-b: nothing may appear on the A16. Watched from the login screen on (the owner sends D3-b on seeing it);
  // after 15 s on the login screen the A16 goes to its home screen, as it was for D3-a.
  const beforeB = snapshot();
  const seenB = new Set();
  out.d3bWatch = { from: utc(), newRecords: [] };
  log('D3B_WATCH_START');
  const tB = Date.now();
  let homePressed = false;
  while (Date.now() - tB < 10 * 60 * 1000 && !existsSync(STOP)) {
    if (!homePressed && Date.now() - tB > 15000) { home(); homePressed = true; out.d3bWatch.homeAt = utc(); }
    for (const [k, r] of records()) {
      const sig = `${k} ${JSON.stringify(r)}`;
      if (beforeB.get(k) !== JSON.stringify(r) && !seenB.has(sig)) { seenB.add(sig); out.d3bWatch.newRecords.push({ at: utc(), record: r }); log(`D3B_NEW_RECORD ${JSON.stringify(r)}`); }
    }
    await sleep(500);
  }
  out.d3bWatch.to = utc();
  out.d3bWatch.endedBy = existsSync(STOP) ? 'stop file' : 'timeout';
  save(); log(`D3B_WATCH_END ${JSON.stringify(out.d3bWatch)}`);

  // Restore: mr.jj back on the A16.
  launcher(); await sleep(3000);
  await attach();
  if (!/^\/login/.test(await route() || '')) { await go('/login'); await sleep(2000); }
  const regsBeforeRestore = out.registrations.length;
  out.restore = { signIn: await signIn('mr.jj') };
  await sleep(3000);
  await attach();
  for (let i = 0; i < 40 && out.registrations.length === regsBeforeRestore; i++) await sleep(500);
  await sleep(2000);
  out.restore.after = { at: utc(), route: await route(), account: await account(), registered: out.registrations.length > regsBeforeRestore, binding: await bindingStatus(), credentialStored: credentialStored() };
  save(); log(`RESTORED ${JSON.stringify(out.restore)}`);
} catch (e) {
  out.stopped = String(e.message).slice(0, 200);
  log(`stopped: ${out.stopped}`);
} finally {
  out.finished = new Date().toISOString();
  out.settingsAtEnd = { doze: q('shell', 'dumpsys', 'deviceidle', 'get', 'deep').trim(), reverse: q('reverse', '--list').trim() || 'none' };
  save();
  if (ws) { try { ws.close(); } catch { /* gone */ } }
  q('forward', '--remove', 'tcp:9222');
  try { unlinkSync(STOP); } catch { /* none */ }
  log(`END ${out.stopped ? 'stopped' : 'complete'}`);
  console.log(JSON.stringify({ stopped: out.stopped ?? null, out: OUT }));
  process.exit(0);
}
