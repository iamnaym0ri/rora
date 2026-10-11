import { connect, snapshot, finish, assert, adb, PKG, R, tap, sleep, ui, topActivity, readEvidence } from '../r4-pass1-20261010/common.mjs';
const mode=process.argv[2];assert.ok(['cancel-and-open','result','remove'].includes(mode));
const out={atUtc:new Date().toISOString(),case:'CAMERA-LOCAL',mode,build:'pr-14',revision:4,R};let d;
const norm=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
const original=readEvidence('../r4-core-finish-20261011/boundary-confirmed.json').before;
async function openCamera(){
 await tap(d,`document.querySelector('button[aria-label="Attach image or file"]')`);await sleep(500);
 await tap(d,`[...document.querySelectorAll('.rora-device-option')].find(x=>/Take photo/.test(x.textContent))`);
 const started=Date.now();while(Date.now()-started<10000&&!/camera/i.test(topActivity()||''))await sleep(250);
 assert.match(topActivity()||'',/camera/i);await sleep(800);
 return {atUtc:new Date().toISOString(),activity:topActivity(),controls:ui.nodes().filter(n=>n.package==='com.sec.android.app.camera' && /shutter|take picture|cancel|retake|ok|done/i.test(`${n.text} ${n['content-desc']} ${n['resource-id']}`)).map(ui.brief)};
}
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 if(mode==='cancel-and-open'){
  assert.equal(out.before.attachmentCount,0);assert.deepEqual(norm(out.before.drafts),norm(original.drafts));
  out.firstCamera=await openCamera();adb('shell','input','keyevent','4');await sleep(700);
  assert.ok((topActivity()||'').startsWith(PKG));out.cancelled=await snapshot(d);
  assert.equal(out.cancelled.attachmentCount,0);assert.deepEqual(norm(out.cancelled.drafts),norm(original.drafts));
  out.secondCamera=await openCamera();out.result='PASS_CAMERA_CANCEL_READY_FOR_OWNER_CAPTURE';
 } else {
  out.preview=await d.ev(`(()=>{const box=document.querySelector('.main-chat-compose-files');return {count:box?.querySelectorAll('button[aria-label^="Remove"]').length||0,images:[...(box?.querySelectorAll('img')||[])].map(i=>({complete:i.complete,width:i.naturalWidth,height:i.naturalHeight,local:/^blob:/.test(i.currentSrc||i.src)})),composerTextLength:document.querySelector('.main-chat-compose textarea')?.value.length,alerts:[...document.querySelectorAll('.rora-device-status,[role="alert"]')].map(x=>x.textContent.trim()).filter(Boolean)}})()`);
  assert.equal(out.preview.count,1);assert.equal(out.preview.composerTextLength,0);
  if(mode==='remove'){
   await tap(d,`document.querySelector('.main-chat-compose-files button[aria-label^="Remove"]')`);await sleep(400);
   out.after=await snapshot(d);assert.equal(out.after.actions,0);assert.equal(out.after.attachmentCount,0);assert.deepEqual(norm(out.after.drafts),norm(original.drafts));
   out.result='PASS_TEST_CAPTURE_REMOVED_ORIGINAL_DRAFTS_PRESERVED';
  }else out.result='CAPTURE_RETURNED_UNSENT_PENDING_OWNER_PREVIEW';
 }
}catch(e){out.error=String(e);process.exitCode=1;}
finally{finish(d,out,`../r4-core-finish-20261011/camera-${mode}.json`);}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,preview:out.preview,camera:out.secondCamera},null,2)+'\n');
