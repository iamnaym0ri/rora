// Pixel comparison of the same app screen across two builds (PRIVATE: the screenshots show the owner's
// conversation; they stay in scratchpad/private and are deleted by `--compare`, which prints only counts).
// Usage: node screen-compare.mjs capture <name> [thread|list]   |   node screen-compare.mjs compare <a> <b>
import { execFileSync } from 'node:child_process';
import { unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [mode, a, b] = process.argv.slice(2);
if (mode === 'capture') {
  const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const list = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => { ws.onopen = resolve; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const evaluate = (expression) => new Promise((r) => { const n = ++id; pending.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
  // The DM thread, scrolled to its newest message; no row selected; keyboard down.
  await evaluate(`(() => { history.pushState({}, '', '/main/messages'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2500);
  if ((b || 'thread') === 'thread') {
    await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => x.querySelector('.main-thread-profile-link')); if (r) (r.querySelector('.main-thread-row-body p') || r).click(); })()`);
    await sleep(3500);
    await evaluate(`(() => { document.activeElement?.blur?.(); const s = [...document.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.querySelector('.main-chat-row')); if (s) s.scrollTop = s.scrollHeight; })()`);
  }
  await sleep(2500);
  ws.close();
  adb('shell', 'screencap', '-p', '/sdcard/rora-cmp.png');
  adb('pull', '/sdcard/rora-cmp.png', `${SP}/private/${a}.png`);
  adb('shell', 'rm', '-f', '/sdcard/rora-cmp.png');
  adb('forward', '--remove', 'tcp:9222');
  console.log(JSON.stringify({ captured: a }));
} else if (mode === 'compare') {
  const sharp = createRequire(import.meta.url)('C:/Users/Joshua/projects/rora-android-testing/backend-logic/node_modules/sharp');
  const load = async (n) => sharp(`${SP}/private/${n}.png`).raw().toBuffer({ resolveWithObject: true });
  const x = await load(a), y = await load(b);
  const { width, height, channels } = x.info;
  // The status bar (clock, battery) changes between captures: compare below it.
  const top = Math.round(height * 0.045);
  let differing = 0, total = 0, maxDelta = 0;
  const rowsDiff = new Map();
  for (let row = top; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const i = (row * width + col) * channels;
      const d = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2]));
      total++;
      if (d > 8) { differing++; rowsDiff.set(row, (rowsDiff.get(row) || 0) + 1); }
      if (d > maxDelta) maxDelta = d;
    }
  }
  const bands = []; let start = null, prev = null;
  for (const row of [...rowsDiff.keys()].sort((p, q) => p - q)) { if (start === null) start = row; else if (row !== prev + 1) { bands.push([start, prev]); start = row; } prev = row; }
  if (start !== null) bands.push([start, prev]);
  for (const n of [a, b]) { try { unlinkSync(`${SP}/private/${n}.png`); } catch { /* gone */ } }
  console.log(JSON.stringify({ size: `${width}x${height}`, comparedFromRow: top, differingPixels: differing, of: total, maxChannelDelta: maxDelta, differingRowBands: bands.slice(0, 12), screenshotsDeleted: true }));
}
