// W-M M2, file chooser part, on the A16 (conversation 2 open): "Choose files" by a real tap opens Android's chooser;
// Back cancels (nothing attached); again, the synthetic rora-wm1-test.txt (Download) is chosen: one file attached,
// then removed (not sent). Only the test file's entry and the chooser's own controls are logged.
// Usage: node wm-files.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';
import * as ui from './ui.mjs';

const OUT = process.argv[2];
const FILE = 'rora-wm1-test.txt';
const out = { started: new Date().toISOString(), steps: [] };
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
let s = await attach({ start: false });
const ev = (e) => s.eval(e);
const fresh = async () => { try { s.close(); } catch { /* */ } s = await attach({ start: false }); };
const composer = async () => JSON.parse(await ev(`JSON.stringify({ route: location.pathname, files: [...document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]')].map((b) => b.getAttribute('aria-label')), note: document.querySelector('.main-chat-compose-note')?.textContent || null })`));
const openChooser = async () => {
  if (!(await ev(`Boolean(document.querySelector('.rora-device-panel'))`))) { await ev(`document.querySelector('button[aria-label="Attach image or file"]')?.click()`); await sleep(1200); }
  const pt = JSON.parse(await ev(`JSON.stringify((() => { const b = [...document.querySelectorAll('.rora-device-option')].find((x) => /Choose files/.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
  if (!pt) throw new Error('no Choose files option');
  adb('shell', 'input', 'tap', String(pt.x), String(pt.y));
  await sleep(3500);
  return ui.top();
};
try {
  log('chooser opened', { top: await openChooser(), packages: ui.packages() });
  ui.key(4); await sleep(2500);
  await fresh();
  log('after Back in the chooser', { top: ui.top(), app: await composer() });
  log('chooser opened again', { top: await openChooser() });
  let hit = await ui.waitFor((n) => (n.text || '') === FILE, 3000);
  if (!hit.length) {
    // Open the side menu and go to Downloads.
    const menu = ui.find((n) => /Show roots|Navigate up|menu/i.test(n['content-desc'] || ''));
    if (menu.length) { ui.tap(menu[0]); await sleep(1200); }
    const dl = ui.find((n) => /^Downloads?$/.test(n.text || ''));
    log('to Downloads', { menu: menu.map(ui.brief), downloads: dl.map(ui.brief) });
    if (dl.length) { ui.tap(dl[0]); await sleep(2000); }
    hit = await ui.waitFor((n) => (n.text || '') === FILE, 5000);
  }
  log('test file found', { node: hit.map(ui.brief) });
  if (!hit.length) throw new Error('test file not found');
  ui.tap(hit[0]); await sleep(3500);
  await fresh();
  log('after choosing the file', { top: ui.top(), app: await composer() });
  const removed = await ev(`(() => { const b = document.querySelector('.main-chat-compose-files button[aria-label^="Remove"]'); if (!b) return 'nothing to remove'; b.click(); return 'removed'; })()`);
  await sleep(600);
  log('file removed (not sent)', { result: removed, app: await composer() });
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally {
  ui.cleanup();
  out.ended = new Date().toISOString();
  try { s.close(); } catch { /* */ }
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
