import {connect,snapshot,finish,assert,tap,sleep,ui,topActivity,adb,R,PKG,readEvidence} from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),case:'EXPORT323_BLUETOOTH',build:'pr-14',revision:4,R,fixture:323,ownerDestination:'This Windows computer via Bluetooth',bluetoothBefore:adb('shell','settings','get','global','bluetooth_on').trim()};let d;
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.attachmentCount,0);
 assert.ok(['ok','already open'].includes(await d.openThread(210)));assert.ok(await d.until(`document.querySelector('[data-message-id="323"]')`,10000));
 await d.ev(`document.querySelector('[data-message-id="323"]').scrollIntoView({block:'center',behavior:'instant'})`);await sleep(400);
 await d.ev(`(()=>{const row=document.querySelector('[data-message-id="323"] .main-chat-row');if(!row?.classList.contains('is-selected'))row?.click()})()`);await sleep(350);
 out.step='Open normal message action summary';await tap(d,`document.querySelector('[data-message-id="323"] .rora-msg-actions-trigger')`);await sleep(300);
 out.step='Save file for message323';await tap(d,`[...document.querySelectorAll('[data-message-id="323"] [role="menu"] button')].find(x=>x.textContent.trim()==='Save file')`);
 assert.ok(await d.until(`[...document.querySelectorAll('[aria-label="Export attachment"] button')].some(x=>x.textContent==='Share or save a copy')`,15000));
 out.download=await d.ev(`({dialog:document.querySelector('[aria-label="Export attachment"]')?.getAttribute('aria-label'),filename:document.querySelector('[aria-label="Export attachment"] [role="status"]')?.textContent})`);assert.equal(out.download.filename,'63.mp4');
 await tap(d,`[...document.querySelectorAll('[aria-label="Export attachment"] button')].find(x=>x.textContent==='Share or save a copy')`);await sleep(1000);
 out.nativeActivity=topActivity();out.destinations=ui.nodes().filter(n=>n.package==='com.android.intentresolver'&&/^(Bluetooth|More|Quick Share|63.mp4|Apps)$/.test(n.text||'')).map(ui.brief);
 out.result='EXPORT_CHOOSER_READY';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{finish(d,out,`../r4-core-finish-20261011/${process.argv[2]||'export-start'}.json`);}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,download:out.download,destinations:out.destinations},null,2)+'\n');
