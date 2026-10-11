import { connect, snapshot, finish, assert, adb, PKG, R, tap, sleep, ui, topActivity, readEvidence } from '../r4-pass1-20261010/common.mjs';
const mode=process.argv[2];assert.ok(['cancel-and-open','selected-cleanup'].includes(mode));
const out={atUtc:new Date().toISOString(),case:'PICKER-LOCAL',mode,build:'pr-14',revision:4,R};let d;
const norm=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
const original=readEvidence('../r4-core-finish-20261011/boundary-confirmed.json').before;
async function open(label){
 await tap(d,`document.querySelector('button[aria-label="Attach image or file"]')`);await sleep(450);
 await tap(d,`[...document.querySelectorAll('.rora-device-option')].find(x=>x.textContent.startsWith(${JSON.stringify(label)}))`);
 await sleep(900);const activity=topActivity();assert.ok(activity&&!activity.startsWith(PKG));
 return {atUtc:new Date().toISOString(),activity,controls:ui.nodes().filter(n=>/^(Photos|Albums|Recent|Images|Videos|Select photos and videos|Browse|Cancel|Done|Add)$/i.test(n.text||n['content-desc']||'')).map(ui.brief)};
}
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 if(mode==='cancel-and-open'){
  out.filePicker=await open('Choose files');adb('shell','input','keyevent','4');await sleep(600);
  assert.ok((topActivity()||'').startsWith(PKG));out.fileCancelled=await snapshot(d);assert.deepEqual(norm(out.fileCancelled.drafts),norm(original.drafts));assert.equal(out.fileCancelled.attachmentCount,0);
  out.photoPicker=await open('Choose photos or videos');adb('shell','input','keyevent','4');await sleep(600);
  assert.ok((topActivity()||'').startsWith(PKG));out.photoCancelled=await snapshot(d);assert.deepEqual(norm(out.photoCancelled.drafts),norm(original.drafts));assert.equal(out.photoCancelled.attachmentCount,0);
  out.ready=await open('Choose photos or videos');out.result='PASS_FILE_AND_PHOTO_CANCEL_READY_FOR_SELECTION';
 }else{
  assert.equal(out.before.attachmentCount,1);
  out.composer=await d.ev(`({textLength:document.querySelector('.main-chat-compose textarea')?.value.length,notice:document.querySelector('.main-chat-compose-note')?.textContent||null})`);
  assert.equal(out.composer.textLength,0);assert.equal(out.composer.notice,null);
  await tap(d,`document.querySelector('.main-chat-compose-files button[aria-label^="Remove"]')`);await sleep(450);
  out.after=await snapshot(d);assert.equal(out.after.attachmentCount,0);assert.equal(out.after.actions,0);assert.deepEqual(norm(out.after.drafts),norm(original.drafts));
  out.result='PASS_SELECTION_RETURN_REMOVAL_DRAFTS_PRESERVED';
 }
}catch(e){out.error=String(e);process.exitCode=1;}
finally{finish(d,out,`../r4-core-finish-20261011/picker-${mode}.json`);}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,ready:out.ready},null,2)+'\n');
