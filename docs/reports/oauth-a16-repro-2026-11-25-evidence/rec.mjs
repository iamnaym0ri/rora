// OAuth A16 recorder (#2844): Rora WebView (api network, console, navigations, appUrlOpen) + Chrome tab URL chain.
// Saves on every event. Control server on 127.0.0.1:9339: GET /eval?e=<js> , GET /tap?e=<js returning element>.
// Never stores code/state/attempt/token/email values: URLs are redacted to path + allowlisted params.
import { writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const S = ['-s', 'R5GL54K932P'];
const adb = (...a) => execFileSync(ADB, [...S, ...a], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.argv[2] || 'C:/rw/tmp-scripts/oa/rec.json';
const STOP = OUT + '.stop';
const log = [];
const save = () => writeFileSync(OUT, JSON.stringify(log, null, 1));
const now = () => new Date().toISOString();
const add = (src, kind, data) => { log.push({ t: now(), src, kind, ...data }); save(); };
const KEEP = new Set(['error', 'error_code', 'error_description', 'error_reason', 'reason', 'intent', 'provider', 'flowName', 'authError', 'outcome', 'response_type', 'prompt', 'scope', 'response_mode', 'redirect_uri', 'theme', 'ddm', 'hl', 'mobile']);
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
function red(u) {
  try {
    const url = new URL(u);
    const parts = [];
    for (const [k, v] of url.searchParams) parts.push(KEEP.has(k) ? `${k}=${String(v).replace(EMAIL, '<email>').slice(0, 240)}` : `${k}=<${v.length}>`);
    let hash = '';
    if (url.hash) { try { const h = new URLSearchParams(url.hash.slice(1)); hash = '#' + [...h].map(([k, v]) => KEEP.has(k) ? `${k}=${v.slice(0, 120)}` : `${k}=<${v.length}>`).join('&'); } catch { hash = '#<hash>'; } }
    return `${url.protocol}//${url.host}${url.pathname}${parts.length ? '?' + parts.join('&') : ''}${hash}`;
  } catch { return String(u).replace(EMAIL, '<email>').slice(0, 120); }
}
const clean = (s) => String(s ?? '').replace(EMAIL, '<email>').replace(/[A-Za-z0-9_-]{40,}/g, (m) => `<tok${m.length}>`).slice(0, 600);
const INTEREST = /accounts\.google\.com|google\.com\/(signin|o\/oauth2)|api\.rorasocial\.com|(^|\.)rorasocial\.com|discord\.com|discordapp\.com|appleid\.apple\.com|idmsa\.apple\.com|roratrial:/;

// ---------- Rora WebView ----------
let wv = null; let wvPid = null; let id = 0; const pend = new Map(); const reqs = new Map();
function wvSend(method, params = {}) { return new Promise((res) => { if (!wv || wv.readyState !== 1) return res(null); const n = ++id; pend.set(n, res); wv.send(JSON.stringify({ id: n, method, params })); setTimeout(() => { if (pend.has(n)) { pend.delete(n); res(null); } }, 15000); }); }
async function wvEval(expression, awaitPromise = true) { const r = await wvSend('Runtime.evaluate', { expression, returnByValue: true, awaitPromise }); if (r?.result?.exceptionDetails) return { error: JSON.stringify(r.result.exceptionDetails).slice(0, 300) }; return r?.result?.result?.value; }
let connecting = false;
async function wvConnect() {
  if (connecting) return; connecting = true;
  try {
    let pid = '';
    try { pid = adb('shell', 'pidof', 'com.rorasocial.app').split(/\s+/)[0]; } catch { pid = ''; }
    if (!pid) return;
    if (wv && wv.readyState === 1 && pid === wvPid) return;
    try { execFileSync(ADB, [...S, 'forward', '--remove', 'tcp:9227'], { stdio: 'ignore' }); } catch {}
    adb('forward', 'tcp:9227', `localabstract:webview_devtools_remote_${pid}`);
    const list = await (await fetch('http://127.0.0.1:9227/json')).json();
    const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!page) return;
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    wv = ws; wvPid = pid;
    add('rora', 'attach', { pid, url: red(page.url) });
    ws.onclose = () => { add('rora', 'detach', { pid }); if (wv === ws) wv = null; };
    ws.onmessage = onWv;
    await wvSend('Network.enable', {}); await wvSend('Runtime.enable', {}); await wvSend('Log.enable', {}); await wvSend('Page.enable', {});
    await hook();
  } finally { connecting = false; }
}
async function onWv(ev) {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    if (!/rorasocial\.com/.test(p.request.url)) return;
    const u = new URL(p.request.url);
    if (/\/rora\/realtime\//.test(u.pathname)) return;
    const row = { t: now(), src: 'rora', kind: 'req', rid: p.requestId, method: p.request.method, url: red(p.request.url), status: null };
    if (p.request.postData && /mobile-trial/.test(u.pathname)) { try { const b = JSON.parse(p.request.postData); row.bodyKeys = Object.keys(b); for (const k of ['provider', 'intent', 'version', 'profileImport']) if (k in b) row[k] = b[k]; } catch {} }
    reqs.set(p.requestId, row); log.push(row); save();
  } else if (m.method === 'Network.responseReceived') {
    const row = reqs.get(p.requestId); if (!row) return;
    row.status = p.response.status; row.tResp = now(); save();
  } else if (m.method === 'Network.loadingFinished') {
    const row = reqs.get(p.requestId); if (!row || !/mobile-trial|\/auth\//.test(row.url)) return;
    const b = await wvSend('Network.getResponseBody', { requestId: p.requestId });
    try { const j = JSON.parse(b?.result?.body || 'null'); if (j && typeof j === 'object') { row.resp = {}; for (const k of ['ok', 'code', 'outcome', 'error', 'message', 'provider', 'deviceLink', 'result', 'already']) if (k in j) row.resp[k] = clean(typeof j[k] === 'object' ? JSON.stringify(j[k]) : j[k]); row.respKeys = Object.keys(j); if (j.browserUrl) row.resp.browserUrl = red(j.browserUrl); } } catch {}
    save();
  } else if (m.method === 'Network.loadingFailed') {
    const row = reqs.get(p.requestId); if (row) { row.status = `failed:${p.errorText}`; save(); }
  } else if (m.method === 'Runtime.consoleAPICalled') {
    add('rora', 'console', { level: p.type, text: clean((p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ')) });
  } else if (m.method === 'Runtime.exceptionThrown') {
    add('rora', 'exception', { text: clean(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text) });
  } else if (m.method === 'Log.entryAdded') {
    add('rora', 'log', { level: p.entry.level, text: clean(p.entry.text), url: p.entry.url ? red(p.entry.url) : undefined });
  } else if (m.method === 'Page.frameNavigated' && !p.frame.parentId) {
    add('rora', 'nav', { url: red(p.frame.url) });
  }
}
async function hook() {
  // Record SPA route changes, the app's oauth events and appUrlOpen (URL redacted in page: path + param names).
  const r = await wvEval(`(() => { if (window.__oaRec) return 'already'; window.__oaRec = 1;
    const SAFE = ['error','reason','provider','intent','account','mobile'];
    const red = (u) => { try { const x = new URL(u); return x.protocol + '//' + x.host + x.pathname + '?' + [...x.searchParams].map(([k, v]) => SAFE.includes(k) ? k + '=' + v : k + '=<' + v.length + '>').join('&'); } catch { return '<unparsable>'; } };
    let last = location.pathname + location.search;
    setInterval(() => { const cur = location.pathname + location.search; if (cur !== last) { last = cur; console.info('[oa] route ' + location.pathname + ' ' + [...new URLSearchParams(location.search)].map(([k, v]) => SAFE.includes(k) ? k + '=' + v : k + '=<' + v.length + '>').join('&')); } }, 150);
    window.addEventListener('rora:oauth-settled', (e) => console.info('[oa] settled ' + JSON.stringify(e.detail)));
    window.addEventListener('rora:oauth-return', (e) => console.info('[oa] oauth-return ' + red(String(e.detail))));
    try { window.Capacitor?.Plugins?.App?.addListener('appUrlOpen', (e) => console.info('[oa] appUrlOpen ' + red(e.url))); } catch (err) { console.info('[oa] no App listener ' + err); }
    try { window.Capacitor?.Plugins?.Browser?.addListener('browserFinished', () => console.info('[oa] browserFinished')); } catch {}
    try { window.Capacitor?.Plugins?.App?.addListener('appStateChange', (s) => console.info('[oa] appState active=' + s.isActive)); } catch {}
    return 'hooked'; })()`, false);
  add('rora', 'hook', { r });
}

// ---------- Chrome ----------
const seen = new Map(); const attached = new Map();
async function chromePoll() {
  let list;
  try { list = await (await fetch('http://127.0.0.1:9228/json/list')).json(); } catch { try { adb('forward', 'tcp:9228', 'localabstract:chrome_devtools_remote'); } catch {} return; }
  const live = new Set();
  for (const t of list) {
    live.add(t.id);
    if (!INTEREST.test(t.url)) { if (seen.has(t.id)) { seen.delete(t.id); add('chrome', 'tab-left-interest', { tab: t.id.slice(0, 6) }); } continue; }
    const key = red(t.url) + '|' + clean(t.title);
    if (seen.get(t.id) !== key) { seen.set(t.id, key); add('chrome', 'tab', { tab: t.id.slice(0, 6), url: red(t.url), title: clean(t.title) }); }
    if (!attached.has(t.id) && t.webSocketDebuggerUrl) attachChrome(t);
  }
  for (const k of [...seen.keys()]) if (!live.has(k)) { seen.delete(k); add('chrome', 'tab-closed', { tab: k.slice(0, 6) }); }
}
function attachChrome(t) {
  const ws = new WebSocket(t.webSocketDebuggerUrl); attached.set(t.id, ws); let n = 0;
  const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++n, method, params }));
  ws.onopen = () => { add('chrome', 'attach', { tab: t.id.slice(0, 6) }); send('Network.enable'); send('Page.enable'); };
  ws.onerror = () => {};
  ws.onclose = () => { attached.delete(t.id); };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data); const p = m.params || {};
    if (m.method === 'Network.requestWillBeSent' && (p.type === 'Document' || p.redirectResponse)) {
      const row = { tab: t.id.slice(0, 6), type: p.type, url: red(p.request.url), method: p.request.method };
      if (p.redirectResponse) { row.redirectFrom = red(p.redirectResponse.url); row.redirectStatus = p.redirectResponse.status; }
      add('chrome', 'doc', row);
    } else if (m.method === 'Network.responseReceived' && p.type === 'Document') {
      add('chrome', 'docResp', { tab: t.id.slice(0, 6), url: red(p.response.url), status: p.response.status });
    } else if (m.method === 'Network.loadingFailed' && p.type === 'Document') {
      add('chrome', 'docFail', { tab: t.id.slice(0, 6), error: p.errorText, canceled: p.canceled, blocked: p.blockedReason });
    } else if (m.method === 'Page.frameNavigated' && !p.frame.parentId) {
      add('chrome', 'nav', { tab: t.id.slice(0, 6), url: red(p.frame.url) });
    }
  };
}

// ---------- control ----------
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const e = u.searchParams.get('e') || '';
  let out;
  try {
    await wvConnect();
    if (u.pathname === '/eval') out = await wvEval(e);
    else if (u.pathname === '/tap') {
      const p = await wvEval(`(() => { const el = (${e}); if (!el) return null; el.scrollIntoView({block:'nearest'}); const r = el.getBoundingClientRect(); if (!r.width) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2; return el.contains(document.elementFromPoint(x, y)) ? { x, y } : { blocked: true, x, y }; })()`);
      const focus = adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '';
      if (!p || p.blocked) out = { tapped: false, p };
      else if (!focus.includes('com.rorasocial.app')) out = { tapped: false, reason: 'rora not in front', focus: focus.trim().slice(0, 120) };
      else { await wvSend('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] }); await sleep(40); await wvSend('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); out = { tapped: true, p }; add('rora', 'tap', { expr: e.slice(0, 160) }); }
    } else if (u.pathname === '/mark') { add('op', 'mark', { note: e }); out = 'ok'; }
  } catch (err) { out = { error: String(err).slice(0, 300) }; }
  res.end(JSON.stringify(out));
}).listen(9339, '127.0.0.1');

add('op', 'start', {});
try { adb('forward', 'tcp:9228', 'localabstract:chrome_devtools_remote'); } catch {}
const end = Date.now() + Number(process.argv[3] || 40) * 60000;
while (!existsSync(STOP) && Date.now() < end) {
  try { await wvConnect(); } catch { /* retry */ }
  try { await chromePoll(); } catch { /* retry */ }
  await sleep(250);
}
add('op', 'stop', {});
try { execFileSync(ADB, [...S, 'forward', '--remove', 'tcp:9228'], { stdio: 'ignore' }); } catch {}
try { execFileSync(ADB, [...S, 'forward', '--remove', 'tcp:9227'], { stdio: 'ignore' }); } catch {}
process.exit(0);
