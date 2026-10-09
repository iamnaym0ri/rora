import assert from 'node:assert/strict';
import {existsSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Device,sleep,ui,topActivity} from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));process.env.ANDROID_SERIAL='R5GL54K932P';
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8',timeout:15000}).trim();assert.equal(adb('forward','--list'),'');
const get=k=>adb('shell','settings','get','global',k);
const out={startedAtUtc:new Date().toISOString(),R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',revision:2,build:'pr-12',thread:210,settingsBefore:{wifi:get('wifi_on'),data:get('mobile_data')},steps:[]};const dev=new Device(out);let networkChanged=false;
const resumePath=process.argv.find(a=>a.startsWith('--resume='))?.slice(9);
if(resumePath){const old=JSON.parse(readFileSync(resumePath,'utf8'));out.cue=old.cue;out.savedBeforeRestart=old.savedBeforeRestart;out.resumedEvidence=resumePath;dev.track.cues.push(out.cue);}
const save=()=>writeFileSync(file,JSON.stringify(out,null,2)+'\n');
const step=(label,value={})=>{out.steps.push({label,atUtc:new Date().toISOString(),...value});save();process.stdout.write(JSON.stringify(out.steps.at(-1))+'\n');};
const restore=()=>{adb('shell','svc','wifi',out.settingsBefore.wifi==='1'?'enable':'disable');adb('shell','svc','data',out.settingsBefore.data==='1'?'enable':'disable');networkChanged=false;};
const row=()=>`[...document.querySelectorAll('.main-chat-row.is-self')].find(r=>(r.querySelector('.main-chat-text')?.textContent||'').trim()===${JSON.stringify(out.cue)})`;
const rows=()=>dev.ev(`(()=>{const r=[...document.querySelectorAll('.main-chat-row.is-self')].filter(r=>(r.querySelector('.main-chat-text')?.textContent||'').trim()===${JSON.stringify(out.cue)});return r.map(x=>({state:x.classList.contains('is-failed')?'failed':x.classList.contains('is-pending')?'pending':'sent',label:x.querySelector('.main-chat-row-failed,.main-chat-row-status')?.textContent?.trim()||null,imageDecoded:Boolean(x.querySelector('img')?.naturalWidth)}))})()`);
const journal=()=>dev.ev(`(()=>{const records=JSON.parse(localStorage.getItem('rora.recovery.v1')||'{"rows":[]}').rows;return records.filter(r=>r.type==='action'&&Number(r.account)===30).filter(r=>{const f=r.value.snapshot?.fields;return (Array.isArray(f)?Object.fromEntries(f):f)?.text===${JSON.stringify(out.cue)}}).map(r=>({op:r.value.id.slice(0,8),state:r.value.state,attempts:r.value.attempts,files:(r.value.snapshot.files||[]).map(f=>({type:f.type,size:f.size,digest:f.digest})),captionMatches:true}))})()`);
const open=async()=>{await dev.openMessages();const match=`[...document.querySelectorAll('.main-thread-row')].find(x=>{const f=Object.keys(x).find(k=>k.startsWith('__reactFiber$'));return f&&String(x[f]?.key)==='210'})`;assert.ok(await dev.until(`Boolean(${match})`,15000));assert.ok(await dev.ev(`(()=>{const r=${match};r?.click();return Boolean(r)})()`));await sleep(600);};
async function selectAgain(pattern,label){
 await dev.ev(`(${row()})?.querySelector('.main-chat-row-failed')?.scrollIntoView({block:'center'})`);await sleep(250);
 const p=await dev.ev(`(()=>{const b=(${row()})?.querySelector('button.main-chat-row-failed');if(!b)return null;const r=b.getBoundingClientRect();return{x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`);assert.ok(p);adb('shell','input','tap',String(p.x),String(p.y));
 const until=Date.now()+10000;while(Date.now()<until&&!/photopicker|MediaProvider|PhotoPicker/i.test(topActivity()||''))await sleep(200);
 out.attachedInputWhilePicker=await dev.ev(`Boolean(document.querySelector('body > input[type="file"][hidden]'))`);assert.equal(out.attachedInputWhilePicker,true);
 await sleep(500);const tile=ui.nodes().find(n=>pattern.test(n['content-desc']||'')&&n.w>100);assert.ok(tile,'Controlled fixture tile required');ui.tap(tile);await sleep(600);const done=(await ui.waitFor(n=>/^(Add|Done)\b/.test(n.text||''),3000))[0];if(done)ui.tap(done);ui.cleanup();await sleep(1000);
 step(label,{tile:tile['content-desc'],inputStillMounted:await dev.ev(`Boolean(document.querySelector('body > input[type="file"][hidden]'))`),rows:await rows(),journal:await journal()});
}
try{
 if(process.argv.includes('--restart-existing')){assert.ok(resumePath);adb('shell','am','force-stop','com.rorasocial.app');await sleep(500);adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await sleep(2500);out.workaroundRestartAtUtc=new Date().toISOString();}
 await dev.connect();assert.equal(await dev.ev('document.hidden'),false);await open();
 if(!resumePath){
 if(process.argv.includes('--clear-test-draft')){const draft=await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value`);assert.equal(draft,'[8B test] C7-A repick 045007');out.clearedControlledUnsentDraft=draft;await dev.ev(`(()=>{const t=document.querySelector('.main-chat-compose textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'');t.dispatchEvent(new Event('input',{bubbles:true}));})()`);await sleep(300);}
 assert.equal(await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value.length`),0);
 out.fixture=await dev.attachViaPicker(n=>/Photo taken on Oct 7, 2026 5:57 PM/.test(n['content-desc']||''));assert.equal(out.fixture.result,'attached');
 out.cue='[8B test] C7-A repick '+new Date().toISOString().slice(11,19).replaceAll(':','');dev.track.cues.push(out.cue);save();
 networkChanged=true;adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');assert.ok(await dev.until('!navigator.onLine',15000));
 await dev.typeAndSend(out.cue,{realTap:true});await sleep(800);out.savedBeforeRestart=await journal();assert.equal(out.savedBeforeRestart.length,1);step('queued offline before restart',{rows:await rows(),journal:out.savedBeforeRestart});
 const settleMs=Number(process.argv.find(a=>a.startsWith('--settle='))?.slice(9)||0);if(settleMs){await sleep(settleMs);step('journal after bounded persistence wait',{waitMs:settleMs,rows:await rows(),journal:await journal()});}
 dev.close();adb('shell','am','force-stop','com.rorasocial.app');out.forceStopAtUtc=new Date().toISOString();
 // Bring networking back before launching so this case isolates journal recovery.
 restore();await sleep(8000);adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await dev.connect();
 assert.ok(await dev.until(`Boolean(document.querySelector('.main-dock-btn[data-tutorial-anchor="nav-messages"]'))||Boolean(document.querySelector('button[aria-label="Messages"]'))`,20000));await open();
 }
 assert.ok(await dev.until(`Boolean((${row()})?.querySelector('button.main-chat-row-failed'))`,15000));
 step('restored journal requests same file',{rows:await rows(),journal:await journal()});
 if(!process.argv.includes('--same-only')){
 await selectAgain(/Photo taken on Oct 7, 2026 6:18 PM/,'different fixture refused');
 const wrong=await rows();assert.equal(wrong.length,1);assert.equal(wrong[0].state,'failed');assert.ok(/same files|same file/i.test(wrong[0].label));assert.equal(dev.net.filter(e=>e.kind==='send'&&e.status===201).length,0);
 }
 await selectAgain(/Photo taken on Oct 7, 2026 5:57 PM/,'same fixture reselected');
 const done=await dev.until(`(()=>{const r=(${row()});return r&&!r.classList.contains('is-failed')&&!r.classList.contains('is-pending')&&!r.querySelector('.main-chat-row-status')})()`,60000,200);assert.ok(done);
 out.finalRows=await rows();out.finalJournal=await journal();
 out.copies=await dev.ev(`fetch('https://api.rorasocial.com/rora/main/messages/threads/210?limit=20',{credentials:'include'}).then(r=>r.json()).then(j=>(j.messages||[]).filter(m=>m.body===${JSON.stringify(out.cue)}).map(m=>({id:m.id,createdAt:m.createdAt,visibleAt:m.visibleAt,attachments:(m.attachments||[]).map(a=>({type:a.type,size:a.size}))})))`);
 out.accepted=dev.net.filter(e=>e.kind==='send'&&e.status===201).map(e=>({op:e.op,status:e.status,summary:e.summary}));
 assert.equal(out.accepted.length,1);assert.equal(out.accepted[0].op,out.savedBeforeRestart[0].op);assert.equal(out.copies.length,1);assert.equal(out.copies[0].attachments[0].type,'image/jpeg');assert.equal(out.finalRows.length,1);assert.equal(out.finalJournal.length,0);out.result='PASS';
}catch(error){out.result='INCOMPLETE_OR_FAIL';out.error=error.code==='ERR_ASSERTION'?'Assertion failed; inspect steps and existing operation before continuing':'Interrupted; private details omitted';process.exitCode=1;}
finally{if(networkChanged)restore();out.settingsAfter={wifi:get('wifi_on'),data:get('mobile_data')};out.network=dev.net.map(({t,...e})=>e);dev.close();adb('forward','--remove','tcp:9222');ui.cleanup();out.finishedAtUtc=new Date().toISOString();out.forwardRemoved=true;save();}
process.stdout.write(JSON.stringify({result:out.result,cue:out.cue,copies:out.copies,accepted:out.accepted,settingsAfter:out.settingsAfter,error:out.error||null})+'\n');
