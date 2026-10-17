// Exact Git ESM and integrity-pinned Zod. Synthetic DB/storage/auth boundaries.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const SOURCE='0e53515ee64ddd0c0135335cfc2b47a028af419f';
const PRIOR='6e4473cf7479849635d1fb70916191b49c46709a';
const ZOD=path.join(HERE,'../server-6e4473cf');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const plain=x=>JSON.parse(JSON.stringify(x));
const cache=new Map();
const git=(p,c=SOURCE)=>{const k=c+':'+p;if(!cache.has(k))cache.set(k,execFileSync('git',['show',k],{cwd:ROOT,encoding:'utf8'}));return cache.get(k);};
const nativeRequire=createRequire(import.meta.url);
const sources=JSON.parse(fs.readFileSync(path.join(ZOD,'private/zod-sources.json')));
const receipt=JSON.parse(fs.readFileSync(path.join(ZOD,'zod-source-receipt.json')));
const lock=JSON.parse(git('backend-logic/package-lock.json')).packages['node_modules/zod'];
assert.equal(lock.integrity,receipt.package.integrity);assert.equal(lock.version,receipt.package.version);
for(const [p,h]of Object.entries(receipt.sourceHashes))assert.equal(sha(sources[p]),h);
const cjs=new Map();
function requireZod(id){
 if(cjs.has(id))return cjs.get(id).exports;
 assert(Object.hasOwn(sources,id),id);const m={exports:{}};cjs.set(id,m);
 vm.runInThisContext(`(function(exports,require,module){${sources[id]}\n})`,{filename:id})(m.exports,s=>requireZod(path.posix.join(path.posix.dirname(id),s)),m);
 return m.exports;
}
const zod=requireZod('node_modules/zod/index.cjs');
const real=new Set([
 'roraArch/services/lookIntoMessageAccess.js','roraArch/services/lookIntoMessageAttachments.js','roraArch/services/lookIntoInstanceContext.js',
 'roraArch/contracts/verseCapabilityGate.js','verseArch/shared/verseInstanceRef.js','verseArch/shared/verseOwnerSurface.js','verseArch/lifecycle/verseLifecycleStatus.js',
 'roraArch/schemas/messageAttachmentSchema.js','shared/stagedMediaUpload.js','shared/uploadBytes.js','shared/uploadByteLimits.js','shared/mediaClasses.js','shared/mediaErrors.js','shared/mediaAdmission.js',
 'mediaArch/mediaReference.js','mediaArch/mediaContract.js','verseArch/channelHub/attachments/attachmentInspection.js'
].map(p=>'backend-logic/'+p));
const hashes={},rows=[];
const ACTOR=70001,SEAT=80001,VERSE=90001,KEY='aesthetic_club',THREAD='12000000-4444-4444-8888-000000000001',BATCH='13000000-4444-4444-8888-000000000001';
const video=()=>{const b=Buffer.alloc(64);b.writeUInt32BE(16);b.write('ftyp',4);b.write('isom',8);b.writeUInt32BE(48,16);b.write('mdat',20);return b;};
const source=(name='Original café.mp4')=>({name,type:'video/mp4',size:64,sha256:sha(video())});
function response(){return {statusCode:200,headers:{},status(n){this.statusCode=n;return this;},set(k,v){this.headers[k]=v;return this;},json(b){this.body=plain(b);return this;}};}
async function fixture(){
 const h={stages:new Map(),objects:new Map(),writes:[],reads:[],queries:[],hidden:false,ready:true,member:true,failFinish:false,loseUpload:false,resolveCalls:0,
  seats:[{id:SEAT,user_id:ACTOR,verse_id:VERSE,versetype:KEY,deactivated_at:null},{id:SEAT+1,user_id:ACTOR+1,verse_id:VERSE,versetype:KEY,deactivated_at:null}],
  members:[{thread_id:THREAD,subaccount_id:SEAT},{thread_id:THREAD,subaccount_id:SEAT+1}],threads:[{id:THREAD,verse_type:KEY}],blocks:[],verse:{verse_id:VERSE,status:'active'}};
 const db={from(table){
  const filters=[],calls=[];let single=false,limit=Infinity,counted=false;
  const q={select(fields,opts){calls.push(['select',fields,opts]);counted=opts?.count==='exact';return q;},eq(k,v){filters.push(r=>r[k]===v);return q;},neq(k,v){filters.push(r=>r[k]!==v);return q;},is(k,v){filters.push(r=>r[k]===v);return q;},in(k,vs){calls.push(['in',k,vs]);filters.push(r=>vs.includes(r[k]));return q;},limit(n){limit=n;return q;},maybeSingle(){single=true;return q;},or(expression){
   calls.push(['or',expression]);const m=expression.match(/^and\(user_id\.eq\.(\d+),blocked_user_id\.in\.\(([\d,]+)\)\),and\(blocked_user_id\.eq\.(\d+),user_id\.in\.\(([\d,]+)\)\)$/);
   assert(m,'unexpected block expression '+expression);assert.equal(m[1],m[3]);assert.equal(m[2],m[4]);const a=Number(m[1]),bs=m[2].split(',').map(Number);
   filters.push(r=>(r.user_id===a&&bs.includes(r.blocked_user_id))||(r.blocked_user_id===a&&bs.includes(r.user_id)));return q;
  },then(resolve,reject){
   h.reads.push(table);h.queries.push({table,calls});
   let data=table==='media_upload_stages'?[...h.stages.values()]:table==='dm_members'?h.members:table==='verse_sub_accounts'?h.seats:table==='dm_threads'?h.threads:table==='user_blocks'?h.blocks:null;
   assert(data,'unexpected table '+table);data=data.filter(r=>filters.every(f=>f(r))).map(r=>({...r}));let count=data.length;
   if(table==='dm_members'&&counted){if(h.missingCount)count=null;if(h.truncated)data=data.slice(0,1);}
   if(table==='verse_sub_accounts'&&calls.some(c=>c[0]==='in')){if(h.ownerDuplicate)data=[data[0],data[0]];if(h.ownerWrongId&&data.length)data[0].id=999999;}
   data=data.slice(0,limit);const fault=h.errorTable===table;
   return Promise.resolve({data:fault?null:single?data[0]||null:data,count:counted?count:null,error:fault?new Error('isolated read failure'):null}).then(resolve,reject);
  }};return q;
 },async rpc(name,a){
  if(name==='account_is_hidden')return {data:h.hidden};h.writes.push(name);
  if(name==='reserve_media_upload_v1'){
   const wanted={request_key:a.p_request_key,owner_user_id:a.p_owner,bucket:a.p_bucket,authority:a.p_authority,intended_audience:a.p_audience,intended_use:a.p_intent,sha256:a.p_sha256,size_bytes:a.p_size,mime_type:a.p_mime};
   const old=h.stages.get(a.p_request_key);
   if(old&&Object.entries(wanted).some(([k,v])=>old[k]!==v))return {error:new Error('media_upload_key_conflict')};
   if(old&&(['cleanup','cleaned'].includes(old.status)||(old.status!=='published'&&Date.parse(old.expires_at)<=Date.now())))return {error:new Error('media_upload_expired')};
   if(!old)h.stages.set(a.p_request_key,{...wanted,id:crypto.randomUUID(),object_id:crypto.randomUUID(),object_key:a.p_key,status:'reserved',expires_at:new Date(Date.now()+86400000).toISOString()});
   return {data:{...h.stages.get(a.p_request_key)}};
  }
  assert.equal(name,'finish_media_upload_v1');if(h.failFinish)return {error:new Error('isolated lost completion')};const r=[...h.stages.values()].find(x=>x.id===a.p_id);assert.equal(r.sha256,a.p_sha256);assert.equal(h.objects.get(r.object_key).length,r.size_bytes);r.status='stored';return {};
 },storage:{async getBucket(){return {data:{public:false}};},from(){return {async upload(key,bytes,o){assert.equal(o.upsert,false);h.writes.push('upload');if(h.objects.has(key))return {error:new Error('exists')};h.objects.set(key,Buffer.from(bytes));return {error:h.loseUpload?new Error('lost'):null};},async download(key){h.reads.push('download');const b=h.objects.get(key);return {data:b?{arrayBuffer:async()=>b}:null};}};}}};

 const noop=()=>{};
 const external={zod:{z:zod.z},'backend-logic/shared/db.js':{supabase:db},'backend-logic/shared/supabaseAdmin.js':{supabaseAdmin:db},
 'backend-logic/shared/logger.js':{logger:{info:noop,warn:noop,error:noop}},'backend-logic/shared/schemaCapabilities.js':{columnAvailable:async()=>h.ready,tableAvailable:async()=>h.ready},
 'backend-logic/verseArch/verseModel.js':{
  fetchSubAccountUser:async(user,key,verse)=>{h.resolveCalls++;if(h.resolveError)throw Error('membership read failure');if(h.revokeAfterFirst&&h.resolveCalls>1)return null;return h.forceSeat||h.seats.find(s=>s.user_id===user&&s.versetype===key&&s.verse_id===verse)||null;},
  fetchVerseById:async id=>h.verse?.verse_id===id?h.verse:null,
  isSubAccMemberOfThread:async({threadId,subAccId})=>{if(h.memberError)throw Error('membership read failure');return h.member&&h.members.some(m=>m.thread_id===threadId&&m.subaccount_id===subAccId);}
 }};
 const context=vm.createContext({Buffer,TextDecoder,URL,URLSearchParams,process:{env:{RORA_VERIFIER_KEY_ACTIVE:'fixture',RORA_VERIFIER_KEY_FIXTURE:Buffer.alloc(32,17).toString('base64'),RORA_PUBLIC_MEDIA_ORIGIN:'https://api.example.test'},execPath:process.execPath},setTimeout,clearTimeout});
 const modules=new Map();
 function get(id){
  if(modules.has(id))return modules.get(id);let m;
  if(external[id]){const e=external[id];m=new vm.SyntheticModule(Object.keys(e),function(){for(const [k,v]of Object.entries(e))this.setExport(k,v);},{context,identifier:id});}
  else if(id.startsWith('node:')||['crypto','path','url','fs/promises'].includes(id)){const e=nativeRequire(id);m=new vm.SyntheticModule([...new Set(['default',...Object.keys(e)])],function(){this.setExport('default',e);for(const [k,v]of Object.entries(e))this.setExport(k,v);},{context,identifier:id});}
  else {assert(real.has(id),'unplanned module '+id);const s=git(id);hashes[id]=sha(s);m=new vm.SourceTextModule(s,{context,identifier:id,initializeImportMeta:meta=>{meta.url='file:///isolated/'+id;}});}
  modules.set(id,m);return m;
 }

 const entry=new vm.SourceTextModule("export * as attachments from './services/lookIntoMessageAttachments.js'; export * as access from './services/lookIntoMessageAccess.js';",{context,identifier:'backend-logic/roraArch/review-entry.js'});
 await entry.link((s,r)=>get(s.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(r.identifier),s)):s));await entry.evaluate();
 const {attachments,access}=entry.namespace;
 const req=(overrides={})=>({user:{id:ACTOR},params:{verseKey:KEY,threadId:THREAD,uploadId:BATCH,slot:'0'},query:{verseId:String(VERSE)},body:{source:source()},file:{buffer:video(),size:64,mimetype:'video/mp4',originalname:'transport.mp4'},...overrides});
 const upload=async(overrides={})=>{const r=response();await attachments.stageLookIntoMessageAttachment(req(overrides),r);return r;};
 const status=async(overrides={})=>{const r=response();await attachments.getLookIntoMessageAttachmentStatus(req(overrides),r);return r;};
 const block=()=>access.assertLookIntoDmSendAllowed({userId:ACTOR,threadId:THREAD,subaccountId:SEAT});
 return {h,db,req,upload,status,access,attachments,block};
}
async function test(name,fn){try{await fn();rows.push({name,pass:true});}catch(e){rows.push({name,pass:false,error:String(e.stack)});throw e;}finally{fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify({source:SOURCE,node:process.version,passed:rows.every(r=>r.pass),count:rows.length,tests:rows,sourceHashes:hashes,zodReceiptSha256:sha(fs.readFileSync(path.join(ZOD,'zod-source-receipt.json'))),method:'Exact Git access/resolver, file stage/status, source schema, private staging, structural byte preparation and admission. Locked Zod. Synthetic persistence/model/auth boundaries; no HTTP, real database, playback, network or device.'},null,2)+'\n');}}
await test('stage and status bind canonical persona/Verse/thread and return original filename without object locator',async()=>{
 const f=await fixture();const up=await f.upload();assert.equal(up.statusCode,201);assert.equal(up.body.attachment.source.name,source().name);const r=[...f.h.stages.values()][0];assert(r.object_key.startsWith(`verse-dm/${KEY}/${VERSE}/${THREAD}/${SEAT}/${ACTOR}/staged-v1/${BATCH}/`));assert.equal(r.authority,'owned');assert.equal(r.intended_audience,'owner');const writes=[...f.h.writes];const status=await f.status();assert.deepEqual(status.body,up.body);assert.equal(status.headers['Cache-Control'],'no-store');assert.deepEqual(f.h.writes,writes);assert(!f.h.reads.includes('download'));assert(!/object_key|storageBucket|\/media\//.test(JSON.stringify(status.body)));
});
await test('two exact old block-check error paths continue; candidate block-check region refuses both',async()=>{
 const service='backend-logic/roraArch/services/lookIntoService.js';const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 for(const revision of [PRIOR,SOURCE])for(const code of ['42703','PGRST000']){
  const s=git(service,revision),start=s.indexOf('    // Block check: look up other thread members'),end=s.indexOf('    // Media is admitted privately',start);assert(start>0&&end>start);
  const f=await fixture();f.h.errorTable='dm_members';const db={from(){const q={select(){return q;},eq(){return q;},neq(){return q;},limit(){return Promise.resolve({data:null,error:{code,message:'isolated read failure'}});}};return q;}};
  const check=new AsyncFunction('supabase','userId','threadId','sa','blockModel','logger','res','assertLookIntoDmSendAllowed',s.slice(start,end)+'\nreturn res.status(200).json({continued:true});');
  const r=response();await check(db,ACTOR,THREAD,{id:SEAT},{isBlocked:async()=>{throw Error('unexpected block lookup');}},{warn(){}},r,f.access.assertLookIntoDmSendAllowed);
  assert.equal(r.statusCode,revision===PRIOR?200:403);if(revision===SOURCE)assert.equal(r.body.code,'block_check_unavailable');assert.equal(f.h.writes.length,0);
 }
});
await test('outgoing and incoming blocks deny stages and status; restriction permits stage',async()=>{
 for(const direction of ['out','in','restrict']){const f=await fixture();f.h.blocks=[{id:1,kind:direction==='restrict'?'restrict':'block',user_id:direction==='in'?ACTOR+1:ACTOR,blocked_user_id:direction==='in'?ACTOR:ACTOR+1}];if(direction==='restrict')assert.equal((await f.upload()).statusCode,201);else{assert.equal((await f.upload()).body.code,'blocked_user');assert.equal((await f.status()).body.code,'blocked_user');assert.equal(f.h.writes.length,0);}}
});
await test('member, owner and block read failures deny without storage',async()=>{
 for(const table of ['dm_members','verse_sub_accounts','user_blocks']){const f=await fixture();f.h.errorTable=table;assert.equal((await f.upload()).body.code,'block_check_unavailable');assert.equal((await f.status()).body.code,'block_check_unavailable');assert.equal(f.h.writes.length,0);}
});
await test('missing exact count, truncated rows, unresolved/duplicate/wrong owners fail closed',async()=>{
 for(const mode of ['missingCount','truncated','missingOwner','ownerDuplicate','ownerWrongId','invalidOwner']){const f=await fixture();f.h.members.push({thread_id:THREAD,subaccount_id:SEAT+2});f.h.seats.push({id:SEAT+2,user_id:ACTOR+2});if(mode==='missingOwner')f.h.seats.pop();else if(mode==='invalidOwner')f.h.seats[1].user_id='bad';else f.h[mode]=true;await assert.rejects(f.block(),e=>e.code==='block_check_unavailable');assert.equal(f.h.writes.length,0);}
});
await test('complete zero-peer read permits; 1000 peers checked in ten batches; 1001 fails closed',async()=>{
 const f=await fixture();f.h.members=f.h.members.slice(0,1);await f.block();assert(!f.h.queries.some(q=>q.table==='user_blocks'));
 for(let i=0;i<1000;i++){f.h.members.push({thread_id:THREAD,subaccount_id:100000+i});f.h.seats.push({id:100000+i,user_id:200000+i});}await f.block();const batches=f.h.queries.filter(q=>q.table==='verse_sub_accounts').flatMap(q=>q.calls.filter(c=>c[0]==='in').map(c=>c[2].length));assert.deepEqual(batches,Array(10).fill(100));f.h.members.push({thread_id:THREAD,subaccount_id:999999});await assert.rejects(f.block(),e=>e.code==='block_check_unavailable');
});
await test('block beyond ten peers and at owner-batch boundary is enforced',async()=>{
 const f=await fixture();for(let i=0;i<100;i++){f.h.members.push({thread_id:THREAD,subaccount_id:100000+i});f.h.seats.push({id:100000+i,user_id:200000+i});}f.h.blocks.push({id:1,kind:'block',user_id:200099,blocked_user_id:ACTOR});await assert.rejects(f.block(),e=>e.code==='blocked_user');assert.deepEqual(f.h.queries.filter(q=>q.table==='verse_sub_accounts').flatMap(q=>q.calls.filter(c=>c[0]==='in').map(c=>c[2].length)),[100,1]);
});
await test('malformed route, missing self Verse and mismatched persona never reach storage',async()=>{
 const f=await fixture();for(const p of [{slot:'3'},{slot:'00'},{threadId:'1'},{uploadId:'bad'},{verseKey:'BAD'}])assert.equal((await f.upload({params:{...f.req().params,...p}})).statusCode,400);
 for(const v of ['01','1.5','9007199254740992',['90001']])assert.equal((await f.upload({query:{verseId:v}})).statusCode,400);
 assert.equal((await f.upload({query:{}})).body.code,'self_verse_verse_id_required');
 const initial={...f.h.seats[0]};for(const patch of [{user_id:ACTOR+1},{verse_id:VERSE+1},{versetype:'anime'},{deactivated_at:'2026-01-01'},{id:0}]){f.h.forceSeat={...initial,...patch};assert.equal((await f.upload()).body.code,'attachment_target_unavailable');}assert.equal(f.h.writes.length,0);
});
await test('account uncertainty, inactive Verse, thread mismatch and membership loss deny writes',async()=>{
 for(const change of ['hidden','nullHidden','archived','wrongThreadType','member','memberError','resolveError','threadReadError']){const f=await fixture();if(change==='hidden')f.h.hidden=true;else if(change==='nullHidden')f.h.hidden=null;else if(change==='archived')f.h.verse.status='archived';else if(change==='wrongThreadType')f.h.threads[0].verse_type='anime';else if(change==='member')f.h.member=false;else if(change==='threadReadError')f.h.errorTable='dm_threads';else f.h[change]=true;assert((await f.upload()).statusCode>=400,change);assert((await f.status()).statusCode>=400,change);assert.equal(f.h.writes.length,0);}
});
await test('predefined lookup remains supported and supplied Verse must match its actual identity',async()=>{
 const f=await fixture();for(const s of f.h.seats){s.versetype='anime';s.verse_id=null;}f.h.threads[0].verse_type='anime';const params={...f.req().params,verseKey:'anime'};assert.equal((await f.upload({params,query:{}})).statusCode,201);assert.equal((await f.status({params,query:{verseId:'90001'}})).body.code,'attachment_target_unavailable');
});
await test('post-body membership revocation and newly added block are rechecked',async()=>{
 for(const mode of ['membership','block']){const f=await fixture();let next=false;await f.attachments.authorizeLookIntoMessageUpload(f.req(),response(),()=>{next=true;});assert(next);if(mode==='membership')f.h.member=false;else f.h.blocks.push({id:1,kind:'block',user_id:ACTOR,blocked_user_id:ACTOR+1});assert.equal((await f.upload()).statusCode,403);assert.equal(f.h.writes.length,0);}
});
await test('retry retains one object; rename and changed source bytes conflict at same slot',async()=>{
 const f=await fixture();assert.equal((await f.upload()).statusCode,201);assert.equal((await f.upload()).statusCode,201);assert.equal(f.h.objects.size,1);assert.equal(f.h.writes.filter(x=>x==='upload').length,1);assert.equal((await f.upload({body:{source:source('renamed.mp4')}})).body.code,'media_upload_key_conflict');const b=video();b[30]=1;assert.equal((await f.upload({body:{source:{...source(),sha256:sha(b)}},file:{...f.req().file,buffer:b}})).body.code,'media_upload_key_conflict');assert.equal(f.h.stages.size,1);
});
await test('account, persona, Verse, thread, batch and slot are distinct status namespaces',async()=>{
 const f=await fixture();await f.upload();const writes=[...f.h.writes];assert.deepEqual((await f.status({user:{id:ACTOR+1}})).body,{state:'absent'});
 for(const p of [{slot:'1'},{uploadId:'13000000-4444-4444-8888-000000000002'}])assert.deepEqual((await f.status({params:{...f.req().params,...p}})).body,{state:'absent'});
 const t='12000000-4444-4444-8888-000000000002';f.h.threads.push({id:t,verse_type:KEY});f.h.members.push({thread_id:t,subaccount_id:SEAT});assert.deepEqual((await f.status({params:{...f.req().params,threadId:t}})).body,{state:'absent'});
 f.h.seats[0].verse_id=VERSE+1;f.h.verse.verse_id=VERSE+1;assert.deepEqual((await f.status({query:{verseId:String(VERSE+1)}})).body,{state:'absent'});
 f.h.seats[0].verse_id=VERSE;f.h.verse.verse_id=VERSE;f.h.seats[0].id=SEAT+10;f.h.members[0].subaccount_id=SEAT+10;assert.deepEqual((await f.status()).body,{state:'absent'});assert.deepEqual(f.h.writes,writes);
});
await test('lost upload and finish remain reserved on safe read; exact retry recovers without second object',async()=>{
 const f=await fixture();f.h.loseUpload=f.h.failFinish=true;assert.equal((await f.upload()).statusCode,503);const writes=[...f.h.writes];assert.deepEqual((await f.status()).body,{state:'reserved'});assert.deepEqual(f.h.writes,writes);f.h.failFinish=false;assert.equal((await f.upload()).statusCode,201);assert.equal(f.h.objects.size,1);
});
await test('source schema, digest, length, MIME and actual sniffing reject forged inputs before storage',async()=>{
 const f=await fixture();for(const patch of [{name:'../x.mp4'},{name:'x\n.mp4'},{size:0},{size:50000001},{sha256:'invalid'},{url:'https://example.test/x'}])assert.equal((await f.upload({body:{source:{...source(),...patch}}})).statusCode,400);
 for(const patch of [{size:65},{sha256:'f'.repeat(64)},{type:'image/png'}])assert.equal((await f.upload({body:{source:{...source(),...patch}}})).body.code,'invalid_media_bytes');
 const b=Buffer.alloc(64);assert.equal((await f.upload({body:{source:{...source(),sha256:sha(b)}},file:{...f.req().file,buffer:b}})).body.code,'invalid_media_bytes');f.h.ready=false;assert.equal((await f.upload()).body.code,'media_uploads_paused');assert.equal(f.h.writes.length,0);
});
await test('unreadable, corrupt and expired stage never becomes success; published requires reconciliation',async()=>{
 const f=await fixture();assert.deepEqual((await f.status()).body,{state:'absent'});await f.upload();const writes=[...f.h.writes];f.h.errorTable='media_upload_stages';assert.equal((await f.status()).statusCode,503);f.h.errorTable=null;const row=[...f.h.stages.values()][0],original={...row};
 for(const change of [{bucket:'public'},{authority:'resource'},{intended_audience:'public'},{object_id:'bad'},{object_key:'other/file'},{mime_type:'image/png'},{size_bytes:50000001},{sha256:'bad'},{intended_use:'other:video'}]){Object.assign(row,original,change);assert.equal((await f.status()).body.code,'media_upload_key_conflict');}
 Object.assign(row,original,{expires_at:new Date(0).toISOString()});assert.equal((await f.status()).body.code,'media_upload_expired');row.status='published';assert.deepEqual((await f.status()).body,{state:'published',reconciliationRequired:true});row.status='cleanup';assert.equal((await f.status()).body.code,'media_upload_expired');assert.deepEqual(f.h.writes,writes);
});
process.stdout.write(JSON.stringify({passed:true,cases:rows.length,source:SOURCE})+'\n');
