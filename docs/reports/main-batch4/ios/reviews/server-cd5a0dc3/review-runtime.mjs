// Exact Git modules, controlled child processes and injected private storage.
// No image decoder, application route, network, real storage or phone is used.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import vm from 'node:vm';
import path from 'node:path';
import * as url from 'node:url';
import crypto from 'node:crypto';
import fs from 'node:fs';
const SOURCE='cd5a0dc38237317cdf479250c024aa4e3f9cdf96';
const ROOT=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const blob=p=>execFileSync('git',['show',`${SOURCE}:${p}`],{cwd:ROOT,encoding:'utf8'});
const rows=[];
async function check(name,fn){await fn();rows.push({name,pass:true});}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const file=(b,m='image/png')=>({buffer:b,mimetype:m,originalname:'local owner filename.'+(m==='application/pdf'?'pdf':m==='video/mp4'?'mp4':'png'),size:1});
const png=n=>{const b=Buffer.alloc(n);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);return file(b);};
const video=n=>{const b=Buffer.alloc(n);b.writeUInt32BE(16);b.write('ftyp',4);b.write('isom',8);b.writeUInt32BE(n-16,16);b.write('mdat',20);return file(b,'video/mp4');};
const pdf=n=>{const b=Buffer.alloc(n,32);b.write('%PDF-1.7');b.write('%%EOF',n-5);return file(b,'application/pdf');};
async function fixture(){
 const children=[],timers=new Set();let throwSpawn=false;
 const context=vm.createContext({Buffer,TextDecoder,URL,process:{execPath:process.execPath,env:{PATH:process.env.PATH}},
  setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn)});
 const cache=new Map();
 const spawn=(exe,args,opts)=>{
  if(throwSpawn){throwSpawn=false;throw Error('controlled sync spawn failure');}
  assert.equal(exe,process.execPath);assert.equal(args[0],'--max-old-space-size=128');
  assert.deepEqual(Array.from(opts.stdio),['pipe','pipe','ignore']);
  const c=new EventEmitter();c.stdout=new EventEmitter();c.stdin=new EventEmitter();
  c.stdin.end=b=>{c.inputLength=b.length;};c.kills=[];c.kill=s=>{c.kills.push(s);return true;};c.args=Array.from(args);children.push(c);return c;
 };
 const externals={'node:child_process':{spawn},'node:url':url,'node:path':{default:path},'node:crypto':{default:crypto},'backend-logic/shared/supabaseAdmin.js':{supabaseAdmin:{}}};
 async function load(id){
  if(cache.has(id))return cache.get(id);
  let mod;
  if(externals[id]){const exports=externals[id];mod=new vm.SyntheticModule(Object.keys(exports),function(){for(const [k,v] of Object.entries(exports))this.setExport(k,v);},{context,identifier:id});}
  else mod=new vm.SourceTextModule(blob(id),{context,identifier:id,initializeImportMeta:meta=>{meta.url='file:///exact-source/'+id;}});
  cache.set(id,mod);
  await mod.link((specifier,ref)=>load(specifier.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),specifier)):specifier));
  return mod;
 }
 const prep=await load('backend-logic/shared/uploadBytes.js');await prep.evaluate();
 const stage=await load('backend-logic/shared/stagedMediaUpload.js');await stage.evaluate();
 const finish=(i,bytes=Buffer.from('controlled normalized output'),code=0)=>{if(bytes)children[i].stdout.emit('data',bytes);children[i].emit('close',code);};
 return {prep:prep.namespace,stage:stage.namespace,children,timers,finish,timeout:()=>{for(const fn of [...timers])fn();},failSpawn:()=>{throwSpawn=true;}};
}
const reject=(p,code,status)=>assert.rejects(p,e=>{assert.equal(e.code,code);if(status)assert.equal(e.status,status);return true;});
const msg=(f,x,surface='chat')=>f.prep.prepareMessageAttachmentBytes(x,{surface});
await check('actual 50,000,000-byte structural video accepted; N+1 refused without decode',async()=>{
 const f=await fixture();for(const n of [49_999_999,50_000_000]){const x=video(n);await msg(f,x);assert.equal(x.size,n);}await reject(msg(f,video(50_000_001)),'file_too_large',400);assert.equal(f.children.length,0);
});
await check('legacy entry stays inclusive12MiB despite file/call profile forgery and cached message preparation',async()=>{
 const f=await fixture();const x=video(12_582_913);x.profile='message';x.maxBytes=50_000_000;await msg(f,x);await reject(f.prep.prepareUploadBytes(x,{profile:'message',maxBytes:50_000_000}),'file_too_large',400);await f.prep.prepareUploadBytes(video(12_582_912));
});
await check('message surface/type selection gates before cache, documents stay Hub-only',async()=>{
 const f=await fixture();const x=pdf(50_000_000);const name=x.originalname;await msg(f,x,'channelHub');assert.equal(x.size,50_000_000);assert.equal(x.originalname,name);await reject(msg(f,x),'unsupported_media_type',400);
 for(const s of [undefined,'','profileImage','resource','constructor',50000000])await reject(f.prep.prepareMessageAttachmentBytes(video(32),{surface:s}),'unsupported_media_type',400);
 await reject(msg(f,video(32),'channelHub'),'unsupported_media_type');
});
await check('MIME and buffer replacement invalidate prepared cache',async()=>{
 const f=await fixture();const x=pdf(80);await msg(f,x,'channelHub');x.mimetype='video/mp4';await reject(msg(f,x),'invalid_media_bytes',400);const y=video(64);await msg(f,y);y.buffer=Buffer.from('invalid');await reject(msg(f,y),'invalid_media_bytes',400);
});
await check('legacy and message requests share exactly62,914,560 input bytes across active/queued decoders',async()=>{
 const f=await fixture();const a=msg(f,png(50_000_000));const b=f.prep.prepareUploadBytes(png(12_582_912));const c=msg(f,png(331_648));await reject(msg(f,png(8)),'image_processing_busy',503);assert.equal(f.children.length,1);f.finish(0);await a;assert.equal(f.children.length,2);f.finish(1);await b;assert.equal(f.children.length,3);f.finish(2);await c;assert.equal(f.timers.size,0);
});
await check('small inputs preserve one active/four waiting count boundary',async()=>{
 const f=await fixture();const p=Array.from({length:5},()=>msg(f,png(8)));await reject(msg(f,png(8)),'image_processing_busy',503);for(let i=0;i<5;i++){assert.equal(f.children.length,i+1);f.finish(i);await p[i];}assert.equal(f.timers.size,0);
});
await check('timeout neither settles nor releases bytes before child close; next worker begins after close',async()=>{
 const f=await fixture();let settled=false;const a=msg(f,png(50_000_000)).catch(e=>{settled=true;return e;});const b=msg(f,png(12_000_000));f.timeout();await Promise.resolve();assert.equal(settled,false);assert.deepEqual(f.children[0].kills,['SIGKILL']);assert.equal(f.children.length,1);await reject(msg(f,png(1_000_000)),'image_processing_busy',503);f.finish(0,null,null);assert.equal((await a).code,'invalid_media_bytes');assert.equal(f.children.length,2);f.finish(1);await b;assert.equal(f.timers.size,0);
});
await check('oversized output is killed and held until close; subsequent output is ignored',async()=>{
 const f=await fixture();const a=msg(f,png(8)).catch(e=>e);const b=msg(f,png(8));f.children[0].stdout.emit('data',Buffer.alloc(50_000_001));assert.deepEqual(f.children[0].kills,['SIGKILL']);assert.equal(f.children.length,1);f.children[0].stdout.emit('data',Buffer.from('late'));f.finish(0,null,0);assert.equal((await a).code,'invalid_media_bytes');assert.equal(f.children.length,2);f.finish(1);await b;
});
await check('legacy output remains12MiB even with message waiting; profile delivered to child',async()=>{
 const f=await fixture();const a=f.prep.prepareUploadBytes(png(8)).catch(e=>e);const b=msg(f,png(8));assert.equal(f.children[0].args.at(-1),'legacy');f.children[0].stdout.emit('data',Buffer.alloc(12_582_913));assert.deepEqual(f.children[0].kills,['SIGKILL']);f.finish(0,null,0);assert.equal((await a).code,'invalid_media_bytes');assert.equal(f.children[1].args.at(-1),'message');f.finish(1);await b;
});
await check('spawn error remains failed even with close0; synchronous spawn failure releases admission',async()=>{
 const f=await fixture();const a=msg(f,png(50_000_000)).catch(e=>e);const b=msg(f,png(8));f.children[0].emit('error',Error('controlled spawn error'));assert.equal(f.children.length,1);f.finish(0);assert.equal((await a).code,'invalid_media_bytes');f.finish(1);await b;f.failSpawn();await assert.rejects(msg(f,png(50_000_000)),/controlled sync spawn failure/);const c=msg(f,png(50_000_000));f.finish(2);await c;assert.equal(f.timers.size,0);
});
await check('empty and nonzero decoder close refuse and leave queue reusable',async()=>{
 const f=await fixture();for(const [bytes,code] of [[null,0],[Buffer.from('partial'),1]]){const i=f.children.length;const a=msg(f,png(8)).catch(e=>e);f.finish(i,bytes,code);assert.equal((await a).code,'invalid_media_bytes');}const b=msg(f,png(8));f.finish(2);await b;
});
function storageFixture(){
 const calls=[],stages=new Map(),objects=new Map();const control={public:false,lost:false,finishFail:false,reserveError:null,storageError:null};
 const client={storage:{getBucket:async()=>{calls.push('bucket');return {data:{public:control.public}};},from:()=>({upload:async(key,bytes,o)=>{calls.push('upload');assert.equal(o.upsert,false);if(control.storageError)return {error:control.storageError};if(objects.has(key))return {error:Error('already exists')};objects.set(key,Buffer.from(bytes));return {error:control.lost?Error('lost'):null};},download:async key=>{calls.push('download');const b=objects.get(key);return {data:b?{arrayBuffer:async()=>b}:null};}})},rpc:async(name,a)=>{calls.push(name);if(name==='reserve_media_upload_v1'){if(control.reserveError)return {error:Error(control.reserveError)};const old=stages.get(a.p_request_key);if(old&&JSON.stringify(old.binding)!==JSON.stringify([a.p_owner,a.p_bucket,a.p_sha256,a.p_size,a.p_audience,a.p_authority,a.p_intent]))return {error:Error('media_upload_key_conflict')};if(!old)stages.set(a.p_request_key,{id:'stage'+stages.size,object_id:'object'+stages.size,object_key:a.p_key,status:'reserved',binding:[a.p_owner,a.p_bucket,a.p_sha256,a.p_size,a.p_audience,a.p_authority,a.p_intent]});return {data:stages.get(a.p_request_key)};}assert.equal(name,'finish_media_upload_v1');if(control.finishFail)return {error:Error('offline')};const s=[...stages.values()].find(s=>s.id===a.p_id);assert.equal(s.binding[2],a.p_sha256);s.status='stored';return {};}};
 return {client,control,calls,stages,objects};
}
const options=x=>({file:x,surface:'chat',ownerId:70001,bucket:'isolated-private',folder:'fixture/messages/70001',authority:'owned',audience:'owner',requestKey:'isolated-attempt:file:0'});
await check('message stage uses normalized bytes/digest, private origin, supplied identity and no overwrite',async()=>{
 const f=await fixture(),s=storageFixture(),x=png(50_000_000);const a=f.stage.stageMessageAttachmentUpload(options(x),s.client);const normalized=Buffer.alloc(12_582_913,42);f.finish(0,normalized);const r=await a;assert.equal(r.bytes,normalized.length);assert.equal(r.sha256,sha(normalized));assert.equal(sha([...s.objects.values()][0]),r.sha256);assert.deepEqual(s.calls,['bucket','reserve_media_upload_v1','upload','finish_media_upload_v1']);assert.equal([...s.stages.values()][0].binding[0],70001);await reject(f.stage.stageMediaUpload(options(x),s.client),'file_too_large',400);
});
await check('private origin and actor/type/size fail before storage publication',async()=>{
 const f=await fixture(),s=storageFixture();for(const [opts,code] of [[{...options(video(32)),ownerId:0},'media_owner_required'],[options(video(50_000_001)),'file_too_large'],[options(pdf(64)),'unsupported_media_type']])await reject(f.stage.stageMessageAttachmentUpload(opts,s.client),code);assert.deepEqual(s.calls,[]);s.control.public=true;await reject(f.stage.stageMessageAttachmentUpload(options(video(32)),s.client),'media_upload_transient',503);assert.deepEqual(s.calls,['bucket']);
});
await check('lost store and finish responses recover same bytes/key with no duplicate object',async()=>{
 const f=await fixture(),s=storageFixture(),opts=options(video(12_582_913));s.control.lost=true;s.control.finishFail=true;await reject(f.stage.stageMessageAttachmentUpload(opts,s.client),'media_upload_transient',503);assert.equal(s.objects.size,1);s.control.finishFail=false;const r=await f.stage.stageMessageAttachmentUpload(opts,s.client);const uploads=s.calls.filter(x=>x==='upload').length;assert.deepEqual(await f.stage.stageMessageAttachmentUpload(opts,s.client),r);assert.equal(s.calls.filter(x=>x==='upload').length,uploads);assert.equal(s.objects.size,1);
});
await check('changed payload or conflicting stored bytes refuses without overwriting',async()=>{
 const f=await fixture(),s=storageFixture(),opts=options(video(64));s.control.finishFail=true;await reject(f.stage.stageMessageAttachmentUpload(opts,s.client),'media_upload_transient');const key=[...s.objects.keys()][0];await reject(f.stage.stageMessageAttachmentUpload({...opts,file:video(65)},s.client),'media_upload_key_conflict',409);s.objects.set(key,Buffer.from('conflict'));s.control.finishFail=false;await reject(f.stage.stageMessageAttachmentUpload(opts,s.client),'media_upload_key_conflict',409);assert.equal(s.objects.get(key).toString(),'conflict');
});
await check('expired reservation, provider413 and busy decoder return typed failures without a successful stage',async()=>{
 const f=await fixture();for(const [kind,code,status] of [['expired','media_upload_expired',410],['size','file_too_large',400]]){const s=storageFixture();if(kind==='expired')s.control.reserveError='media_upload_expired';else s.control.storageError={status:400,statusCode:'413'};await reject(f.stage.stageMessageAttachmentUpload(options(video(64)),s.client),code,status);assert.equal(s.objects.size,0);assert(!s.calls.includes('finish_media_upload_v1'));}
 const s=storageFixture();const a=msg(f,png(50_000_000));await assert.rejects(f.stage.stageMessageAttachmentUpload(options(png(50_000_000)),s.client),e=>e.code==='media_upload_transient'&&e.status===503&&e.reason==='image_processing_busy');assert.deepEqual(s.calls,[]);f.finish(0);await a;
});
const sources=['uploadByteLimits.js','uploadBytes.js','stagedMediaUpload.js','mediaClasses.js','mediaErrors.js'].map(p=>'backend-logic/shared/'+p).concat(['backend-logic/verseArch/channelHub/attachments/attachmentInspection.js']);
const result={source:SOURCE,passed:true,count:rows.length,tests:rows,sourceHashes:Object.fromEntries(sources.map(p=>[p,sha(Buffer.from(blob(p)))])),method:'Exact Git ESM with controlled process/timer and isolated registry/storage; no real decoder or HTTP/service execution.',limits:['Signature-only image buffers and controlled normalized output do not prove image decode.','MP4/PDF fixtures are structural, not playback/rendering.','Storage/RPC fixtures do not verify live database access or grants.','No build, install, network, production or social write.']};
fs.writeFileSync(new URL('./runtime-checks.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({pass:true,cases:rows.length,source:SOURCE})+'\n');
