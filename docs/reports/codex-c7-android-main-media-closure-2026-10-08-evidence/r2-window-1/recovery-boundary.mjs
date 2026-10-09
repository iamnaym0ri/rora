import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Device,sleep,ui,topActivity} from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const [mode,file]=process.argv.slice(2);assert.ok(['pending','sending'].includes(mode));assert.ok(file&&!existsSync(file));
process.env.ANDROID_SERIAL='R5GL54K932P';
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8',timeout:20000}).trim();
const deadline=Date.parse('2026-10-09T22:06:14.468Z');
const out={startedAtUtc:new Date().toISOString(),R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',C:'caf423b2f4fd4d6ab202467500c793b26f311a9c',revision:2,build:'pr-12',mode,case:mode==='pending'?'R-PREP':'R-ATTEMPT',thread:210,steps:[],checkpoints:[]};
const dev=new Device(out);const save=()=>writeFileSync(file,JSON.stringify(out,null,2)+'\n');
const step=(label,data={})=>{out.steps.push({atUtc:new Date().toISOString(),label,...data});save();process.stdout.write(JSON.stringify(out.steps.at(-1))+'\n');};
const observerSource=readFileSync(new URL('../install-r2/checkpoint-observer.mjs',import.meta.url),'utf8').replace('export function','function');
const cue=`[8B test] C7 R2 ${mode} ${new Date().toISOString().slice(11,19).replaceAll(':','')}`;out.cue=cue;dev.track.cues.push(cue);
const row=`[...document.querySelectorAll('.main-chat-row.is-self')].find(r=>(r.querySelector('.main-chat-text')?.textContent||'').trim()===${JSON.stringify(cue)})`;
const journal=()=>dev.ev(`(async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('rora.recovery.durable.v1');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});const data=await new Promise((res,rej)=>{const tx=db.transaction('journal');const r=tx.objectStore('journal').get('current');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});db.close();return Promise.all((JSON.parse(data.raw).rows||[]).filter(r=>r.type==='action'&&Number(r.account)===30).map(async r=>({key:r.key,id:r.value.id,state:r.value.state,attempts:r.value.attempts,snapshotSha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(r.value.snapshot))))].map(v=>v.toString(16).padStart(2,'0')).join('')})))})()`);
async function chooseAgain(pattern){
 await dev.ev(`(${row})?.querySelector('button.main-chat-row-failed')?.scrollIntoView({block:'center'})`);await sleep(200);
 const point=await dev.ev(`(()=>{const e=(${row})?.querySelector('button.main-chat-row-failed');if(!e)return null;const r=e.getBoundingClientRect();return{x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`);assert.ok(point,'reselection button');
 adb('shell','input','tap',String(point.x),String(point.y));
 const until=Date.now()+10000;while(Date.now()<until&&!/photopicker|MediaProvider|PhotoPicker/i.test(topActivity()||''))await sleep(200);
 assert.equal(await dev.ev(`Boolean(document.querySelector('body > input[type="file"][hidden]'))`),true);
 const tile=ui.nodes().find(n=>pattern.test(n['content-desc']||'')&&n.w>100);assert.ok(tile,'controlled fixture tile');ui.tap(tile);await sleep(500);
 const done=(await ui.waitFor(n=>/^(Add|Done)\b/.test(n.text||''),3000))[0];if(done)ui.tap(done);ui.cleanup();
}
try{
 assert.ok(Date.now()<deadline-90000,'server watch time available');assert.equal(adb('forward','--list'),'');
 await dev.connect();assert.equal(await dev.ev('document.hidden'),false);
 assert.equal(await dev.ev(`fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include'}).then(r=>r.json()).then(j=>Number(j.user?.id||j.id))`),30);
 assert.ok(['ok','already open'].includes(await dev.openThread(210)));
 out.before=await journal();assert.equal(out.before.length,0,'do not alter an existing operation');
 assert.equal(await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value.length`),0,'preserve draft');
 out.fixture=await dev.attachViaPicker(n=>/Photo taken on Oct 7, 2026 5:57 PM/.test(n['content-desc']||''));assert.equal(out.fixture.result,'attached');
 out.clocks=[];for(let i=0;i<5;i++){const sent=Date.now(),browser=await dev.ev('({date:Date.now(),epoch:performance.timeOrigin+performance.now()})'),received=Date.now();out.clocks.push({sent,browser,received,rttMs:received-sent,offsetMs:browser.date-(sent+received)/2,uncertaintyMs:(received-sent)/2});}
 let resolveAck;const ack=new Promise(resolve=>{resolveAck=resolve});
 await dev.s.send('Runtime.addBinding',{name:'c7Checkpoint'});
 dev.s.on(message=>{if(message.method!=='Runtime.bindingCalled'||message.params.name!=='c7Checkpoint')return;const value=JSON.parse(message.params.payload);const received=Date.now();out.checkpoints.push({...value,controllerReceivedAtUtc:new Date(received).toISOString(),controllerEpochMs:received});if(value.gated){out.stop={requestAtUtc:new Date().toISOString(),requestMonotonicMs:performance.now()};adb('shell','am','force-stop','com.rorasocial.app');out.stop.returnAtUtc=new Date().toISOString();out.stop.returnMonotonicMs=performance.now();try{out.stop.pidAbsent=!adb('shell','pidof','com.rorasocial.app')}catch{out.stop.pidAbsent=true;}resolveAck(value);}});
 await dev.ev(`${observerSource}\nwindow.__c7Checkpoint=observeCheckpoint({origin:'https://localhost',account:30,scopePrefix:'message:main:210',phase:${JSON.stringify(mode)},gate:true,emit:r=>window.c7Checkpoint(JSON.stringify(r))});`);
 step('checkpoint armed',{phase:mode,strictCompleteGate:true});
 await dev.typeAndSend(cue);
 const checkpoint=await Promise.race([ack,new Promise((_,reject)=>setTimeout(()=>reject(Error('checkpoint not received')),15000))]);
 out.operationId=checkpoint.operationId;assert.ok(checkpoint.strict&&checkpoint.gated&&checkpoint.outcome==='complete');
 step('strict checkpoint and force-stop',{operationId:checkpoint.operationId,state:checkpoint.state,attempts:checkpoint.attempts,complete:checkpoint.completedAt,stop:out.stop});
 assert.equal(dev.net.filter(e=>e.kind==='send').length,0,'gated checkpoint before POST');
 dev.close();adb('forward','--remove','tcp:9222');
 out.relaunchAtUtc=new Date().toISOString();adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await dev.connect();
 assert.ok(await dev.until(`document.querySelector('button[aria-label^="Messages"]')`,20000));await dev.openThread(210);
 out.recovered=await journal();const recovered=out.recovered.find(r=>r.id===out.operationId);assert.ok(recovered);assert.equal(recovered.snapshotSha256,checkpoint.snapshotSha256);
 assert.ok(await dev.until(`(${row})?.querySelector('button.main-chat-row-failed')`,15000));
 step('same original operation recovered',{journal:out.recovered,rows:await dev.rows(cue)});
 if(!process.argv.includes('--leave-for-removal')) {
 assert.ok(Date.now()<deadline-30000,'watch still covers reselection send');
 if(mode==='pending'){
 await chooseAgain(/Photo taken on Oct 7, 2026 6:18 PM/);await sleep(800);out.wrongFileRows=await dev.rows(cue);assert.ok(/same files|same file/i.test(out.wrongFileRows[0]?.failLabel||''));assert.equal(dev.net.filter(e=>e.kind==='send').length,0);step('wrong file refused',{rows:out.wrongFileRows});
 }
 out.reselectAtUtc=new Date().toISOString();await chooseAgain(/Photo taken on Oct 7, 2026 5:57 PM/);
 assert.ok(await dev.until(`(()=>{const r=${row};return r&&!r.classList.contains('is-failed')&&!r.classList.contains('is-pending')&&!r.querySelector('.main-chat-row-status')})()`,45000));
 out.finalRows=await dev.rows(cue);out.copies=await dev.serverCopies(210,cue);out.finalJournal=await journal();
 out.accepted=dev.net.filter(e=>e.kind==='send'&&e.status===201);
 assert.equal(out.accepted.length,1);assert.equal(out.accepted[0].op,out.operationId.slice(0,8));assert.equal(out.copies.length,1);assert.equal(out.finalRows.length,1);assert.equal(out.finalJournal.length,0);
 out.result='PASS';step('same-operation acceptance',{operationId:out.operationId,copies:out.copies});
 }else{out.result='PASS_CHECKPOINT_RECOVERY';step('original operation retained for removal case',{operationId:out.operationId});}
}catch(error){out.result='INCOMPLETE_OR_FAIL';out.error=String(error.message).slice(0,300);process.exitCode=1;}
finally{if(dev.s)await dev.ev(`window.__c7Checkpoint?.stop();delete window.__c7Checkpoint`).catch(()=>{});out.network=dev.net.map(({t,...e})=>e);dev.close();adb('forward','--remove','tcp:9222');ui.cleanup();out.finishedAtUtc=new Date().toISOString();save();}
process.stdout.write(JSON.stringify({result:out.result,case:out.case,operationId:out.operationId,copies:out.copies,error:out.error})+'\n');
