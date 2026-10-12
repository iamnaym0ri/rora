import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Device, adb, sleep, ui, topActivity } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
export { Device, adb, sleep, ui, topActivity, assert };
export const R = 'e2f197d765429027857ca5ad7f6e08b3dc7d7ec7';
export const C = '83cbad5a703c9b3f9600df0d21e36af24e942f06';
export const frontendTree = '98fae4b653b36f9c7a0b3886e22a026306d190ba';
export const PKG = 'com.rorasocial.app';
export const fixture = 323;
export const safeWrite = (name, value) => { const path = new URL(name, import.meta.url); assert.ok(!existsSync(path)); writeFileSync(path, JSON.stringify(value, null, 2) + '\n'); };
export const readEvidence = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
export function settings() {
  return Object.fromEntries([
    ['secure', 'enabled_accessibility_services'], ['secure', 'accessibility_enabled'],
    ['system', 'font_scale'], ['system','accelerometer_rotation'], ['system','user_rotation'], ['secure', 'tts_default_rate'],
    ['global', 'animator_duration_scale'], ['global', 'transition_animation_scale'],
    ['global', 'window_animation_scale'], ['global', 'wifi_on'], ['global', 'mobile_data'],
  ].map(([space, key]) => [key, { space, value: adb('shell', 'settings', 'get', space, key).trim() }]));
}
export async function connect(out, { foreground = false } = {}) {
  assert.equal(adb('forward', '--list').trim(), '', 'Existing attachment must not be replaced');
  if (foreground) adb('shell', 'am', 'start', '-n', `${PKG}/com.rorasocial.trial.MainActivity`);
  const d = new Device(out); await d.connect();
  out.mutations = [];
  d.s.on(event => {
    if (event.method !== 'Network.requestWillBeSent') return;
    const q = event.params.request, u = new URL(q.url);
    if (u.hostname !== 'api.rorasocial.com' || !['POST','PUT','PATCH','DELETE'].includes(q.method)) return;
    out.mutations.push({ atUtc: new Date().toISOString(), method: q.method,
      path: u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/, '$1<operation>') });
  });
  assert.ok(await d.until(`document.querySelector('.main-shell-root') && [...document.scripts].some(s=>s.type==='module'&&s.src.includes('/assets/'))`, 15000));
  out.entryPath = await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`);
  assert.equal(out.entryPath, '/assets/index-BWqkr7Q2.js');
  const cookies = await d.s.send('Network.getCookies', { urls: ['https://api.rorasocial.com'] });
  const sid = cookies.result?.cookies?.find(c => c.name === 'connect.sid' && c.domain === 'api.rorasocial.com');
  out.sessionSha256 = sid ? createHash('sha256').update(sid.value).digest('hex') : null;
  assert.equal(out.sessionSha256, '751bd73cf9a894723b3fb07ba8ef7ffc09999cde014168fd703351406400ab95');
  return d;
}
export async function snapshot(d) {
  return d.ev(`(async()=>{
    const hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const databases=await indexedDB.databases();if(!databases.some(x=>x.name==='rora.recovery.durable.v1'))throw Error('Existing durable journal missing');
    const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
    const record=await new Promise((resolve,reject)=>{const tx=db.transaction('journal','readonly'),q=tx.objectStore('journal').get('current');let value;q.onsuccess=()=>value=q.result;tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error)});db.close();
    const rows=JSON.parse(record.raw).rows;
    return {route:location.pathname,phoneView:document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view'),
      actions:rows.filter(r=>r.type==='action').length,drafts:await Promise.all(rows.filter(r=>r.type==='draft').map(async r=>({account:r.account,keySha256:await hash(r.key),valueSha256:await hash(JSON.stringify(r.value))}))),
      instrumentation:['__c7Checkpoint','__c7Removal','__c7Media','__c7Scroll','__c7Jump'].filter(k=>!!window[k]),
      editorOpen:!!document.querySelector('.main-chat-inline-edit'),attachmentCount:document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]').length,
      keyboardCover:window.__roraKeyboardCover||0};
  })()`);
}
export async function tap(d, expression, { scroll = false } = {}) {
  if (scroll) { await d.ev(`(${expression})?.scrollIntoView({block:'center'})`); await sleep(200); }
  const p = await d.ev(`(()=>{const x=${expression};if(!x)return null;const r=x.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;return {x:Math.round(cx*devicePixelRatio),y:Math.round(cy*devicePixelRatio),visible:r.width>0&&r.height>0&&cx>=0&&cx<innerWidth&&cy>=0&&cy<innerHeight-(window.__roraKeyboardCover||0),hit:x.contains(document.elementFromPoint(cx,cy))}})()`);
  assert.ok(p?.visible && p.hit, 'Target must be visible and unobstructed');
  adb('shell','input','tap',String(p.x),String(p.y)); await sleep(250);
}
export function finish(d, out, filename) {
  if (d) { out.network = d.net.map(({t,...row})=>row); d.close(); }
  if (adb('forward','--list').includes('tcp:9222')) adb('forward','--remove','tcp:9222');
  ui.cleanup();
  out.forwardList=adb('forward','--list').trim(); out.finishedAtUtc=new Date().toISOString(); safeWrite(filename,out);
}
