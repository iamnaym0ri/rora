// Round 2 A4: does Android's "Remove animations" (the three animation scales at 0) reach the WebView as
// prefers-reduced-motion after a full process restart (am kill, not force-stop)? Originals restored in all cases.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const q = (...a) => { try { return execFileSync(ADB, a, { encoding: 'utf8' }); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEYS = ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale'];
const orig = Object.fromEntries(KEYS.map((k) => [k, q('shell', 'settings', 'get', 'global', k).trim()]));
async function reading() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const pid = q('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      if (pid) {
        q('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          const ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          const value = await new Promise((res) => { ws.onmessage = (ev) => res(JSON.parse(ev.data).result?.result?.value); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: `matchMedia('(prefers-reduced-motion: reduce)').matches` } })); });
          ws.close();
          return { pid, prefersReducedMotion: value };
        }
      }
    } catch { /* not ready */ }
    await sleep(700);
  }
  return null;
}
async function restart() {
  q('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(1200);
  q('shell', 'am', 'kill', 'com.rorasocial.app'); await sleep(1200);
  q('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(6000);
}
const out = { originals: orig };
try {
  for (const k of KEYS) q('shell', 'settings', 'put', 'global', k, '0');
  await sleep(1500);
  await restart();
  out.animationsOffAfterRestart = await reading();
} finally {
  for (const k of KEYS) { if (!orig[k] || orig[k] === 'null') q('shell', 'settings', 'delete', 'global', k); else q('shell', 'settings', 'put', 'global', k, orig[k]); }
  await sleep(1500);
  out.restored = Object.fromEntries(KEYS.map((k) => [k, q('shell', 'settings', 'get', 'global', k).trim()]));
  await restart();
  out.afterRestoreRestart = await reading();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
