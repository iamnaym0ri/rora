import { connect, snapshot, settings, finish, assert, adb, PKG, R, C, frontendTree, readEvidence, tap, sleep } from '../r4-pass1-20261010/common.mjs';
const out={startedAtUtc:new Date().toISOString(),case:'CORE-RESUME-BOUNDARY',build:'pr-14',revision:4,R,C,frontendTree};
let d;
const offlineResume=process.argv.includes('--offline-resume');
let safeToReconnect=false;
const normalized=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
try {
  out.settings=settings();
  out.pid=adb('shell','pidof',PKG).trim(); assert.ok(out.pid);
  if(offlineResume){
    out.offlineResume={atUtc:new Date().toISOString(),reason:'Background IndexedDB evaluation timed out; foreground offline before checking pending actions'};
    adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
    assert.equal(adb('shell','settings','get','global','wifi_on').trim(),'0');
    assert.equal(adb('shell','settings','get','global','mobile_data').trim(),'0');
    adb('shell','am','start','-n',`${PKG}/com.rorasocial.trial.MainActivity`);await sleep(1000);
  }
  d=await connect(out);
  out.before=await snapshot(d);
  const old=readEvidence('../r4-pass1-hands-on-20261011/final-cleanup.json');
  assert.equal(out.before.actions,0); assert.equal(out.before.editorOpen,false); assert.equal(out.before.attachmentCount,0);
  assert.deepEqual(normalized(out.before.drafts),normalized(old.state.drafts));
  out.safety=await d.ev(`({hooks:Object.getOwnPropertyNames(window).filter(k=>/^__(c7|r2|r3|r4)/i.test(k)),fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction))})`);
  assert.deepEqual(out.safety.hooks,[]); assert.ok(out.safety.fetchNative && out.safety.transactionNative);
  safeToReconnect=true;
  if(offlineResume){
    if(out.settings.wifi_on.value==='1')adb('shell','svc','wifi','enable');
    if(out.settings.mobile_data.value==='1')adb('shell','svc','data','enable');
    await sleep(1500);
  }
  out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(10000)});const j=await r.json();return {status:r.status,accountId:j.user?.id}})()`);
  assert.equal(out.identity.status,200); assert.equal(out.identity.accountId,30);
  out.permissions=adb('shell','dumpsys','package',PKG).split('\n').filter(x=>/android.permission.(CAMERA|READ_MEDIA_IMAGES|READ_MEDIA_VIDEO|READ_MEDIA_VISUAL_USER_SELECTED):/.test(x)).map(x=>x.trim());
  adb('shell','am','start','-n',`${PKG}/com.rorasocial.trial.MainActivity`); await sleep(800);
  out.threadNavigation=await d.openThread(210); assert.ok(['ok','already open'].includes(out.threadNavigation));
  out.composer=await d.ev(`({textLength:document.querySelector('.main-chat-compose textarea')?.value.length,attachmentCount:document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]').length})`);
  assert.equal(out.composer.attachmentCount,0);
  await tap(d,`document.querySelector('button[aria-label="Attach image or file"]')`); await sleep(500);
  out.options=await d.ev(`[...document.querySelectorAll('.rora-device-option,.rora-device-cancel')].map(x=>({label:x.textContent.trim(),disabled:x.disabled}))`);
  assert.ok(out.options.some(x=>/Take photo/.test(x.label)));
  await tap(d,`document.querySelector('.rora-device-cancel')`);
  out.after=await snapshot(d); assert.deepEqual(normalized(out.after.drafts),normalized(out.before.drafts));
  assert.equal(out.after.actions,0);assert.equal(out.after.attachmentCount,0);
  out.result='PASS_BOUNDARY_AND_ATTACHMENT_SHEET_CANCEL';
} catch(e){out.error=String(e);process.exitCode=1;}
finally {
  out.safeToReconnect=safeToReconnect;
  if(offlineResume&&safeToReconnect){
    if(out.settings.wifi_on.value==='1')adb('shell','svc','wifi','enable');
    if(out.settings.mobile_data.value==='1')adb('shell','svc','data','enable');
  }
  finish(d,out,`../r4-core-finish-20261011/${process.argv.find(x=>x.startsWith('--name='))?.slice(7)||(offlineResume?'boundary-resumed':'boundary')}.json`);
}
process.stdout.write(JSON.stringify(out,null,2)+'\n');
