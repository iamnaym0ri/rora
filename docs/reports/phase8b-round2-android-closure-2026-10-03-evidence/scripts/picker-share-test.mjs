// Round 2 A4 media/share, isolated (no owner), on the A16. Opens and CANCELS only: nothing is picked, sent or shared.
//  1. Composer "Attach image or file" -> the system picker opens (recorded by package/activity only) -> Back -> Rora
//     is in front, the composer has no attachment and shows no note.
//  2. A Feed post's "Share post" -> Rora's share sheet -> "Share with another app" -> Android's share sheet opens
//     (package/activity only; its link is built from the website origin) -> Back -> Rora is in front -> the sheet
//     closes with Back.
// The camera is not opened: Rora has never asked for camera permission on this phone, and asking would change it.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const q = (...a) => { try { return adb(...a); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, id = 0; const pending = new Map();
async function attach() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const pid = q('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          if (ws) { try { ws.close(); } catch { /* gone */ } }
          ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
          return true;
        }
      }
    } catch { /* not ready */ }
    await sleep(600);
  }
  return false;
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); r({}); }, 8000); pending.set(n, (m) => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
// In-app navigation only (the dock), so the router keeps its history index and Back means what it means to a person.
const DOCK = { '/main/messages': /messages/i, '/main/feed': /feed/i };
const go = (path) => evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => ${DOCK[path]}.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return Boolean(b); })()`);
const focus = () => { const line = q('shell', 'dumpsys', 'window').split('\n').find((l) => /mCurrentFocus=/.test(l)) || ''; const m = line.match(/ ([a-zA-Z0-9_.]+)\/([a-zA-Z0-9_.$]+)\}/); return m ? `${m[1]}/${m[2].replace(m[1], '')}` : line.trim().slice(0, 80); };
const composer = () => evaluate(`JSON.stringify({ attachments: document.querySelectorAll('.main-chat-compose [class*=attach-chip], .main-chat-compose [class*=file-chip], .main-chat-compose [class*=compose-file]').length, note: Boolean(document.querySelector('.main-chat-compose-note')?.textContent.trim()), composer: Boolean(document.querySelector('.main-chat-compose textarea')) })`);
const out = {};
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  // 1. The attach picker, cancelled.
  await go('/main/messages'); await sleep(2000);
  await evaluate(`(() => { const r = [...document.querySelectorAll('.main-thread-row')].find((x) => /missMakim4|iamnaym0ri/i.test(x.innerText)); (r?.querySelector('.main-thread-row-body') || r)?.click(); return Boolean(r); })()`);
  await sleep(2500);
  out.attach = { before: JSON.parse(await composer() || '{}') };
  // Rora's own "Choose attachment" panel comes first (Take photo / Choose photos or videos / Choose files).
  const openPanel = async () => {
    await evaluate(`(() => { const b = [...document.querySelectorAll('[aria-label="Attach image or file"]')].find((x) => x.checkVisibility()); b?.click(); return Boolean(b); })()`);
    await sleep(1200);
    return evaluate(`JSON.stringify({ panel: Boolean([...document.querySelectorAll('[role=dialog][aria-label="Choose attachment"]')].find((x) => x.checkVisibility())), options: [...document.querySelectorAll('.rora-device-option-copy strong')].filter((x) => x.checkVisibility()).map((x) => x.textContent.trim()) })`);
  };
  // A real touch: a file chooser opens only with user activation, which a DevTools click does not carry.
  const choose = async (label) => {
    const at = JSON.parse(await evaluate(`(() => { const o = [...document.querySelectorAll('.rora-device-option-copy strong')].find((x) => x.checkVisibility() && x.textContent.trim() === ${JSON.stringify(label)}); if (!o) return 'null'; const r = (o.closest('button, [role=button]') || o).getBoundingClientRect(); return JSON.stringify({ x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }); })()`) || 'null');
    if (!at) return false;
    adb('shell', 'input', 'tap', String(at.x), String(at.y));
    return true;
  };
  const panelOpen = () => evaluate(`Boolean([...document.querySelectorAll('[role=dialog][aria-label="Choose attachment"]')].find((x) => x.checkVisibility()))`);
  out.attach.panel = JSON.parse(await openPanel() || '{}');
  q('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1500);
  out.attach.panelAfterBack = await panelOpen();
  out.attach.focusAfterPanelBack = focus();
  for (const label of ['Choose photos or videos', 'Choose files']) {
    const row = { label, panel: JSON.parse(await openPanel() || '{}').panel, chosen: await choose(label) };
    await sleep(3500);
    row.pickerInFront = focus();
    for (let i = 0; i < 3 && !focus().startsWith('com.rorasocial.app'); i += 1) { q('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1800); }
    row.inFrontAfterBack = focus();
    await attach();
    row.panelStillOpen = await panelOpen();
    if (row.panelStillOpen) { q('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1200); row.panelAfterBack = await panelOpen(); }
    row.composer = JSON.parse(await composer() || '{}');
    out.attach[label === 'Choose files' ? 'files' : 'photos'] = row;
  }
  out.attach.after = JSON.parse(await composer() || '{}');
  // 2. The share sheet, and Android's share sheet from it, dismissed.
  await go('/main/feed'); await sleep(2500);
  out.share = { clicked: await evaluate(`(() => { const b = [...document.querySelectorAll('[aria-label="Share post"]')].find((x) => x.checkVisibility()); b?.scrollIntoView({ block: 'center' }); b?.click(); return Boolean(b); })()`) };
  await sleep(1800);
  out.share.roraSheetOpen = await evaluate(`Boolean([...document.querySelectorAll('.main-share-sheet-copy-btn')].find((x) => x.checkVisibility()))`);
  out.share.nativeButton = await evaluate(`(() => { const b = [...document.querySelectorAll('.main-share-sheet-copy-btn')].find((x) => x.checkVisibility() && /share with another app/i.test(x.textContent)); if (!b) return 'not shown'; if (b.disabled) return 'disabled'; b.click(); return 'clicked'; })()`);
  await sleep(3000);
  out.share.inFront = focus();
  for (let i = 0; i < 3 && !focus().startsWith('com.rorasocial.app'); i += 1) { q('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1800); }
  out.share.inFrontAfterBack = focus();
  await attach();
  out.share.roraSheetStillOpen = await evaluate(`Boolean([...document.querySelectorAll('.main-share-sheet-copy-btn')].find((x) => x.checkVisibility()))`);
  q('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1500);
  out.share.roraSheetAfterBack = await evaluate(`Boolean([...document.querySelectorAll('.main-share-sheet-copy-btn')].find((x) => x.checkVisibility()))`);
  out.share.route = await evaluate('location.pathname');
  out.errorNotices = await evaluate(`[...document.querySelectorAll('[role=alert], [role=status]')].filter((e) => e.checkVisibility() && e.textContent.trim()).length`);
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
