import {connect,snapshot,settings,finish,assert,adb,PKG,R,readEvidence,tap,sleep} from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),case:'CORE_LOCAL_GROUP_CLEANUP',build:'pr-14',revision:4,R};let d;
const norm=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
try{
 d=await connect(out);out.state=await snapshot(d);const original=readEvidence('../r4-core-finish-20261011/boundary-confirmed.json');
 assert.equal(out.state.actions,0);assert.equal(out.state.attachmentCount,0);assert.equal(out.state.editorOpen,false);assert.deepEqual(norm(out.state.drafts),norm(original.before.drafts));
 out.safety=await d.ev(`({hooks:Object.getOwnPropertyNames(window).filter(k=>/^__(c7|r2|r3|r4)/i.test(k)),fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction)),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,exportDialog:!!document.querySelector('[aria-label="Export attachment"]')})`);
 assert.deepEqual(out.safety.hooks,[]);assert.ok(out.safety.fetchNative&&out.safety.transactionNative);assert.equal(out.safety.exportDialog,false);assert.equal(out.safety.reducedMotion,false);
 out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(10000)});const j=await r.json();return {status:r.status,accountId:j.user?.id}})()`);assert.deepEqual(out.identity,{status:200,accountId:30});
 out.settings=settings();assert.deepEqual(out.settings,original.settings);
 out.bluetooth=adb('shell','settings','get','global','bluetooth_on').trim();assert.equal(out.bluetooth,'1');
 out.capturePermission=adb('shell','dumpsys','package',PKG).split('\n').find(x=>/android.permission.CAMERA:/.test(x))?.trim();assert.ok(out.capturePermission?.includes('granted=true'));
 out.privateExportFileCount=adb('shell','run-as',PKG,'find','cache/shared/rora-export','-type','f').trim().split(/\r?\n/).filter(Boolean).length;assert.equal(out.privateExportFileCount,0);
 out.cameraTempCount=adb('shell','run-as',PKG,'find','cache','-maxdepth','1','-name','JPEG_*.jpg').trim().split(/\r?\n/).filter(Boolean).length;assert.equal(out.cameraTempCount,0);
 // Phone conversations intentionally hide the dock; leave through their
 // ordinary Back control before choosing Feed.
 if(await d.ev(`getComputedStyle(document.querySelector('button[aria-label="Feed"]')).visibility==='hidden'`)){
  await tap(d,`document.querySelector('button[aria-label="Back to conversations"]')`);await sleep(350);
 }
 await tap(d,`[...document.querySelectorAll('button[aria-label="Feed"]')].find(x=>x.getBoundingClientRect().width>0&&getComputedStyle(x).visibility==='visible')`);await sleep(400);out.parkedState=await snapshot(d);assert.deepEqual(norm(out.parkedState.drafts),norm(original.before.drafts));
 adb('shell','input','keyevent','3');out.result='PASS_CLEAN_PARKED';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{finish(d,out,`../r4-core-finish-20261011/${process.argv[2]||'cleanup'}.json`);}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,account:out.identity?.accountId,actions:out.state?.actions,drafts:out.state?.drafts.length,exportCache:out.privateExportFileCount,cameraCache:out.cameraTempCount,settings:out.settings},null,2)+'\n');
