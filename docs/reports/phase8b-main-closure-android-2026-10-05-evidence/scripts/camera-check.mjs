// Main closure J2 on the A16: the camera permission through Rora's own attachment chooser in a DM composer.
//   Take photo → Android asks → Don't allow → Rora says so in place and offers phone settings
//   Take photo → Android asks again → Only this time → the camera opens → Back cancels → the chooser closes
// Afterwards Rora's CAMERA permission is put back exactly as found (revoked, user flags cleared = never asked).
// Buttons in Android's own dialogs are found through the UI tree (uiautomator), by their text; no screenshots.
// Nothing is sent: the composer's attachment is never added (the capture is cancelled).
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const quiet = (...args) => { try { return adb(...args); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString(), steps: [] };
const perm = () => (adb('shell', 'dumpsys', 'package', PKG).match(/android\.permission\.CAMERA: granted=\w+, flags=\[[^\]]*\]/) || ['none'])[0];
const front = () => (adb('shell', 'dumpsys', 'activity', 'activities').match(/topResumedActivity=ActivityRecord\{[^ ]+ [^ ]+ ([^ }]+)/) || [])[1] || 'unknown';
function uiButtons() {
  quiet('shell', 'uiautomator', 'dump', '/sdcard/rora-ui.xml');
  const xml = quiet('shell', 'cat', '/sdcard/rora-ui.xml');
  quiet('shell', 'rm', '/sdcard/rora-ui.xml');
  const nodes = [...xml.matchAll(/<node [^>]*text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].map((m) => ({ text: m[1], x: Math.round((+m[2] + +m[4]) / 2), y: Math.round((+m[3] + +m[5]) / 2) }));
  return nodes.filter((n) => n.text);
}
async function tapText(re) {
  for (let i = 0; i < 6; i += 1) {
    const hit = uiButtons().find((n) => re.test(n.text));
    if (hit) { adb('shell', 'input', 'tap', String(hit.x), String(hit.y)); return hit.text; }
    await sleep(700);
  }
  return null;
}
let ws, id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const chooser = async () => JSON.parse(await evaluate(`JSON.stringify((() => { const d = document.querySelector('[aria-label="Choose attachment"]'); if (!d) return { open: false }; return { open: true, status: d.querySelector('[role="status"]')?.textContent?.trim() || null, options: [...d.querySelectorAll('.rora-device-options button, .rora-device-options [role="button"]')].map((b) => b.textContent.trim().split('\\n')[0]).slice(0, 5) }; })())`) || '{}');
const record = async (label, extra = {}) => { const s = { label, at: new Date().toISOString().slice(11, 23) + 'Z', front: front(), chooser: await chooser(), ...extra }; out.steps.push(s); console.log(JSON.stringify(s)); return s; };

try {
  out.permissionBefore = perm();
  const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await evaluate(`(() => { history.pushState({}, '', '/main/messages'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  await sleep(3500);
  const opened = await evaluate(`(() => { const b = document.querySelector('.main-chat-attach-btn[aria-label="Attach image or file"]'); if (!b) return 'no attach button'; b.click(); return 'attach tapped'; })()`);
  await sleep(1200);
  await record('chooser opened', { opened });
  await evaluate(`(() => { const b = [...document.querySelectorAll('[aria-label="Choose attachment"] button')].find((x) => /Take photo/.test(x.textContent)); if (b) b.click(); return Boolean(b); })()`);
  await sleep(1800);
  const prompt1 = uiButtons().map((n) => n.text).filter((t) => /allow|time|while/i.test(t));
  out.prompt1 = prompt1;
  out.deny = await tapText(/^Don.t allow$/i);
  await sleep(1800);
  await record('after Don\'t allow', { permission: perm() });
  await evaluate(`(() => { const b = [...document.querySelectorAll('[aria-label="Choose attachment"] button')].find((x) => /Take photo/.test(x.textContent)); if (b) b.click(); return Boolean(b); })()`);
  await sleep(1800);
  out.prompt2 = uiButtons().map((n) => n.text).filter((t) => /allow|time|while/i.test(t));
  out.allowOnce = await tapText(/^Only this time$/i);
  await sleep(3500);
  await record('after Only this time', { permission: perm() });
  adb('shell', 'input', 'keyevent', '4'); // leave the camera without a picture
  await sleep(3000);
  await record('after Back from the camera');
  // Close the chooser if it is still open, and leave the composer empty.
  await evaluate(`(() => { const c = document.querySelector('.rora-device-cancel'); if (c) c.click(); return true; })()`);
  out.composerFiles = await evaluate(`document.querySelectorAll('.main-chat-attachment-chip, .main-chat-compose [class*="attachment-preview"]').length`);
} catch (error) { out.error = String(error?.message || error); }
finally {
  quiet('shell', 'pm', 'revoke', PKG, 'android.permission.CAMERA');
  quiet('shell', 'pm', 'clear-permission-flags', PKG, 'android.permission.CAMERA', 'user-set', 'user-fixed', 'one-time');
  out.permissionAfter = perm();
  out.frontAtEnd = front();
  out.ended = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ before: out.permissionBefore, prompt1: out.prompt1, deny: out.deny, prompt2: out.prompt2, allowOnce: out.allowOnce, after: out.permissionAfter, front: out.frontAtEnd, composerFiles: out.composerFiles, error: out.error || null }));
  try { ws?.close(); } catch { /* closed */ }
}
