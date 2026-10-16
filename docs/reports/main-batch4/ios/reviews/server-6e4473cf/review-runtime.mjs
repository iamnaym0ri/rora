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
const SOURCE='6e4473cf7479849635d1fb70916191b49c46709a';
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const plain=x=>JSON.parse(JSON.stringify(x));
const git=p=>execFileSync('git',['show',SOURCE+':'+p],{cwd:ROOT,encoding:'utf8'});
const nativeRequire=createRequire(import.meta.url);
const sources=JSON.parse(fs.readFileSync(path.join(HERE,'private/zod-sources.json')));
const receipt=JSON.parse(fs.readFileSync(path.join(HERE,'zod-source-receipt.json')));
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
 'roraArch/services/mainMessageAttachments.js','roraArch/services/messagingService.js','roraArch/schemas/messageAttachmentSchema.js','roraArch/schemas/sendMessageSchema.js',
 'roraArch/reliability/operationIdentity.js','shared/protectedData.js','shared/stagedMediaUpload.js','shared/uploadBytes.js','shared/uploadByteLimits.js','shared/mediaClasses.js','shared/mediaErrors.js','shared/mediaAdmission.js',
 'mediaArch/mediaReference.js','mediaArch/mediaContract.js','verseArch/channelHub/attachments/attachmentInspection.js',
].map(p=>'backend-logic/'+p));
const hashes={};const rows=[];
const OP='c0a60000-4444-4444-8888-000000000001',ACTOR=70001,THREAD='12001';
const video=()=>{const b=Buffer.alloc(64);b.writeUInt32BE(16);b.write('ftyp',4);b.write('isom',8);b.writeUInt32BE(48,16);b.write('mdat',20);return b;};
const source=(name='Original café.mp4')=>({name,type:'video/mp4',size:64,sha256:sha(video())});
const attachment=(slot=0,name)=>({slot,source:source(name)});
function response(){return {statusCode:200,headers:{},status(n){this.statusCode=n;return this;},set(k,v){this.headers[k]=v;return this;},json(b){this.body=plain(b);return this;}};}
async function fixture(){
 const h={stages:new Map(),objects:new Map(),receipts:[],messages:[],writes:[],reads:[],effects:[],member:true,blocked:false,hidden:false,ready:true,receiptError:false,cancelled:false,failFinish:false,loseUpload:false,insertError:null,permissionCalls:0};
 const db={from(table){
  const predicates=[];let single=false;
  const q={select(){return q;},eq(k,v){predicates.push(r=>r[k]===v);return q;},in(k,vs){predicates.push(r=>vs.includes(r[k]));return q;},maybeSingle(){single=true;return q;},then(resolve,reject){
   h.reads.push(table);let data=table==='media_upload_stages'?[...h.stages.values()]:table==='client_operation_receipts'?h.receipts:table==='main_messages'?h.messages:table==='client_operation_tombstones'?(h.cancelled?[{user_id:ACTOR,kind:'main_message',operation_id:OP}]:[]):null;
   assert(data,'unexpected DB table '+table);data=data.filter(r=>predicates.every(p=>p(r))).map(r=>({...r}));
   return Promise.resolve({data:single?data[0]||null:data,error:h.receiptError&&table==='client_operation_receipts'?new Error('isolated receipt offline'):null}).then(resolve,reject);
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
 const noop=()=>{};const unused=()=>{throw Error('unexpected fixture boundary');};
 const models={async getThreadForUser(userId,threadId){h.permissionCalls++;if(h.memberError)throw Error('authority unavailable');return h.member&&!(h.revokeAfterFirst&&h.permissionCalls>1)?{thread:{id:threadId,kind:'dm',participants:[{userId},{userId:70009}]}}:null;},
  async addMessage(a){h.writes.push('insert');h.insertArgs=a;if(h.insertError)throw h.insertError;assert(a.held);const row={id:50001,thread_id:a.threadId,sender_id:a.senderUserId,body:a.body,meta:a.meta,attachments:a.meta.attachments,visible_at:null,created_at:new Date().toISOString()};h.messages.push(row);h.receipts.push({user_id:ACTOR,kind:'main_message',operation_id:a.operation.id,request_hash:a.operation.requestHash,result_id:row.id,created_at:row.created_at});for(const s of h.stages.values())s.status='published';return row;},
  async findMessageForParticipant({messageId}){return h.messages.find(m=>m.id===Number(messageId))||null;},async markThreadRead(){h.effects.push('sender-read');},reopenAllSeats(){h.effects.push('recipient-reopen');return Promise.resolve();},visibleAtOf:r=>r.visible_at};
 const stubs={
  zod:{z:zod.z},'shared/supabaseAdmin.js':{supabaseAdmin:db},'shared/db.js':{supabase:db},'shared/logger.js':{logger:{info:noop,warn:noop,error:noop}},'shared/schemaCapabilities.js':{columnAvailable:async()=>h.ready,tableAvailable:async()=>h.ready},
  'roraArch/models/messagingModel.js':models,'roraArch/models/blockModel.js':{isBlocked:async()=>{if(h.blockError)throw Error('block read offline');return h.blocked;},filterRestrictorsOf:async()=>[]},
  'roraArch/services/mainPostAccess.js':{refreshSharedPostMessages:async x=>x,sharedPostId:()=>null,accessiblePostReference:async()=>true},
  'mediaArch/mediaInvalidation.js':{requireMediaPurgeCheckpoint:unused,runMediaRemovalTask:unused,removeFencedMediaObject:unused},
  'roraArch/models/identityModel.js':{},'roraArch/models/socialModel.js':{},'roraArch/models/verseHubModel.js':{},'roraArch/contracts/directMessagePolicy.js':{checkDirectMessagePolicy:unused},
  'roraArch/models/messageSignalModel.js':{directRecipients:unused,signalUnread:unused},'shared/mediaUpload.js':{uploadToBucket:unused},'shared/resourceStorage.js':{deleteResourceObject:unused},
  'roraArch/services/gifProxyService.js':{parseAndValidateGif:()=>({gif:null})},'moderationArch/moderationHooks.js':{moderateMainDm:async()=>h.effects.push('moderation'),filterMainMessages:async x=>x},
  'mediaArch/mediaProjection.js':{canonicalizeMediaDeep:x=>x,projectMediaDeep:x=>x,projectMediaItem:x=>x},'shared/externalMediaImport.js':{fetchAllowlistedGif:unused},
  'shared/mediaWorkerDispatch.js':{requestMediaWorkerDispatch:()=>h.effects.push('dispatch')},'roraArch/models/mediaAdmissionModel.js':{admitSlotMedia:unused,latestAdmission:async()=>null},
  'roraArch/services/mediaReleaseDrainer.js':{noteMediaAdmissionPending:()=>h.effects.push('pending')},
 };
 const external=Object.fromEntries(Object.entries(stubs).map(([k,v])=>[k==='zod'?k:'backend-logic/'+k,v]));
 const context=vm.createContext({Buffer,TextDecoder,URL,URLSearchParams,process:{env:{RORA_VERIFIER_KEY_ACTIVE:'fixture',RORA_VERIFIER_KEY_FIXTURE:Buffer.alloc(32,17).toString('base64'),RORA_PUBLIC_MEDIA_ORIGIN:'https://api.example.test'},execPath:process.execPath},setTimeout,clearTimeout});
 const modules=new Map();
 function get(id){
  if(modules.has(id))return modules.get(id);let m;
  if(external[id]){const e=external[id];m=new vm.SyntheticModule(Object.keys(e),function(){for(const [k,v]of Object.entries(e))this.setExport(k,v);},{context,identifier:id});}
  else if(id.startsWith('node:')||['crypto','path','url','fs/promises'].includes(id)){const e=nativeRequire(id);m=new vm.SyntheticModule([...new Set(['default',...Object.keys(e)])],function(){this.setExport('default',e);for(const [k,v]of Object.entries(e))this.setExport(k,v);},{context,identifier:id});}
  else {assert(real.has(id),'unplanned module '+id);const s=git(id);hashes[id]=sha(s);m=new vm.SourceTextModule(s,{context,identifier:id,initializeImportMeta:meta=>{meta.url='file:///isolated/'+id;}});}
  modules.set(id,m);return m;
 }
 const entry=new vm.SourceTextModule("export * as attachments from './services/mainMessageAttachments.js'; export * as messaging from './services/messagingService.js'; export * as schema from './schemas/sendMessageSchema.js'; export * as operations from './reliability/operationIdentity.js';",{context,identifier:'backend-logic/roraArch/review-entry.js'});
 await entry.link((s,r)=>get(s.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(r.identifier),s)):s));await entry.evaluate();
 const {attachments,messaging,schema,operations}=entry.namespace;
 const req=(slot=0,descriptor=source(),overrides={})=>({user:{id:ACTOR},params:{threadId:THREAD,operationId:OP,slot:String(slot)},body:{source:descriptor},file:{buffer:video(),size:64,mimetype:'video/mp4',originalname:'transport-name.mp4'},...overrides});
 const upload=async(slot=0,descriptor=source(),overrides={})=>{const r=response();await attachments.stageMainMessageAttachment(req(slot,descriptor,overrides),r);return r;};
 const status=async(slot=0,descriptor=source(),overrides={})=>{const r=response();await attachments.getMainMessageAttachmentStatus(req(slot,descriptor,overrides),r);return r;};
 const commit=async(items=[attachment()],extra={},key=OP)=>{const r=response();const body=schema.sendStagedMessageSchema.parse({threadId:THREAD,text:'',stagedAttachments:items,...extra});await messaging.sendMessage({user:{id:ACTOR},params:{},headers:key?{'idempotency-key':key}:{},body},r);return r;};
 return {h,db,attachments,messaging,schema,operations,req,upload,status,commit};
}
async function test(name,fn){try{await fn();rows.push({name,pass:true});}catch(e){rows.push({name,pass:false,error:String(e.stack)});throw e;}finally{fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify({source:SOURCE,node:process.version,passed:rows.every(r=>r.pass),count:rows.length,tests:rows,sourceHashes:hashes,zodReceiptSha256:sha(fs.readFileSync(path.join(HERE,'zod-source-receipt.json'))),method:'Exact Git services, schemas, staging, structural video preparation, operation fingerprint and media admission. Actual locked Zod. Injected DB/storage/authority/projection/effects; no HTTP, decoder, live transaction, network or phone.'},null,2)+'\n');}}
await test('three stages resolve through real send service to one held message in selected order',async()=>{
 const f=await fixture();for(let i=0;i<3;i++)assert.equal((await f.upload(i,source('Original '+i+'.mp4'))).statusCode,201);
 const a=[2,0,1].map(i=>attachment(i,'Original '+i+'.mp4'));const r=await f.commit(a);assert.equal(r.statusCode,201);assert.equal(f.h.messages.length,1);assert.equal(f.h.writes.filter(x=>x==='upload').length,3);assert(f.h.insertArgs.held);assert.equal(f.h.insertArgs.meta.mediaAdmission.objects.length,3);assert.deepEqual(plain(f.h.insertArgs.meta.attachments.map(x=>x.name)),['Original 2.mp4','Original 0.mp4','Original 1.mp4']);assert(!f.h.effects.includes('recipient-reopen'));assert.equal(f.h.effects.filter(x=>x==='dispatch').length,1);
});
await test('same operation receipt wins over expired/published stages with no repeated writes or effects',async()=>{
 const f=await fixture();await f.upload();await f.commit();for(const s of f.h.stages.values())s.expires_at=new Date(0).toISOString();const writes=[...f.h.writes],effects=[...f.h.effects],reads=f.h.reads.filter(x=>x==='media_upload_stages').length;assert.equal((await f.commit()).statusCode,201);assert.deepEqual(f.h.writes,writes);assert.deepEqual(f.h.effects,effects);assert.equal(f.h.reads.filter(x=>x==='media_upload_stages').length,reads);
});
await test('changed name, selection order, text or thread conflicts with the original commit fingerprint',async()=>{
 const f=await fixture();await f.upload();await f.upload(1);const a=[attachment(),attachment(1)];await f.commit(a);
 for(const [items,extra]of [[[attachment(0,'renamed.mp4'),attachment(1)],{}],[[...a].reverse(),{}],[a,{text:'changed'}],[a,{threadId:'12002'}]]){const r=await f.commit(items,extra);assert.equal(r.statusCode,409);assert.equal(r.body.code,'idempotency_conflict');}assert.equal(f.h.messages.length,1);
});
await test('stage retry preserves object; changing source or filename conflicts without another allocation',async()=>{
 const f=await fixture();await f.upload();await f.upload();assert.equal(f.h.objects.size,1);assert.equal(f.h.writes.filter(x=>x==='upload').length,1);assert.equal((await f.upload(0,source('renamed.mp4'))).body.code,'media_upload_key_conflict');assert.equal(f.h.stages.size,1);
});
await test('safe status reconstructs lost success without writes or storage downloads',async()=>{
 const f=await fixture();const a=await f.upload();const writes=[...f.h.writes];const r=await f.status();assert.equal(r.headers['Cache-Control'],'no-store');assert.deepEqual(r.body,a.body);assert.deepEqual(f.h.writes,writes);assert(!f.h.reads.includes('download'));assert(!/object_key|storageBucket|\/media\//.test(JSON.stringify(r.body)));
});
await test('reserved stage cannot commit; uncertain completion recovers under same key and bytes',async()=>{
 const f=await fixture();f.h.loseUpload=f.h.failFinish=true;assert.equal((await f.upload()).statusCode,503);const writes=[...f.h.writes];assert.equal((await f.status()).body.state,'reserved');assert.deepEqual(f.h.writes,writes);assert.equal((await f.commit()).statusCode,503);assert.equal(f.h.messages.length,0);f.h.failFinish=false;assert.equal((await f.upload()).statusCode,201);assert.equal(f.h.objects.size,1);assert.equal((await f.commit()).statusCode,201);
});
await test('account, thread, operation and slot cannot borrow another stage',async()=>{
 const f=await fixture();await f.upload();const op={id:OP,kind:'main_message',userId:ACTOR};
 for(const change of [{userId:ACTOR+1,operation:{...op,userId:ACTOR+1}},{threadId:'12002'},{operation:{...op,id:'c0a60000-4444-4444-8888-000000000002'}},{attachments:[attachment(1)]}])await assert.rejects(f.attachments.resolveMainMessageAttachments({userId:ACTOR,threadId:THREAD,operation:op,attachments:[attachment()],...change}));
 const r=await f.status(0,source(),{user:{id:ACTOR+1}});assert.equal(r.body.state,'absent');assert.equal(f.h.messages.length,0);
});
await test('pre-parser denial and post-parser authority loss prevent storage',async()=>{
 for(const change of [{member:false},{blocked:true},{hidden:true},{hidden:null},{memberError:true},{blockError:true},{receiptError:true},{cancelled:true}]){const f=await fixture();Object.assign(f.h,change);const r=response();let next=false;await f.attachments.authorizeMainMessageUpload(f.req(),r,()=>{next=true;});assert(!next);assert(r.statusCode>=400);assert.equal(f.h.writes.length,0);}
 const f=await fixture();f.h.revokeAfterFirst=true;let next=false;await f.attachments.authorizeMainMessageUpload(f.req(),response(),()=>{next=true;});assert(next);assert.equal((await f.upload()).statusCode,403);assert.equal(f.h.writes.length,0);
});
await test('source/schema boundaries reject forged paths, URLs, types, sizes and duplicates',async()=>{
 const f=await fixture();for(const change of [{name:'../escape.mp4'},{name:' '},{name:'x\n.mp4'},{name:'x'.repeat(256)},{size:0},{size:50000001},{sha256:'bad'},{type:'application/pdf'},{url:'https://evil.test'}])assert.equal((await f.upload(0,{...source(),...change})).statusCode,400);
 for(const a of [[],[attachment(),attachment()],[0,1,2,3].map(i=>attachment(i)),[{...attachment(),bucket:'public'}]])assert(!f.schema.sendStagedMessageSchema.safeParse({threadId:THREAD,stagedAttachments:a}).success);
 assert(f.schema.sendStagedMessageSchema.safeParse({threadId:THREAD,stagedAttachments:[{slot:2,source:{...source(),size:50000000}}]}).success);assert.equal(f.h.writes.length,0);
});
await test('original digest/byte length/MIME are checked before normalization and storage',async()=>{
 const f=await fixture();for(const change of [{sha256:'f'.repeat(64)},{size:65},{type:'image/png'}])assert.equal((await f.upload(0,{...source(),...change})).body.code,'invalid_media_bytes');assert.equal(f.h.writes.length,0);
});
await test('stage metadata corruption never becomes a commit entitlement',async()=>{
 const f=await fixture();await f.upload();const row=[...f.h.stages.values()][0],original={...row};
 for(const change of [{bucket:'public'},{authority:'resource'},{intended_audience:'public'},{owner_user_id:ACTOR+1},{object_key:'main/other/object'},{object_id:'bad'},{sha256:'bad'},{size_bytes:50000001},{mime_type:'application/pdf'},{intended_use:row.intended_use.replace(':video',':animated_image')}]){Object.assign(row,original,change);const r=await f.commit();assert(r.statusCode>=400,JSON.stringify(change));assert.equal(f.h.messages.length,0);}Object.assign(row,original);
 for(const state of ['cleanup','cleaned']){row.status=state;assert.equal((await f.commit()).body.code,'media_upload_expired');}row.status='stored';row.expires_at=new Date(0).toISOString();assert.equal((await f.commit()).body.code,'media_upload_expired');
});
await test('all stages must resolve before insert; absent second stage cannot create partial message',async()=>{
 const f=await fixture();await f.upload();const r=await f.commit([attachment(),attachment(1)]);assert.equal(r.statusCode,503);assert.equal(f.h.messages.length,0);assert(!f.h.writes.includes('insert'));
});
await test('commit requires operation, current membership, uncancelled operation and private hold capability',async()=>{
 for(const mode of ['operation','membership','cancel','admission']){const f=await fixture();await f.upload();if(mode==='membership')f.h.member=false;if(mode==='cancel')f.h.cancelled=true;if(mode==='admission')f.h.ready=false;const r=await f.commit(undefined,{},mode==='operation'?null:OP);assert(r.statusCode>=400,mode);assert.equal(f.h.messages.length,0);assert(!f.h.writes.includes('insert'));}
});
await test('lost insert outcome stays unknown without recipient effects',async()=>{
 const f=await fixture();await f.upload();f.h.insertError=new TypeError('fetch failed');const r=await f.commit();assert.equal(r.statusCode,503);assert.equal(r.body.code,'outcome_unknown');assert.equal(r.body.definite,undefined);assert.equal(f.h.effects.length,0);
});
await test('legacy schema strips staged data; dedicated schema requires it and preserves source identity',async()=>{
 const f=await fixture();const b={threadId:THREAD,text:'text',stagedAttachments:[attachment()]};assert.deepEqual(plain(f.schema.sendMessageSchema.parse(b)),{threadId:THREAD,text:'text'});assert.deepEqual(plain(f.schema.sendStagedMessageSchema.parse(b)),b);assert(!f.schema.sendStagedMessageSchema.safeParse({threadId:THREAD,text:'text'}).success);
});
await test('published stage or committed operation yields reconciliation, never another storage/message write',async()=>{
 const f=await fixture();await f.upload();const row=[...f.h.stages.values()][0];row.status='published';row.expires_at=new Date(0).toISOString();assert.deepEqual((await f.status()).body,{state:'published',reconciliationRequired:true});assert.equal((await f.commit()).statusCode,503);row.status='stored';row.expires_at=new Date(Date.now()+100000).toISOString();await f.commit();const writes=[...f.h.writes];assert.equal((await f.status()).body.code,'operation_already_committed');assert.equal((await f.upload()).body.code,'operation_already_committed');assert.deepEqual(f.h.writes,writes);
});
process.stdout.write(JSON.stringify({passed:true,cases:rows.length,source:SOURCE})+'\n');
