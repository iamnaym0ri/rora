// Launch performance of the Rora app on the USB phone: cold and warm launches, each timed by Android (am start -W)
// and inside the app's WebView (debug builds: Chrome DevTools over adb) up to the first frame with the phone dock up.
// Writes launch-samples-<UTC>.json beside this script and prints median and p90 per mode.
// Usage: node launch-samples.mjs [--cold 5] [--warm 10] [--settle 8] [--window 10] [--stayon] [--launcher] [--help]
//
// Built on the Phase 8B helpers: the adb forward to webview_devtools_remote_<pid> and the https://localhost page from
// /json (cdp-eval.mjs, cdp-netcount.mjs), HOME + am kill + pidof for a cold start without the stopped state
// (record-cold.ps1), HOME + 2 s for a warm one (rora-device.ps1 Measure-RoraLaunch), path redaction and the
// percentile rule (net-record.mjs), the battery and thermal reads (rora-device.ps1 Get-RoraInventory), the RoraLaunch
// and ActivityTaskManager START log lines (record-window.ps1), the start-screen and cover classes and the per-frame
// recorder (boot-timeline-warm.mjs, warm-tap-look.ps1, inapp-loading.ps1).
// Privacy: timings, counts, element classes and redacted paths only. No page text, no URL query strings, no cookies
// or tokens; adb output is parsed for numbers and fixed markers, never stored raw. Never force-stops the app.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = 'com.rorasocial.app';
const COMPONENT = `${PKG}/com.rorasocial.trial.MainActivity`;
const DEFAULT_ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const DOCK_LABELS = ['Feed', 'Messages', 'Verse Hub', 'Overview', 'Profile'];
const COLD_HOME_WAIT_MS = 1000; // record-cold.ps1 / link-test.ps1: HOME, ~0.9 s, then am kill
const WARM_HOME_WAIT_MS = 2000; // rora-device.ps1 Measure-RoraLaunch: HOME, 2 s, then am start -W
const PRE_ATTACH_MS = 10000; // warm: budget for attaching to the backgrounded page before the launch
const AM_START_TIMEOUT_MS = 30000;
const RT_GRACE_MS = 1500; // lets requests that started inside the window finish into Resource Timing
const MAX_ADB_OUTPUT = 8 * 1024 * 1024;

const HELP = `Usage: node launch-samples.mjs [options]
  --cold N              cold launches, run first (default 5): HOME, am kill until pidof is empty, am start -W
  --warm N              warm launches, run after (default 10): process alive in the background, HOME, am start -W
  --settle S            pause between samples, seconds (default 8)
  --window S            network-count window from the launch command, seconds (default 10)
  --usable-timeout S    stop waiting for the dock S seconds after the launch (default 20)
  --devtools-timeout S  fail the sample if the WebView page is not on DevTools S seconds after the launch (default 20)
  --stayon              adb shell svc power stayon usb for the run; svc power stayon false at the end
  --launcher            launcher-style intent (--splashscreen-show-icon, MAIN/LAUNCHER) as record-cold.ps1 used;
                        default is the plain am start -W -n <activity>
  --port N              local port for the DevTools forward (default 9222)
  --serial ID           adb device (default: the only device, or ANDROID_SERIAL)
  --adb PATH            adb.exe (default ${DEFAULT_ADB})
Needs a debuggable build (WebView DevTools on). Never force-stops the app. Writes launch-samples-<UTC>.json next to
this script. Exit code 0 even when samples fail; 2 = no device or app (nothing measured), 1 = internal error.`;

const METHOD = {
  cold: 'HOME, ~1 s, then am kill until pidof is empty (never force-stop: it changes push delivery), then am start -W',
  warm: 'app process alive in the background: HOME, 2 s, attach the probe to the hidden page, then am start -W',
  firstUsable: 'first animation frame after the launch on which the page is visible, document.readyState is complete, a nav with buttons labelled Feed, Messages, Verse Hub, Overview and Profile is shown (displayed, opacity > 0), and no full-screen cover is up: .rora-boot-splash (index.html start screen), .rora-splash (LoadingState start screen), .native-launch-hold, .rora-loading-state--full',
  startScreenGone: 'the frame from which neither .rora-boot-splash nor .rora-splash is on screen for good (cameBack/firstGap: it left and returned before that); goneUpperBound = none was seen, so it had gone before the probe was installed',
  upperBound: 'the condition already held when the probe was installed, so the true time is earlier; excluded from the summary',
  timeBases: {
    navMs: 'page performance.now(): ms from navigation start (performance.timeOrigin); only when the document started during this launch',
    fromLaunchCmdMs: 'ms from just before adb was spawned for am start -W (PC monotonic clock); page times are mapped through the lowest-round-trip Runtime.evaluate clock sample (clockSyncRttMs is its round trip)',
    fromIntentMs: 'ms from the ActivityTaskManager START line in logcat (the origin of TotalTime), mapped through the page Date.now() of the same clock sample',
    native: 'logcat RoraLaunch markers and the Displayed line, ms from the START line (device clock only)',
  },
  network: 'Resource Timing entries (PerformanceObserver, buffered) that started inside the window from the launch command (a cold document counts from navigation start). Key: initiator type, host class, path with numbers, hex, uuids, long tokens and names redacted, local asset files collapsed by extension; never query strings. Requests still in flight at collection, CORS preflights and WebSockets are not in Resource Timing',
  heap: 'CDP Performance.getMetrics JSHeapUsedSize at collection (fallbacks: Runtime.getHeapUsage, performance.memory)',
  stats: 'over samples whose LaunchState matches the mode (cold: COLD; warm: HOT or WARM); upper-bound values excluded; median, and p90 by nearest rank (net-record.mjs pct)',
};

let OPT = null;
let aborted = false;
const abortCtl = new AbortController();
let stayonSet = false;
let stayonRestored = false;

// ---------- small utilities ----------
const now = () => performance.now();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
const sleepUntil = (t) => sleep(t - now());
const kbToMB = (kb) => (Number.isFinite(kb) ? Math.round(kb / 102.4) / 10 : null);
const bytesToMB = (b) => (Number.isFinite(b) ? Math.round(b / 104857.6) / 10 : null);
const errText = (e) => (e && e.message ? e.message : String(e));
function pause(ms) { // the settle pause; Ctrl+C ends it early
  return new Promise((resolve) => {
    if (abortCtl.signal.aborted) { resolve(); return; }
    let timer = null;
    const done = () => { clearTimeout(timer); abortCtl.signal.removeEventListener('abort', done); resolve(); };
    timer = setTimeout(done, Math.max(0, ms));
    abortCtl.signal.addEventListener('abort', done, { once: true });
  });
}
function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// net-record.mjs: nearest rank on (n - 1).
const pct = (arr, q) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]; };

function parseArgs(argv) {
  const o = { cold: 5, warm: 10, settle: 8, window: 10, usableTimeout: 20, devtoolsTimeout: 20, stayon: false, launcher: false,
    port: 9222, serial: '', adb: DEFAULT_ADB, help: false };
  const numeric = { cold: 'cold', warm: 'warm', settle: 'settle', window: 'window', 'usable-timeout': 'usableTimeout', 'devtools-timeout': 'devtoolsTimeout', port: 'port' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { o.help = true; continue; }
    if (arg === '--stayon') { o.stayon = true; continue; }
    if (arg === '--launcher') { o.launcher = true; continue; }
    if (!arg.startsWith('--')) throw new Error(`unexpected argument: ${arg}`);
    const eq = arg.indexOf('=');
    const name = eq < 0 ? arg.slice(2) : arg.slice(2, eq);
    const value = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (value === undefined) throw new Error(`--${name} needs a value`);
    if (Object.hasOwn(numeric, name)) {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} needs a number >= 0`);
      o[numeric[name]] = n;
    } else if (name === 'serial') o.serial = value;
    else if (name === 'adb') o.adb = value;
    else throw new Error(`unknown option --${name}`);
  }
  if (!Number.isInteger(o.cold) || !Number.isInteger(o.warm)) throw new Error('--cold and --warm take whole numbers');
  if (!(o.window > 0 && o.usableTimeout > 0 && o.devtoolsTimeout > 0)) throw new Error('--window, --usable-timeout and --devtools-timeout must be > 0');
  if (!Number.isInteger(o.port) || o.port < 1 || o.port > 65535) throw new Error('--port must be 1-65535');
  return o;
}

// ---------- adb (spawned directly, never through a shell string) ----------
const serialArgs = () => (OPT && OPT.serial ? ['-s', OPT.serial] : []);
function adb(args, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const started = now();
    let out = '';
    let err = '';
    let done = false;
    let timedOut = false;
    let timer = null;
    const finish = (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, out, err, timedOut, ms: Math.round(now() - started) });
    };
    let child;
    try { child = spawn(OPT.adb, [...serialArgs(), ...args], { windowsHide: true }); } catch (e) { err = errText(e); finish(-1); return; }
    timer = setTimeout(() => { timedOut = true; try { child.kill(); } catch { /* already gone */ } finish(-2); }, timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { if (out.length < MAX_ADB_OUTPUT) out += d; });
    child.stderr.on('data', (d) => { if (err.length < 65536) err += d; });
    child.on('error', (e) => { err += errText(e); finish(-1); });
    child.on('close', (code) => finish(code === null ? -1 : code));
  });
}
const shell = (args, timeoutMs) => adb(['shell', ...args], timeoutMs);
async function pidof() {
  const r = await shell(['pidof', PKG], 8000); // exit 1 and no output when the app is not running
  return r.out.trim().split(/\s+/).filter((x) => /^\d+$/.test(x)).map(Number);
}
async function waitForPid(deadline) {
  while (now() < deadline) {
    const pids = await pidof();
    if (pids.length) return pids[0];
    await sleep(200);
  }
  return null;
}
const home = () => shell(['input', 'keyevent', 'KEYCODE_HOME'], 8000);
const launchArgs = () => (OPT.launcher ? ['--splashscreen-show-icon', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER'] : []);
const amStart = () => shell(['am', 'start', '-W', ...launchArgs(), '-n', COMPONENT], AM_START_TIMEOUT_MS);
async function ensureAwake() {
  const r = await shell(['dumpsys', 'power'], 10000);
  const m = r.out.match(/mWakefulness=(\w+)/);
  const wakefulness = m ? m[1] : null;
  if (wakefulness && wakefulness !== 'Awake') {
    await shell(['input', 'keyevent', 'KEYCODE_WAKEUP'], 8000);
    await sleep(1000);
    return { wakefulness, wokeUp: true };
  }
  return { wakefulness, wokeUp: false };
}

// ---------- parsers (numbers and fixed markers only) ----------
function parseAmStart(text) {
  const t = text.replace(/\r/g, '');
  const field = (k) => { const m = t.match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'm')); return m ? m[1].trim() : null; };
  const ms = (k) => { const v = field(k); return v !== null && /^\d+$/.test(v) ? Number(v) : null; };
  const warning = field('Warning');
  const error = field('Error');
  // ThisTime is only printed by Android 9 and older; it stays null on newer phones.
  return { status: field('Status'), launchState: field('LaunchState'), thisTimeMs: ms('ThisTime'), totalTimeMs: ms('TotalTime'), waitTimeMs: ms('WaitTime'),
    complete: /^Complete$/m.test(t), warning: warning ? warning.slice(0, 160) : null, error: error ? error.slice(0, 160) : null };
}
function parseBattery(text) {
  const t = text.replace(/\r/g, '');
  const field = (k) => { const m = t.match(new RegExp(`^\\s*${k}:\\s*(.+)$`, 'm')); return m ? m[1].trim() : null; };
  const num = (k) => { const v = field(k); return v !== null && /^-?\d+$/.test(v) ? Number(v) : null; };
  const temp = num('temperature');
  return { levelPct: num('level'), temperatureC: temp === null ? null : temp / 10, acPowered: field('AC powered') === 'true', usbPowered: field('USB powered') === 'true', status: num('status') };
}
function parseThermal(text) {
  const m = text.replace(/\r/g, '').match(/^\s*(Thermal Status:\s*(\d+).*)$/m); // rora-device.ps1: the first status line
  if (!m) return null;
  const status = Number(m[2]);
  return { status, name: ['none', 'light', 'moderate', 'severe', 'critical', 'emergency', 'shutdown'][status] || 'unknown', line: m[1].trim().slice(0, 80) };
}
function parseProcMeminfo(text) {
  const kb = (k) => { const m = text.match(new RegExp(`^${k}:\\s+(\\d+)\\s*kB`, 'm')); return m ? Number(m[1]) : null; };
  return { totalMB: kbToMB(kb('MemTotal')), freeMB: kbToMB(kb('MemFree')), availableMB: kbToMB(kb('MemAvailable')) };
}
function parseMeminfo(text) { // dumpsys meminfo <package>: App Summary, in MB
  const t = text.replace(/\r/g, '');
  if (!/MEMINFO in pid/.test(t)) return null;
  const kb = (re) => { const m = t.match(re); return m ? Number(m[1]) : null; };
  const out = { totalPssMB: kbToMB(kb(/TOTAL PSS:\s*(\d+)/) ?? kb(/^\s*TOTAL\s+(\d+)/m)), totalRssMB: kbToMB(kb(/TOTAL RSS:\s*(\d+)/)), totalSwapPssMB: kbToMB(kb(/TOTAL SWAP PSS:\s*(\d+)/)) };
  for (const [label, key] of [['Java Heap', 'javaHeapMB'], ['Native Heap', 'nativeHeapMB'], ['Code', 'codeMB'], ['Stack', 'stackMB'], ['Graphics', 'graphicsMB'], ['Private Other', 'privateOtherMB'], ['System', 'systemMB']]) {
    out[key] = kbToMB(kb(new RegExp(`^\\s*${label}:\\s*(\\d+)`, 'm')));
  }
  out.webViews = kb(/WebViews:\s*(\d+)/);
  return out;
}
// logcat -v epoch: "<sec>.<ms>  <pid>  <tid> <prio> <tag>: <message>". The START line is where TotalTime starts.
function parseLaunchLog(text, pid) {
  const rows = [];
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const m = line.match(/^\s*(\d{9,11}\.\d{3,9})\s+(\d+)\s+\d+\s+[VDIWEFA]\s+([^:]*?)\s*:\s?(.*)$/);
    if (m) rows.push({ ms: Math.round(Number(m[1]) * 1000), pid: Number(m[2]), tag: m[3].trim(), msg: m[4].trim() });
  }
  const starts = rows.filter((r) => r.tag === 'ActivityTaskManager' && /^START u\d+ \{.*\bcmp=com\.rorasocial\.app\//.test(r.msg));
  if (!starts.length) return null;
  const start = starts[starts.length - 1];
  const after = rows.filter((r) => r.ms >= start.ms && r.ms <= start.ms + 60000);
  const displayed = after.find((r) => r.tag === 'ActivityTaskManager' && /^Displayed com\.rorasocial\.app\//.test(r.msg));
  const d = displayed ? displayed.msg.match(/:\s*\+(?:(\d+)s)?(\d+)ms/) : null;
  const mark = (message) => { const r = after.find((x) => x.tag === 'RoraLaunch' && x.msg === message && (!pid || x.pid === pid)); return r ? r.ms - start.ms : null; };
  return {
    intentEpochMs: start.ms,
    intentUtc: new Date(start.ms).toISOString(),
    displayedMs: d ? Number(d[1] || 0) * 1000 + Number(d[2]) : null,
    launchScreenHeldMs: mark('launch screen held over the app'),
    webStartScreenDrawnMs: mark('web start screen drawn'),
    launchScreenLimitReached: mark('launch screen limit reached') !== null,
  };
}

// ---------- device and app context ----------
async function deviceInfo() {
  const [props, webview, anim, offTimeout, stayOn, version] = await Promise.all([
    shell(['getprop'], 15000),
    shell(['dumpsys', 'webviewupdate'], 15000),
    shell(['settings', 'get', 'global', 'animator_duration_scale'], 8000),
    shell(['settings', 'get', 'system', 'screen_off_timeout'], 8000),
    shell(['settings', 'get', 'global', 'stay_on_while_plugged_in'], 8000),
    adb(['version'], 10000),
  ]);
  const prop = (k) => { const m = props.out.match(new RegExp(`^\\[${k.replace(/\./g, '\\.')}\\]: \\[([^\\]]*)\\]`, 'm')); return m ? m[1] : null; };
  const w = webview.out.match(/Current WebView package \(name, version\): \(([^,]+),\s*([^)]+)\)/);
  const value = (r) => { const v = r.out.trim(); return v && v !== 'null' ? v : null; };
  const offMs = Number(value(offTimeout));
  return {
    manufacturer: prop('ro.product.manufacturer'), model: prop('ro.product.model'), android: prop('ro.build.version.release'),
    sdk: prop('ro.build.version.sdk'), oneUi: prop('ro.build.version.oneui'),
    webView: w ? `${w[1].trim()} ${w[2].trim()}` : null,
    animatorDurationScale: value(anim), screenOffTimeoutMs: Number.isFinite(offMs) && offMs > 0 ? offMs : null,
    stayOnWhilePluggedIn: value(stayOn),
    adbVersion: version.out.replace(/\r/g, '').split('\n').slice(0, 2).join(' | ').trim(),
  };
}
async function appInfo() {
  const t = (await shell(['dumpsys', 'package', PKG], 20000)).out;
  const pick = (re) => { const m = t.match(re); return m ? m[1] : null; };
  const flags = pick(/pkgFlags=\[([^\]]*)\]/) ?? pick(/\bflags=\[([^\]]*)\]/);
  const code = pick(/versionCode=(\d+)/);
  return { package: PKG, activity: COMPONENT, versionName: pick(/versionName=(\S+)/), versionCode: code === null ? null : Number(code),
    debuggable: flags === null ? null : /\bDEBUGGABLE\b/.test(flags), lastUpdateTime: pick(/lastUpdateTime=(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)/) };
}
async function deviceContext() {
  const [battery, thermal, meminfo] = await Promise.all([
    shell(['dumpsys', 'battery'], 10000), shell(['dumpsys', 'thermalservice'], 10000), shell(['cat', '/proc/meminfo'], 10000),
  ]);
  return { capturedUtc: new Date().toISOString(), battery: parseBattery(battery.out), thermal: parseThermal(thermal.out), memory: parseProcMeminfo(meminfo.out) };
}
async function appMemory() {
  const r = await shell(['dumpsys', 'meminfo', PKG], 20000);
  return r.code === 0 ? parseMeminfo(r.out) : null;
}
async function launchLog(pid) { // read-only dump; the log buffer is never cleared
  const r = await adb(['logcat', '-d', '-v', 'epoch', '-s', 'RoraLaunch', 'ActivityTaskManager'], 15000);
  return r.out ? parseLaunchLog(r.out, pid) : null;
}

// ---------- Chrome DevTools over the adb forward ----------
async function forward(pid) {
  await adb(['forward', '--remove', `tcp:${OPT.port}`], 5000); // fails harmlessly when there is none
  const r = await adb(['forward', `tcp:${OPT.port}`, `localabstract:webview_devtools_remote_${pid}`], 5000);
  return r.code === 0;
}
async function findPage(deadline) {
  let why = 'DevTools socket not answering';
  while (now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${OPT.port}/json`, { signal: AbortSignal.timeout(1500) });
      const list = await res.json();
      const page = Array.isArray(list) ? list.find((p) => p && p.type === 'page' && typeof p.url === 'string' && p.url.startsWith('https://localhost')) : null;
      if (page && page.webSocketDebuggerUrl) return { page };
      why = page ? 'the page is listed without a debugger URL (another debugger attached?)' : 'no https://localhost page listed yet';
    } catch {
      why = 'DevTools socket not answering';
    }
    await sleep(200);
  }
  return { error: why };
}
function cdpClient(ws) {
  let nextId = 0;
  let closed = false;
  const pending = new Map();
  const settle = (id, message) => { const p = pending.get(id); if (!p) return; pending.delete(id); clearTimeout(p.timer); p.resolve(message); };
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch { return; }
    if (m && m.id) settle(m.id, m);
  };
  ws.onerror = () => {};
  ws.onclose = () => { closed = true; for (const id of [...pending.keys()]) settle(id, { error: { message: 'DevTools connection closed' } }); };
  const send = (method, params = {}, timeoutMs = 5000) => new Promise((resolve) => {
    if (closed || ws.readyState !== WebSocket.OPEN) { resolve({ error: { message: 'DevTools connection not open' } }); return; }
    const id = ++nextId;
    const timer = setTimeout(() => settle(id, { error: { message: `${method} timed out` } }), timeoutMs);
    pending.set(id, { resolve, timer });
    try { ws.send(JSON.stringify({ id, method, params })); } catch { settle(id, { error: { message: `${method} could not be sent` } }); }
  });
  const evaluate = async (expression, timeoutMs = 5000) => {
    const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
    if (m.error) return { ok: false, error: m.error.message || 'protocol error' };
    const ex = m.result && m.result.exceptionDetails;
    if (ex) return { ok: false, error: `page exception${ex.exception && ex.exception.className ? ` (${ex.exception.className})` : ''}` };
    return { ok: true, value: m.result && m.result.result ? m.result.result.value : undefined };
  };
  return { send, evaluate, close: () => { try { ws.close(); } catch { /* closed */ } }, isOpen: () => !closed && ws.readyState === WebSocket.OPEN };
}
function connectCdp(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(url); } catch (e) { reject(e); return; }
    const timer = setTimeout(() => { try { ws.close(); } catch { /* not open */ } reject(new Error('timed out')); }, timeoutMs);
    ws.onopen = () => { clearTimeout(timer); resolve(cdpClient(ws)); };
    ws.onerror = () => { clearTimeout(timer); reject(new Error('connection error')); };
  });
}
const CLOCK_EXPR = '[performance.now(), Date.now(), performance.timeOrigin]';
const POLL_EXPR = '(() => { const P = window.__roraLaunchProbe; return P ? P.firstUsableAt : -1; })()';
const COLLECT_EXPR = '(() => { const P = window.__roraLaunchProbe; if (!P || typeof P.collect !== "function") return null; const out = P.collect(); P.stop(); delete window.__roraLaunchProbe; return out; })()';
const STOP_EXPR = '(() => { const P = window.__roraLaunchProbe; if (P && typeof P.stop === "function") { P.stop(); delete window.__roraLaunchProbe; } return true; })()';
// Maps page time to the PC clock: the page's performance.now() was read at the midpoint of the fastest round trip.
async function clockSync(cdp, tries = 5) {
  let best = null;
  for (let i = 0; i < tries; i += 1) {
    const a = now();
    const r = await cdp.evaluate(CLOCK_EXPR, 3000);
    const b = now();
    if (!r.ok || !Array.isArray(r.value) || r.value.length !== 3) continue;
    const sample = { rtt: b - a, pcMid: (a + b) / 2, pagePerf: r.value[0], pageEpoch: r.value[1], timeOrigin: r.value[2] };
    if (!best || sample.rtt < best.rtt) best = sample;
  }
  return best;
}
const bestSync = (syncs, timeOrigin) => syncs.filter((x) => x.timeOrigin === timeOrigin).sort((a, b) => a.rtt - b.rtt)[0] || null;
async function heapMetrics(cdp) {
  const enabled = await cdp.send('Performance.enable', {}, 3000);
  if (!enabled.error) {
    const m = await cdp.send('Performance.getMetrics', {}, 3000);
    await cdp.send('Performance.disable', {}, 3000);
    const list = m.result && Array.isArray(m.result.metrics) ? m.result.metrics : null;
    const get = (name) => { const e = list && list.find((x) => x.name === name); return e ? e.value : null; };
    if (list && get('JSHeapUsedSize') !== null) {
      return { source: 'Performance.getMetrics', jsHeapUsedMB: bytesToMB(get('JSHeapUsedSize')), jsHeapTotalMB: bytesToMB(get('JSHeapTotalSize')), domNodes: get('Nodes'), jsEventListeners: get('JSEventListeners') };
    }
  }
  const h = await cdp.send('Runtime.getHeapUsage', {}, 3000);
  if (h.result && Number.isFinite(h.result.usedSize)) return { source: 'Runtime.getHeapUsage', jsHeapUsedMB: bytesToMB(h.result.usedSize), jsHeapTotalMB: bytesToMB(h.result.totalSize) };
  return null;
}

// Runs inside the app's WebView, serialised with toString(), so it must not use anything else from this file.
// Records what each frame shows (cover classes, the dock, readyState, visibility, the redacted route) and the
// resources the page fetches. Nothing here reads or returns page text.
function pageProbe(opts) {
  const prev = window.__roraLaunchProbe;
  if (prev && typeof prev.stop === 'function') { try { prev.stop(); } catch { /* replaced below */ } }
  const labels = opts.labels.map((l) => l.toLowerCase());
  const t0 = performance.now();
  const P = {
    installedAt: t0, timeOrigin: performance.timeOrigin, readyAtInstall: document.readyState, visibilityAtInstall: document.visibilityState,
    usableAtInstall: false, startUpAtInstall: false, frames: 0, firstFrameAt: null,
    startSeen: false, startGoneAt: null, startFirstGoneAt: null, startBack: false,
    firstUsableAt: null, firstUsableRoute: null, firstUsableDockOpacity: null,
    covers: {}, coversAfterUsable: {}, visibility: [], timeline: [],
    rt: [], rtDropped: 0, rtBufferedAtInstall: 0, rtUnsupported: false, lcp: null,
    stopped: false, until: t0 + opts.untilMs,
  };
  const shown = (el) => {
    if (!el || !el.isConnected || !el.getClientRects().length) return false;
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden';
  };
  // Effective opacity: its own times every ancestor's (boot-timeline-warm.mjs).
  const opacityOf = (el) => {
    let o = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden') return 0;
      o *= Number(s.opacity);
    }
    return o;
  };
  const findDock = () => {
    for (const nav of document.querySelectorAll('nav, .main-mobile-dock')) {
      const seen = new Set();
      for (const b of nav.querySelectorAll('button, a, [role="button"]')) {
        const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim().toLowerCase();
        if (labels.includes(label)) seen.add(label);
      }
      if (seen.size === labels.length) return nav;
    }
    return null;
  };
  const route = () => location.pathname.replace(/^\/profile\/[^/]+/, '/profile/<user>')
    .replace(/\/\d+(?=\/|$)/g, '/:id').replace(/\/[0-9a-f]{16,}(?=\/|$)/gi, '/:hex');
  const look = () => {
    const dock = findDock();
    const opacity = dock && shown(dock) ? opacityOf(dock) : 0;
    return {
      boot: shown(document.querySelector('.rora-boot-splash')),
      start: shown(document.querySelector('.rora-splash')),
      hold: shown(document.querySelector('.native-launch-hold')),
      spinner: Array.prototype.some.call(document.querySelectorAll('.rora-loading-state--full'), (el) => shown(el)),
      dock: !dock ? 'missing' : opacity > 0 ? 'shown' : 'hidden',
      opacity, ready: document.readyState, vis: document.visibilityState,
    };
  };
  const usable = (s) => s.dock === 'shown' && s.ready === 'complete' && s.vis === 'visible' && !s.boot && !s.start && !s.hold && !s.spinner;
  let last = '';
  const note = (t, source, s) => {
    const flags = [s.boot && 'boot', s.start && 'start', s.hold && 'hold', s.spinner && 'spinner', `dock:${s.dock}`, `ready:${s.ready}`, `vis:${s.vis}`, route()].filter(Boolean).join(' | ');
    if (flags !== last && P.timeline.length < 300) P.timeline.push([Math.round(t), source, flags]);
    last = flags;
  };
  const onFrame = (t, s) => {
    P.frames += 1;
    if (P.firstFrameAt === null) P.firstFrameAt = t;
    for (const k of ['boot', 'start', 'hold', 'spinner']) {
      if (!s[k]) continue;
      if (!(k in P.covers)) P.covers[k] = Math.round(t);
      if (P.firstUsableAt !== null && !(k in P.coversAfterUsable)) P.coversAfterUsable[k] = Math.round(t);
    }
    // "Gone" is the last time the start screen left; a frame without it that it came back after is a gap (startBack).
    if (s.boot || s.start) {
      if (P.startGoneAt !== null) { P.startBack = true; if (P.startFirstGoneAt === null) P.startFirstGoneAt = P.startGoneAt; P.startGoneAt = null; }
      P.startSeen = true;
    } else if (P.startSeen && P.startGoneAt === null) P.startGoneAt = t;
    if (P.firstUsableAt === null && usable(s)) {
      P.firstUsableAt = t;
      P.firstUsableRoute = route();
      P.firstUsableDockOpacity = Math.round(s.opacity * 100) / 100;
    }
  };
  let raf = 0;
  const frame = () => {
    raf = 0;
    if (P.stopped) return;
    const t = performance.now();
    const s = look();
    onFrame(t, s);
    note(t, 'frame', s);
    if (t < P.until) raf = requestAnimationFrame(frame);
  };
  const onVisibility = () => {
    const t = performance.now();
    if (P.visibility.length < 40) P.visibility.push([Math.round(t), document.visibilityState]);
    note(t, 'visibility', look());
  };
  const onReady = () => note(performance.now(), 'readystate', look());
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('readystatechange', onReady);
  const pushRt = (e) => {
    if (P.rt.length >= 3000) { P.rtDropped += 1; return; }
    P.rt.push([e.name, e.initiatorType || '', Math.round(e.startTime), Math.round(e.responseEnd), e.responseStatus || 0]);
  };
  const takeLcp = (entries) => { const e = entries[entries.length - 1]; if (e) P.lcp = Math.round(e.renderTime || e.loadTime || e.startTime); };
  let rtObserver = null;
  let lcpObserver = null;
  try { P.rtBufferedAtInstall = performance.getEntriesByType('resource').length; } catch { /* no Resource Timing */ }
  try {
    rtObserver = new PerformanceObserver((list) => { for (const e of list.getEntries()) pushRt(e); });
    rtObserver.observe({ type: 'resource', buffered: true });
  } catch { P.rtUnsupported = true; rtObserver = null; }
  try {
    lcpObserver = new PerformanceObserver((list) => takeLcp(list.getEntries()));
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch { lcpObserver = null; }
  P.stop = () => {
    P.stopped = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('readystatechange', onReady);
    for (const o of [rtObserver, lcpObserver]) { try { if (o) o.disconnect(); } catch { /* gone */ } }
  };
  P.collect = () => {
    try { if (rtObserver) for (const e of rtObserver.takeRecords()) pushRt(e); } catch { /* best effort */ }
    try { if (lcpObserver) takeLcp(lcpObserver.takeRecords()); } catch { /* best effort */ }
    const nav = performance.getEntriesByType('navigation')[0];
    const paint = {};
    for (const e of performance.getEntriesByType('paint')) paint[e.name] = Math.round(e.startTime);
    const s = look();
    const mem = performance.memory;
    return {
      installedAt: Math.round(P.installedAt), timeOrigin: P.timeOrigin, collectedAt: Math.round(performance.now()),
      readyAtInstall: P.readyAtInstall, visibilityAtInstall: P.visibilityAtInstall, usableAtInstall: P.usableAtInstall, startUpAtInstall: P.startUpAtInstall,
      warmMark: !!(document.documentElement && document.documentElement.hasAttribute('data-rora-warm-start')),
      frames: P.frames, firstFrameAt: P.firstFrameAt, startSeen: P.startSeen, startGoneAt: P.startGoneAt, startFirstGoneAt: P.startFirstGoneAt, startBack: P.startBack,
      firstUsableAt: P.firstUsableAt, firstUsableRoute: P.firstUsableRoute, firstUsableDockOpacity: P.firstUsableDockOpacity,
      covers: P.covers, coversAfterUsable: P.coversAfterUsable, visibility: P.visibility, timeline: P.timeline,
      nav: nav ? { type: nav.type, domInteractive: Math.round(nav.domInteractive), domContentLoaded: Math.round(nav.domContentLoadedEventEnd), loadEventEnd: Math.round(nav.loadEventEnd) } : null,
      paint, lcp: P.lcp,
      rt: P.rt, rtDropped: P.rtDropped, rtBufferedAtInstall: P.rtBufferedAtInstall, rtUnsupported: P.rtUnsupported,
      endState: { dock: s.dock, boot: s.boot, start: s.start, hold: s.hold, spinner: s.spinner, ready: s.ready, vis: s.vis, route: route() },
      memory: mem ? { usedJSHeapSize: mem.usedJSHeapSize, totalJSHeapSize: mem.totalJSHeapSize } : null,
    };
  };
  const s0 = look();
  P.usableAtInstall = usable(s0);
  P.startUpAtInstall = s0.boot || s0.start;
  P.startSeen = P.startUpAtInstall;
  note(t0, 'install', s0);
  window.__roraLaunchProbe = P;
  raf = requestAnimationFrame(frame);
  return { installedAt: t0, timeOrigin: P.timeOrigin, visibility: P.visibilityAtInstall, ready: P.readyAtInstall, usable: P.usableAtInstall, startUp: P.startUpAtInstall, rtBuffered: P.rtBufferedAtInstall };
}
const probeSource = () => `(${pageProbe.toString()})(${JSON.stringify({ labels: DOCK_LABELS, untilMs: (OPT.usableTimeout + 10) * 1000 })})`;

// Forward to this pid's DevTools socket, find the app page, connect, install the probe, take a clock sample.
async function attach(pid, deadline, budget) {
  if (!(await forward(pid))) return { error: 'adb forward to the WebView DevTools socket failed' };
  const found = await findPage(deadline);
  if (found.error) return { error: `DevTools page did not appear within ${budget} (${found.error})` };
  const foundPc = now();
  let cdp;
  try { cdp = await connectCdp(found.page.webSocketDebuggerUrl, Math.max(1500, Math.min(5000, deadline - now()))); } catch (e) { return { error: `DevTools WebSocket did not open (${errText(e)})` }; }
  const inst = await cdp.evaluate(probeSource(), 5000);
  if (!inst.ok || !inst.value) { cdp.close(); return { error: `probe install failed (${inst.error || 'no result'})` }; }
  const sync = await clockSync(cdp);
  return { pid, cdp, install: inst.value, syncs: sync ? [sync] : [], foundPc, attachedPc: now() };
}

// ---------- network: Resource Timing, redacted the net-record.mjs way ----------
function redactPath(pathname) {
  let prev = '';
  return pathname.split('/').map((seg) => {
    let out = seg;
    if (!seg || /^\*\.[A-Za-z0-9]+$/.test(seg)) out = seg;
    else if (/^\d+$/.test(seg)) out = ':id';
    else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) out = ':uuid';
    else if (/^[0-9a-f]{16,}$/i.test(seg)) out = ':hex';
    else if (prev === 'resolve') out = ':name'; // /rora/main/profile/resolve/<username>
    else if (/^[A-Za-z0-9_-]{24,}$/.test(seg)) out = ':tok';
    else if (/[^A-Za-z0-9_.-]/.test(seg)) out = ':seg'; // percent-encoded or other characters (names)
    else if (/\d/.test(seg) && /[A-Za-z]/.test(seg) && seg.length >= 6 && !/\.[A-Za-z0-9]{1,8}$/.test(seg)) out = ':seg'; // letters and digits (a username)
    prev = seg.toLowerCase();
    return out;
  }).join('/');
}
function categorize(url, initiatorType) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const type = initiatorType === 'xmlhttprequest' ? 'xhr' : initiatorType || 'other';
  if (u.pathname.startsWith('/media/v1/o/')) return { host: 'media', key: `${type} media /media/v1/o/*` };
  const host = u.hostname === 'localhost' ? 'local' : u.hostname.startsWith('api.') ? 'api' : u.hostname.split('.').slice(-2).join('.');
  let path = u.pathname;
  if (host === 'local') path = path.replace(/\/[^/]+\.([A-Za-z0-9]{1,8})$/, '/*.$1'); // hashed bundle files, by extension
  return { host, key: `${type} ${host} ${redactPath(path)}` };
}
function networkWindow(probe, sync, navInLaunch, launchPerf) {
  const windowMs = OPT.window * 1000;
  const base = launchPerf !== null ? launchPerf : navInLaunch ? 0 : probe.installedAt;
  const lo = navInLaunch ? -Infinity : base;
  const hi = base + windowMs;
  const byCategory = {};
  const byHost = {};
  const byStatus = {};
  let total = 0;
  let beforeFirstUsable = 0;
  for (const [url, type, start, , status] of probe.rt) {
    if (!(start >= lo && start < hi)) continue;
    const c = categorize(url, type);
    if (!c) continue;
    total += 1;
    byCategory[c.key] = (byCategory[c.key] || 0) + 1;
    byHost[c.host] = (byHost[c.host] || 0) + 1;
    const sc = status >= 100 ? `${Math.floor(status / 100)}xx` : 'unknown';
    byStatus[sc] = (byStatus[sc] || 0) + 1;
    if (probe.firstUsableAt !== null && start < probe.firstUsableAt) beforeFirstUsable += 1;
  }
  return {
    windowSec: OPT.window, source: 'resource-timing', total, beforeFirstUsable: probe.firstUsableAt === null ? null : beforeFirstUsable,
    byHost, byStatus, byCategory: Object.fromEntries(Object.entries(byCategory).sort((a, b) => b[1] - a[1])),
    windowApproximate: !sync, bufferMayHaveDropped: navInLaunch && probe.rtBufferedAtInstall >= 250, dropped: probe.rtDropped, unsupported: probe.rtUnsupported,
  };
}

// ---------- per-sample derivation ----------
function derivePage(probe, sync, pcLaunch, mode, intentEpochMs) {
  const pcOf = (t) => (sync && Number.isFinite(t) ? sync.pcMid - (sync.pagePerf - t) : null);
  const intentPc = sync && Number.isFinite(intentEpochMs) ? sync.pcMid - (sync.pageEpoch - intentEpochMs) : null;
  const fromCmd = (t) => { const v = pcOf(t); return v === null ? null : Math.round(v - pcLaunch); };
  const fromIntent = (t) => { const v = pcOf(t); return v === null || intentPc === null ? null : Math.round(v - intentPc); };
  const navStart = fromCmd(0);
  const navInLaunch = navStart !== null ? navStart > -250 : mode === 'cold';
  const launchPerf = sync ? sync.pagePerf - (sync.pcMid - pcLaunch) : null;
  const navMs = (t) => (navInLaunch && Number.isFinite(t) ? Math.round(t) : null);
  const at = (t) => (Number.isFinite(t) ? { fromLaunchCmdMs: fromCmd(t), fromIntentMs: fromIntent(t), navMs: navMs(t) } : null);
  const u = probe.firstUsableAt;
  const firstUsable = u === null ? null : { ...at(u), upperBound: !!probe.usableAtInstall, route: probe.firstUsableRoute, dockOpacity: probe.firstUsableDockOpacity };
  let startScreen = null;
  if (navInLaunch || probe.startSeen) {
    const gone = probe.startGoneAt !== null ? probe.startGoneAt : probe.startSeen ? null : probe.installedAt;
    startScreen = { seen: probe.startSeen, upWhenProbeInstalled: probe.startUpAtInstall, goneUpperBound: !probe.startSeen, gone: gone === null ? null : at(gone),
      cameBack: probe.startBack, firstGap: probe.startBack ? at(probe.startFirstGoneAt) : null };
  }
  const visible = launchPerf === null ? null : probe.visibility.find(([t, v]) => v === 'visible' && t >= launchPerf - 5);
  const mapTimes = (obj) => Object.fromEntries(Object.entries(obj).map(([k, t]) => [k, at(t)]));
  const page = {
    navigationInThisLaunch: navInLaunch,
    navigationStart: navInLaunch ? { fromLaunchCmdMs: navStart, fromIntentMs: fromIntent(0) } : null,
    documentAgeAtLaunchMs: !navInLaunch && launchPerf !== null ? Math.round(launchPerf) : null,
    warmStartMark: probe.warmMark,
    clockSyncRttMs: sync ? Math.round(sync.rtt * 10) / 10 : null,
    probeInstalled: { ...at(probe.installedAt), visibility: probe.visibilityAtInstall, readyState: probe.readyAtInstall },
    firstUsable,
    startScreen,
    visibleFromLaunchCmdMs: visible ? fromCmd(visible[0]) : null,
    firstFrameFromLaunchCmdMs: navInLaunch ? null : fromCmd(probe.firstFrameAt),
    paint: navInLaunch ? { firstPaint: at(probe.paint['first-paint']), firstContentfulPaint: at(probe.paint['first-contentful-paint']), largestContentfulPaint: at(probe.lcp) } : null,
    navTiming: navInLaunch && probe.nav ? { type: probe.nav.type, domInteractiveMs: probe.nav.domInteractive, domContentLoadedMs: probe.nav.domContentLoaded, loadEventEndMs: probe.nav.loadEventEnd || null } : null,
    covers: mapTimes(probe.covers),
    coversAfterFirstUsable: mapTimes(probe.coversAfterUsable),
    frames: probe.frames,
    endState: probe.endState,
    timeline: probe.timeline.map(([t, source, state]) => [fromCmd(t), navMs(t), source, state]),
  };
  return { page, navInLaunch, launchPerf };
}
const describeEnd = (e) => [`dock ${e.dock}`, `readyState ${e.ready}`, e.vis, ...['boot', 'start', 'hold', 'spinner'].filter((k) => e[k]).map((k) => `${k} up`)].join(', ');

async function runSample(mode, index) {
  const s = {
    mode, index, startedUtc: new Date().toISOString(), launchUtc: null, ok: false, validForMode: false, failed: null, warnings: [],
    prep: {}, amStart: null, pid: null, devtools: null, page: null, native: null, network: null, heap: null, pssMB: null,
  };
  const fail = (why) => { if (s.failed) s.warnings.push(why); else s.failed = why; };
  let pre = null;
  let att = null;
  try {
    s.prep.screen = await ensureAwake();
    if (s.prep.screen.wokeUp) s.warnings.push(`the screen was ${s.prep.screen.wakefulness}; woken with KEYCODE_WAKEUP`);
    if (mode === 'cold') {
      await home();
      await sleep(COLD_HOME_WAIT_MS);
      let gone = (await pidof()).length === 0;
      let attempts = 0;
      while (!gone && attempts < 3) {
        attempts += 1;
        await shell(['am', 'kill', PKG], 10000);
        const until = now() + 2500;
        while (now() < until) {
          if (!(await pidof()).length) { gone = true; break; }
          await sleep(250);
        }
        if (!gone) await sleep(700);
      }
      s.prep.killAttempts = attempts;
      s.prep.processGone = gone;
      if (!gone) { fail('the app process survived am kill three times (still in front, or perceptible?); not force-stopping by design'); return s; }
    } else {
      if (!(await pidof()).length) {
        s.prep.primed = true;
        console.log(`[warm ${index}] the app was not running: launching it once, unmeasured, so there is a process to return to`);
        await amStart();
        await sleep(Math.max(10000, OPT.settle * 1000));
      }
      await home();
      await sleep(WARM_HOME_WAIT_MS);
      const pids = await pidof();
      if (!pids.length) { fail('the app process was not alive in the background after HOME; nothing warm to launch'); return s; }
      s.prep.pidBefore = pids[0];
      const a = await attach(pids[0], now() + PRE_ATTACH_MS, `${PRE_ATTACH_MS / 1000} s before the launch`);
      if (a.error) s.warnings.push(`no DevTools before the launch (${a.error}); attaching after it instead`);
      else pre = a;
    }

    const pcLaunch = now();
    s.launchUtc = new Date().toISOString();
    const am = await amStart();
    s.amStart = { ...parseAmStart(am.out), adbMs: am.ms, timedOut: am.timedOut };
    const amOk = !am.timedOut && (s.amStart.status === 'ok' || s.amStart.totalTimeMs !== null);
    if (am.timedOut) fail(`am start -W did not return within ${AM_START_TIMEOUT_MS / 1000} s`);
    else if (!amOk) fail(`am start -W failed (${s.amStart.error || `status ${s.amStart.status || 'missing'}`})`);
    const state = s.amStart.launchState;
    let valid = amOk && (mode === 'cold' ? state === 'COLD' : state === 'HOT' || state === 'WARM');
    if (amOk && !valid) s.warnings.push(`not counted: LaunchState ${state || 'missing'} is not a ${mode} launch`);
    if (valid && pre && pre.install.visibility === 'visible') { valid = false; s.warnings.push('not counted: the page was already visible before the launch (HOME did not take effect)'); }
    s.validForMode = valid;

    const deadline = pcLaunch + OPT.devtoolsTimeout * 1000;
    if (pre && amOk) {
      const chk = await pre.cdp.evaluate('[performance.timeOrigin, !!window.__roraLaunchProbe]', 4000);
      if (chk.ok && Array.isArray(chk.value) && chk.value[0] === pre.install.timeOrigin && chk.value[1]) att = pre;
      else s.warnings.push('the page attached before the launch did not survive it (new process, WebView or document); attaching again');
    }
    if (!att && amOk) {
      const pid = await waitForPid(deadline);
      if (!pid) fail(`the app process was not found within ${OPT.devtoolsTimeout} s of the launch`);
      else {
        const a = await attach(pid, deadline, `${OPT.devtoolsTimeout} s of the launch`);
        if (a.error) fail(a.error);
        else att = a;
      }
    }
    s.pid = att ? att.pid : (await pidof())[0] ?? null;

    let probe = null;
    let sync = null;
    if (att) {
      s.devtools = { attachedBeforeLaunch: att === pre, pageFoundFromLaunchCmdMs: Math.round(att.foundPc - pcLaunch), probeInstalledFromLaunchCmdMs: Math.round(att.attachedPc - pcLaunch) };
      await sleepUntil(pcLaunch + OPT.window * 1000 + RT_GRACE_MS);
      const usableBy = pcLaunch + OPT.usableTimeout * 1000;
      while (now() < usableBy) {
        const r = await att.cdp.evaluate(POLL_EXPR, 3000);
        if (!r.ok || r.value !== null) break; // found, or the probe is gone
        await sleep(500);
      }
      const late = await clockSync(att.cdp);
      if (late) att.syncs.push(late);
      const col = await att.cdp.evaluate(COLLECT_EXPR, 10000);
      s.heap = await heapMetrics(att.cdp);
      att.cdp.close();
      if (col.ok && col.value) probe = col.value;
      else fail(`the in-page probe could not be read (${col.ok ? 'it was gone: the page loaded a new document during the sample' : col.error})`);
      if (!s.heap && probe && probe.memory) s.heap = { source: 'performance.memory', jsHeapUsedMB: bytesToMB(probe.memory.usedJSHeapSize), jsHeapTotalMB: bytesToMB(probe.memory.totalJSHeapSize) };
      sync = probe ? bestSync(att.syncs, probe.timeOrigin) : null;
    }

    if (amOk) {
      const log = await launchLog(s.pid);
      if (!log) s.warnings.push('no ActivityTaskManager START line for this launch in logcat');
      else {
        const anySync = sync || (att ? [...att.syncs].sort((a, b) => a.rtt - b.rtt)[0] : null) || null;
        const intentPc = anySync ? anySync.pcMid - (anySync.pageEpoch - log.intentEpochMs) : null;
        s.native = { ...log, intentFromLaunchCmdMs: intentPc === null ? null : Math.round(intentPc - pcLaunch) };
      }
    }
    if (probe) {
      const d = derivePage(probe, sync, pcLaunch, mode, s.native ? s.native.intentEpochMs : null);
      s.page = d.page;
      s.network = networkWindow(probe, sync, d.navInLaunch, d.launchPerf);
      if (!sync) s.warnings.push('no clock sample for this document: times from the launch command are missing and the network window is approximate');
      if (!s.page.firstUsable) fail(`first usable content not seen within ${OPT.usableTimeout} s of the launch (${describeEnd(probe.endState)})`);
      else if (s.page.firstUsable.upperBound) s.warnings.push('the dock was already up when the probe was installed: first usable is an upper bound, not counted');
    }
    if (amOk) {
      const mem = await appMemory();
      s.pssMB = mem ? mem.totalPssMB : null;
    }
  } catch (e) {
    fail(`internal error: ${errText(e)}`);
  } finally {
    for (const a of new Set([pre, att])) {
      if (a && a.cdp && a.cdp.isOpen()) { await a.cdp.evaluate(STOP_EXPR, 2000); a.cdp.close(); }
    }
  }
  return s;
}

// ---------- summary ----------
const exact = (o, k) => (o && !o.upperBound ? o[k] : null);
function summaryMetrics() {
  return [
    { key: 'amTotalTimeMs', label: 'am start TotalTime (ms)', get: (s) => s.amStart && s.amStart.totalTimeMs },
    { key: 'amWaitTimeMs', label: 'am start WaitTime (ms)', get: (s) => s.amStart && s.amStart.waitTimeMs },
    { key: 'firstUsableFromLaunchCmdMs', label: 'first usable, from launch command (ms)', get: (s) => exact(s.page && s.page.firstUsable, 'fromLaunchCmdMs') },
    { key: 'firstUsableNavMs', label: 'first usable, from navigation start (ms)', get: (s) => exact(s.page && s.page.firstUsable, 'navMs') },
    { key: 'startScreenGoneFromLaunchCmdMs', label: 'start screen gone, from launch cmd (ms)', get: (s) => { const g = s.page && s.page.startScreen; return g && !g.goneUpperBound && g.gone ? g.gone.fromLaunchCmdMs : null; } },
    { key: 'webStartScreenDrawnMs', label: 'web start screen drawn, logcat (ms)', get: (s) => s.native && s.native.webStartScreenDrawnMs },
    { key: 'requestsInWindow', label: `requests in the first ${OPT.window} s`, get: (s) => s.network && s.network.total },
    { key: 'jsHeapUsedMB', label: 'JS heap used (MB)', get: (s) => s.heap && s.heap.jsHeapUsedMB, decimals: 1 },
    { key: 'pssMB', label: 'app PSS after the sample (MB)', get: (s) => s.pssMB, decimals: 1 },
  ];
}
function summarize(samples) {
  const out = {};
  for (const mode of ['cold', 'warm']) {
    const all = samples.filter((s) => s.mode === mode);
    if (!all.length) continue;
    const valid = all.filter((s) => s.validForMode);
    const launchStates = {};
    for (const s of all) { const k = (s.amStart && s.amStart.launchState) || 'none'; launchStates[k] = (launchStates[k] || 0) + 1; }
    const metrics = {};
    for (const m of summaryMetrics()) {
      const v = valid.map((s) => m.get(s)).filter((x) => Number.isFinite(x));
      const r = (x) => (x === null ? null : m.decimals ? Math.round(x * 10) / 10 : Math.round(x));
      metrics[m.key] = { median: r(median(v)), p90: r(pct(v, 0.9)), min: r(v.length ? Math.min(...v) : null), max: r(v.length ? Math.max(...v) : null), n: v.length };
    }
    out[mode] = { run: all.length, counted: valid.length, ok: all.filter((s) => s.ok).length, failed: all.filter((s) => s.failed).length, launchStates, metrics };
  }
  return out;
}
function sampleLine(s) {
  const a = s.amStart || {};
  const p = s.page || {};
  const parts = [`[${s.mode} ${s.index}/${OPT[s.mode]}] ${a.launchState || '-'}`, `TotalTime ${a.totalTimeMs ?? '-'} WaitTime ${a.waitTimeMs ?? '-'} ms`];
  const u = p.firstUsable;
  if (u) parts.push(`usable +${u.fromLaunchCmdMs ?? '?'} ms${u.navMs !== null ? ` (nav ${u.navMs})` : ''}${u.upperBound ? ' upper bound' : ''}`);
  const g = p.startScreen;
  if (g && g.gone && g.gone.fromLaunchCmdMs !== null) parts.push(`start screen gone +${g.gone.fromLaunchCmdMs} ms${g.goneUpperBound ? ' upper bound' : ''}`);
  if (s.native && s.native.webStartScreenDrawnMs !== null) parts.push(`web start screen drawn ${s.native.webStartScreenDrawnMs} ms (log)`);
  if (s.network) parts.push(`${s.network.total} requests/${OPT.window} s`);
  if (s.heap) parts.push(`heap ${s.heap.jsHeapUsedMB} MB`);
  if (s.pssMB !== null) parts.push(`PSS ${s.pssMB} MB`);
  let line = parts.join(' | ');
  if (s.failed) line += ` | FAILED: ${s.failed}`;
  else if (!s.validForMode) line += ' | not counted (see warnings)';
  return line;
}
function printTable(result) {
  const sum = result.summary || {};
  const modes = ['cold', 'warm'].filter((m) => sum[m]);
  if (!modes.length) return;
  const cell = (v, d) => (v === null || v === undefined ? '-' : d ? v.toFixed(1) : String(v));
  const W = 42;
  console.log('');
  console.log('metric'.padEnd(W) + modes.map((m) => `${`${m} median`.padStart(13)}${`${m} p90`.padStart(10)}${'n'.padStart(4)}`).join('  '));
  for (const m of summaryMetrics()) {
    console.log(m.label.padEnd(W) + modes.map((mode) => {
      const st = sum[mode].metrics[m.key];
      return `${cell(st.median, m.decimals).padStart(13)}${cell(st.p90, m.decimals).padStart(10)}${String(st.n).padStart(4)}`;
    }).join('  '));
  }
  for (const mode of modes) {
    const x = sum[mode];
    console.log(`${mode}: ${x.counted}/${x.run} counted, ${x.failed} failed; LaunchState ${Object.entries(x.launchStates).map(([k, n]) => `${k} x${n}`).join(', ')}`);
  }
  for (const s of result.samples.filter((x) => x.failed)) console.log(`  ${s.mode} #${s.index} failed: ${s.failed}`);
}

// ---------- run ----------
function restoreStayonSync() {
  if (!stayonSet || stayonRestored) return;
  stayonRestored = true;
  try { execFileSync(OPT.adb, [...serialArgs(), 'shell', 'svc', 'power', 'stayon', 'false'], { timeout: 10000, windowsHide: true, stdio: 'ignore' }); } catch {
    console.error('Could not restore stay-awake; run: adb shell svc power stayon false');
  }
}
async function run(result, save) {
  const version = await adb(['version'], 20000);
  if (version.code !== 0) { result.error = `adb did not run (${OPT.adb})`; console.error(result.error); return 2; }
  const devices = await adb(['devices'], 20000);
  const ready = devices.out.replace(/\r/g, '').split('\n').filter((l) => l.includes('\t')).map((l) => l.split('\t').map((x) => x.trim())).filter(([, st]) => st === 'device').map(([sn]) => sn);
  const wanted = OPT.serial || process.env.ANDROID_SERIAL || '';
  if (wanted ? !ready.includes(wanted) : ready.length !== 1) {
    result.error = !ready.length ? 'No device. Check the cable (data-capable), USB debugging, and the RSA prompt on the phone.'
      : wanted ? 'The requested device is not connected and authorised.' : 'More than one device is connected: pass --serial.';
    console.error(result.error);
    return 2;
  }
  const installed = await shell(['pm', 'path', PKG], 15000);
  if (!/^package:/m.test(installed.out)) { result.error = `${PKG} is not installed on the phone`; console.error(result.error); return 2; }
  [result.device, result.app] = await Promise.all([deviceInfo(), appInfo()]);
  result.device.serialTail = (wanted || ready[0]).slice(-4);
  result.context.before = await deviceContext();
  const d = result.device;
  const app = result.app;
  const c = result.context.before;
  console.log(`Rora launch samples: ${OPT.cold} cold + ${OPT.warm} warm, settle ${OPT.settle} s, window ${OPT.window} s, ${OPT.launcher ? 'launcher-style intent' : 'plain am start -W -n'}${OPT.stayon ? ', stayon usb' : ''}`);
  console.log(`device ${d.model || '?'} (Android ${d.android || '?'}, SDK ${d.sdk || '?'}), WebView ${d.webView || '?'}; app ${app.versionName || '?'} (${app.versionCode ?? '?'})${app.debuggable ? ', debuggable' : ''}`);
  console.log(`battery ${c.battery.levelPct ?? '?'}% ${c.battery.temperatureC ?? '?'} C, thermal ${c.thermal ? `${c.thermal.status} (${c.thermal.name})` : '?'}, available memory ${c.memory.availableMB ?? '?'} MB`);
  console.log(`JSON: ${result.outPath}`);
  if (app.debuggable === false) console.log('warning: this build is not debuggable, so WebView DevTools is off; every sample will fail its in-app part (am start numbers are still kept)');
  if (OPT.stayon) {
    stayonSet = true; // from here on the end of the run always sets it back
    const r = await shell(['svc', 'power', 'stayon', 'usb'], 10000);
    result.stayon = { requested: true, applied: r.code === 0, settingBefore: d.stayOnWhilePluggedIn, restored: false };
    if (r.code !== 0) console.error('could not apply svc power stayon usb; continuing');
    if (d.stayOnWhilePluggedIn && d.stayOnWhilePluggedIn !== '0') console.log(`note: stay_on_while_plugged_in was ${d.stayOnWhilePluggedIn} before the run; it is set to false at the end, as specified`);
  } else if (d.screenOffTimeoutMs && d.screenOffTimeoutMs < (OPT.window + OPT.settle + 15) * 1000) {
    console.log(`note: the screen turns off after ${Math.round(d.screenOffTimeoutMs / 1000)} s without input; pass --stayon if samples fail with the screen off`);
  }
  save();

  const plan = [...Array(OPT.cold).fill('cold'), ...Array(OPT.warm).fill('warm')];
  const count = { cold: 0, warm: 0 };
  for (let i = 0; i < plan.length && !aborted; i += 1) {
    const mode = plan[i];
    count[mode] += 1;
    const s = await runSample(mode, count[mode]);
    s.ok = !s.failed && s.validForMode;
    result.samples.push(s);
    console.log(sampleLine(s));
    save();
    if (i < plan.length - 1 && !aborted) await pause(OPT.settle * 1000);
  }
  result.context.after = await deviceContext();
  result.context.after.appMemory = await appMemory(); // dumpsys meminfo summary for the package after the run
  return 0;
}
async function main() {
  try { OPT = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`${errText(e)}\n\n${HELP}`); return 2; }
  if (OPT.help) { console.log(HELP); return 0; }
  if (typeof WebSocket !== 'function' || typeof fetch !== 'function') { console.error('Needs Node 22 or newer (global fetch and WebSocket).'); return 2; }
  const stamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z').replace(/[-:]/g, '');
  const outPath = join(dirname(fileURLToPath(import.meta.url)), `launch-samples-${stamp}.json`);
  const result = {
    tool: 'launch-samples.mjs', startedUtc: new Date().toISOString(), finishedUtc: null, aborted: false, error: null, outPath,
    config: { cold: OPT.cold, warm: OPT.warm, settleSec: OPT.settle, windowSec: OPT.window, usableTimeoutSec: OPT.usableTimeout, devtoolsTimeoutSec: OPT.devtoolsTimeout,
      launcherStyleIntent: OPT.launcher, stayon: OPT.stayon, port: OPT.port, package: PKG, activity: COMPONENT, dockLabels: DOCK_LABELS },
    method: METHOD, device: null, app: null, stayon: null, context: {}, samples: [], summary: null,
  };
  const save = () => { try { writeFileSync(outPath, `${JSON.stringify(result, null, 1)}\n`); } catch (e) { console.error(`could not write ${outPath}: ${errText(e)}`); } };
  process.on('SIGINT', () => {
    if (!aborted) { aborted = true; abortCtl.abort(); console.log('\nStopping after the current sample (Ctrl+C again to quit at once)...'); return; }
    restoreStayonSync();
    process.exit(130);
  });
  process.on('exit', restoreStayonSync);
  let code = 0;
  try {
    code = await run(result, save);
  } catch (e) {
    result.error = `internal error: ${errText(e)}`;
    console.error(result.error);
    code = 1;
  } finally {
    if (stayonSet && !stayonRestored) {
      const r = await shell(['svc', 'power', 'stayon', 'false'], 10000);
      stayonRestored = r.code === 0;
      if (!stayonRestored) console.error('svc power stayon false failed; retrying once on exit');
    }
    if (result.stayon) result.stayon.restored = stayonRestored;
    result.finishedUtc = new Date().toISOString();
    result.aborted = aborted;
    result.summary = summarize(result.samples);
    save();
    printTable(result);
    console.log(`\nJSON: ${outPath}`);
  }
  return code;
}

process.exit(await main());
