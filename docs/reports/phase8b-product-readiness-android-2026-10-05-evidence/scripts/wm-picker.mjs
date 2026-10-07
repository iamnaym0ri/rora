// W-M M2, photo picker part, on the A16 (conversation 2 open; Google's photo picker over Rora): Back cancels the
// picker (nothing attached); then the four synthetic test squares (Pictures/RoraTestWM1, the only photos the picker
// shows; positions confirmed on a screenshot) are selected and added: Rora keeps three and says so in place. The
// option is opened by a real tap (a file chooser needs a user gesture). Usage: node wm-picker.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';
import * as ui from './ui.mjs';

const OUT = process.argv[2];
const TILES = [[179, 1506], [540, 1506], [901, 1506], [179, 1867]];
const out = { started: new Date().toISOString(), steps: [] };
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
let s = await attach({ start: false });
const ev = (e) => s.eval(e);
const fresh = async () => { try { s.close(); } catch { /* */ } s = await attach({ start: false }); };
const composer = async () => JSON.parse(await ev(`JSON.stringify({ route: location.pathname, files: document.querySelectorAll('.main-chat-compose-files .main-chat-compose-file').length, previews: document.querySelectorAll('.main-chat-compose-files .main-chat-compose-file img').length, note: document.querySelector('.main-chat-compose-note')?.textContent || null, sheet: Boolean(document.querySelector('.rora-device-panel')) })`));
const openPicker = async () => {
  if (!(await ev(`Boolean(document.querySelector('.rora-device-panel'))`))) { await ev(`document.querySelector('button[aria-label="Attach image or file"]')?.click()`); await sleep(1200); }
  const pt = JSON.parse(await ev(`JSON.stringify((() => { const b = [...document.querySelectorAll('.rora-device-option')].find((x) => /Choose photos or videos/.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
  if (!pt) throw new Error('no photo option');
  adb('shell', 'input', 'tap', String(pt.x), String(pt.y));
  await sleep(3500);
  return ui.top();
};
try {
  if (!/photopicker/.test(ui.top() || '')) log('picker opened', { top: await openPicker() });
  ui.key(4); await sleep(2500);
  await fresh();
  log('after Back in the picker', { top: ui.top(), app: await composer() });
  log('picker opened again', { top: await openPicker() });
  if (!/photopicker/.test(ui.top() || '')) throw new Error('picker not in front');
  for (const [x, y] of TILES) { adb('shell', 'input', 'tap', String(x), String(y)); await sleep(700); }
  const add = await ui.waitFor((n) => n.package === 'com.google.android.photopicker' && /^Add\b/i.test((n.text || n['content-desc'] || '').trim()), 5000);
  log('selected four', { addControl: add.map(ui.brief) });
  if (!add.length) throw new Error('no Add control');
  ui.tap(add[0]); await sleep(3500);
  await fresh();
  log('after Add', { top: ui.top(), app: await composer() });
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally {
  ui.cleanup();
  out.ended = new Date().toISOString();
  try { s.close(); } catch { /* */ }
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
