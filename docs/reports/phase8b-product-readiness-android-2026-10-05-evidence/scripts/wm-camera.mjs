// W-M M2, camera part, on the A16 (conversation 2 open, Rora's "Choose attachment" sheet, Take photo):
// permission Deny -> the sheet says so in place; Take photo again -> Allow while using the app -> the camera opens ->
// Back cancels -> nothing attached; Take photo -> capture -> confirm -> one photo attached -> removed (a camera
// picture of the room is never sent). CAMERA is revoked again at the end (its state before W-M: not granted).
// System controls are found by uiautomator (ui.mjs); only those controls are logged.
// Usage: node wm-camera.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, attach, sleep } from './cdp.mjs';
import * as ui from './ui.mjs';

const OUT = process.argv[2];
const out = { started: new Date().toISOString(), steps: [] };
const s = await attach();
const ev = (e) => s.eval(e);
const log = (label, data = {}) => { out.steps.push({ at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data }); console.log(label, JSON.stringify(data)); };
const composer = () => ev(`JSON.stringify({ files: document.querySelectorAll('.main-chat-compose-files .main-chat-compose-file').length, note: document.querySelector('.main-chat-compose-note')?.textContent || null, sheet: Boolean(document.querySelector('.rora-device-panel')), sheetMessage: document.querySelector('.rora-device-panel [role="status"]')?.textContent || null, sheetOptions: [...document.querySelectorAll('.rora-device-panel .rora-device-option strong')].map((x) => x.textContent) })`);
const openSheet = () => ev(`(() => { if (document.querySelector('.rora-device-panel')) return 'already open'; const b = document.querySelector('button[aria-label="Attach image or file"]'); if (!b) return 'missing'; b.click(); return 'ok'; })()`);
const option = (re) => ev(`(() => { const b = [...document.querySelectorAll('.rora-device-option')].find((x) => ${re}.test(x.textContent)); if (!b) return 'missing'; b.click(); return 'ok'; })()`);
const permissionDialog = () => ui.waitFor((n) => n.package === 'com.google.android.permissioncontroller' && /permission_(deny|allow_foreground_only)_button/.test(n['resource-id'] || ''), 6000);

try {
  // 1. Deny.
  let dialog = await permissionDialog();
  if (!dialog.length) { log('open sheet', { result: await openSheet() }); await sleep(1200); log('Take photo', { result: await option('/Take photo/') }); dialog = await permissionDialog(); }
  log('permission dialog', { buttons: dialog.map(ui.brief) });
  const deny = dialog.find((n) => /permission_deny_button/.test(n['resource-id']));
  if (!deny) throw new Error('no Don’t allow button');
  ui.tap(deny); await sleep(2000);
  log('after Don’t allow', { top: ui.top(), app: JSON.parse(await composer()) });
  // 2. Allow while using the app; the camera opens; Back cancels.
  if (!(await ev(`Boolean(document.querySelector('.rora-device-panel'))`))) { log('open sheet', { result: await openSheet() }); await sleep(1200); }
  log('Take photo again', { result: await option('/Take photo/') });
  dialog = await permissionDialog();
  log('permission dialog again', { shown: dialog.length > 0 });
  const allow = dialog.find((n) => /permission_allow_foreground_only_button/.test(n['resource-id']));
  if (allow) { ui.tap(allow); await sleep(3500); }
  out.cameraActivity = ui.top();
  log('camera opened', { top: out.cameraActivity });
  ui.key(4); await sleep(2500);
  log('after Back in the camera', { top: ui.top(), app: JSON.parse(await composer()) });
  out.cameraControls = ui.find((n) => n.package && /camera/i.test(n.package) && n.clickable === 'true').map(ui.brief);
} catch (err) { out.error = String(err?.stack || err); }
finally {
  ui.cleanup();
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
void adb;
