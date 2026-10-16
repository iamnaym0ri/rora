// Exact candidate/prior modules and locked parser sources. Loopback HTTP only.
// Source archives live in a virtual map; no npm installation or app startup.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire, builtinModules} from 'node:module';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=path.resolve(HERE,'../../../../../..');
const SOURCE='01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e';
const PRIOR='cd5a0dc38237317cdf479250c024aa4e3f9cdf96';
const files=JSON.parse(fs.readFileSync(path.join(HERE,'../server-2739c342/private/parser-sources.json')));
const receipt=JSON.parse(fs.readFileSync(path.join(HERE,'../server-2739c342/parser-source-receipt.json')));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
for(const p of receipt.packages)for(const [name,hash]of Object.entries(p.sourceHashes))assert.equal(sha(files[name]),hash);
const nativeRequire=createRequire(import.meta.url), cache=new Map();
function resolveFile(name){
 for(const p of [name,name+'.js',name+'.json'])if(Object.hasOwn(files,p))return p;
 if(Object.hasOwn(files,name+'/package.json')){
  const main=JSON.parse(files[name+'/package.json']).main||'index.js';
  const p=resolveFile(path.posix.join(name,main));if(p)return p;
 }
 for(const p of [name+'/index.js',name+'/index.json'])if(Object.hasOwn(files,p))return p;
 return null;
}
function req(name,parent='review.js'){
 if(name.startsWith('node:')||builtinModules.includes(name))return nativeRequire(name);
 let id;
 if(name.startsWith('.'))id=resolveFile(path.posix.join(path.posix.dirname(parent),name));
 else{let dir=path.posix.dirname(parent);for(;;){id=resolveFile(path.posix.join(dir,'node_modules',name));if(id||dir==='.')break;dir=path.posix.dirname(dir);}}
 assert(id,`unresolved ${name} from ${parent}`);
 if(cache.has(id))return cache.get(id).exports;
 const module={exports:{}};cache.set(id,module);
 if(id.endsWith('.json'))module.exports=JSON.parse(files[id]);
 else vm.runInThisContext(`(function(exports,require,module,__filename,__dirname){${files[id]}\n})`,{filename:id})(module.exports,n=>req(n,id),module,id,path.posix.dirname(id));
 return module.exports;
}
const multer=req('multer');
const lock=JSON.parse(git(SOURCE,'backend-logic/package-lock.json')).packages;
for(const p of receipt.packages){assert.equal(lock[p.path].integrity,p.integrity);assert.equal(lock[p.path].version,p.version);}
function git(commit,p){return execFileSync('git',['show',commit+':'+p],{cwd:ROOT,encoding:'utf8'});}
const hashes={};
async function load(){
 const modules=new Map();
 const loader=async(spec,ref)=>{
  if(spec==='multer')return new vm.SyntheticModule(['default'],function(){this.setExport('default',multer);});
  if(spec.startsWith('node:')){const value=nativeRequire(spec);return new vm.SyntheticModule(Object.keys(value),function(){for(const k of Object.keys(value))this.setExport(k,value[k]);});}
  const p=ref?path.posix.join(path.posix.dirname(ref.identifier),spec):spec;
  assert(['backend-logic/middlewares/messageUploadTransport.js','backend-logic/middlewares/multer.js','backend-logic/shared/mediaClasses.js','backend-logic/shared/uploadByteLimits.js'].includes(p),p);
  if(!modules.has(p)){const s=git(SOURCE,p);hashes[p]=sha(s);modules.set(p,new vm.SourceTextModule(s,{identifier:p}));}
  return modules.get(p);
 };
 const m=await loader('backend-logic/middlewares/messageUploadTransport.js');await m.link(loader);await m.evaluate();return m.namespace;
}
const mod=await load();
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const tick=()=>new Promise(r=>setImmediate(r));
const results=[];
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:String(error.stack)});throw error;}finally{fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify({source:SOURCE,prior:PRIOR,node:process.version,passed:results.every(x=>x.pass),count:results.length,tests:results,sourceHashes:hashes,parserReceiptSha256:sha(fs.readFileSync(path.join(HERE,'../server-2739c342/parser-source-receipt.json'))),method:'Exact Git ESM, real locked Multer/Busboy, actual loopback HTTP. Synthetic actor and response adapter, injected downstream handler; no Express app, storage, decoder, production or phone.'},null,2)+'\n');}}
function fixture(options={}){
 const transport=mod.createMessageUploadTransport(options),state={called:0,entered:defer(),gate:null,complete:defer(),incoming:defer()};
 const parsers={'/chat':transport.chat,'/hub':transport.channelHub,'/stage':transport.stage('chat'),'/hub-stage':transport.stage('channelHub')};
 const server=http.createServer((req,res)=>{
  req.get=n=>req.headers[n.toLowerCase()];
  res.status=n=>{res.statusCode=n;return res;};res.json=b=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(b));return res;};
  const actor=req.headers['x-actor']||'1';if(actor!=='none'){if(req.headers['x-session'])req.session={user:{id:actor}};else req.user={id:actor};}
  state.incoming.resolve({req,res});
  const handler=transport.run(async(req,res)=>{
   state.called++;state.entered.resolve({req,res});
   if(req.headers['x-early'])res.json({early:true});
   if(state.gate)await state.gate.promise;
   if(req.headers['x-fail'])throw new Error('isolated handler failure');
   if(!res.writableEnded&&!res.destroyed)res.json({files:(req.files||[req.file].filter(Boolean)).map(f=>({size:f.size,name:f.originalname,attempt:f.roraUploadAttempt})),body:req.body,complete:req.complete,actor:req.user?.id||req.session?.user?.id});
  });
  const next=error=>{
   if(error)return res.status(400).json({error:error.code||'upload_error'});
   if(req.headers['x-validate'])return res.status(400).json({code:'validation_error'});
   handler(req,res,()=>{}).catch(()=>{if(!res.destroyed&&!res.writableEnded)res.status(500).json({code:'isolated_failure'});}).finally(()=>state.complete.resolve());
  };
  if(req.headers['content-type']==='application/json'){req.resume();req.on('end',()=>{req.body={text:'synthetic JSON'};(parsers[req.url])(req,res,next);});}
  else parsers[req.url](req,res,next);
 });
 return {server,state,transport,async open(){server.listen(0,'127.0.0.1');await once(server,'listening');return this;},async close(){state.gate?.resolve();server.closeAllConnections();await new Promise(r=>server.close(r));}};
}
const boundary='independent01c4',H=10485760,C=12582912,A=1048576,N=50000000;
const field=(name,value)=>Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
const head=(name='attachment',mime='image/png')=>Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="Original local name.png"\r\nContent-Type: ${mime}\r\n\r\n`);
const tail=Buffer.from(`\r\n--${boundary}--\r\n`),chunk=Buffer.alloc(65536,32);
const parts=({size=8,name='attachment',mime='image/png',epilogue=0,preamble=0,fields=[]}={})=>[...(preamble?[preamble,Buffer.from('\r\n')]:[]),...fields.map(x=>field(...x)),head(name,mime),size,tail,epilogue];
const total=parts=>parts.reduce((s,p)=>s+(typeof p==='number'?p:p.length),0);
function begin(f,{route='/hub',actor='1',length,headers={}}={}){
 const response=defer();let answered=false;
 const req=http.request({hostname:'127.0.0.1',port:f.server.address().port,path:route,method:'POST',headers:{'Content-Type':`multipart/form-data; boundary=${boundary}`,'x-actor':actor,'Idempotency-Key':'review_fixed_operation',...(length==null?{}:{'Content-Length':length}),...headers}},res=>{
  answered=true;let text='';res.setEncoding('utf8');res.on('data',d=>text+=d);res.on('end',()=>response.resolve({status:res.statusCode,headers:res.headers,body:JSON.parse(text)}));res.on('error',error=>response.resolve({error:String(error)}));
 });
 req.on('error',error=>{if(!answered)response.resolve({error:String(error)});});
 return {req,response:response.promise,get answered(){return answered;}};
}
async function write(c,b){if(c.answered||c.req.destroyed)return false;if(!c.req.write(b))await new Promise(resolve=>{const done=()=>{c.req.off('drain',done);c.req.off('close',done);c.req.off('error',done);resolve();};c.req.once('drain',done);c.req.once('close',done);c.req.once('error',done);});return !c.answered&&!c.req.destroyed;}
async function send(f,p=parts(),options={}){
 const c=begin(f,options);
 outer:for(const part of p){if(typeof part==='number'){for(let left=part;left>0;){const n=Math.min(left,chunk.length);if(!await write(c,chunk.subarray(0,n)))break outer;left-=n;}}else if(!await write(c,part))break;}
 if(!c.answered&&!c.req.destroyed)c.req.end();return c.response;
}
async function withFixture(fn,options){const f=await fixture(options).open();try{await fn(f);}finally{await f.close();}}
function code(r,status,reason){assert.equal(r.status,status,JSON.stringify(r));if(reason)assert.equal(r.body.reason||r.body.code,reason);}

await test('Declared complete-body excess rejected before any bytes/handler; typed close response',()=>withFixture(async f=>{const c=begin(f,{length:H+A+1});c.req.flushHeaders();const r=await c.response;code(r,400,'request_body_too_large');assert.equal(r.headers.connection,'close');assert.equal(f.state.called,0);}));
await test('Chunked preamble/epilogue count, exact total passes and next byte fails',()=>withFixture(async f=>{
 for(const mode of ['preamble','epilogue']){const p=parts({[mode]:H+A+1});code(await send(f,p),400,'request_body_too_large');}
 const extra=H+A-total(parts());const r=await send(f,parts({epilogue:extra}));code(r,200);assert.equal(r.body.complete,true);
 code(await send(f,parts({epilogue:extra+1})),400,'request_body_too_large');assert.equal(f.state.called,1);
}));
await test('Public parser limits remain inclusive chat12MiB and Hub10MiB for declared/chunked',()=>withFixture(async f=>{
 for(const [route,name,max] of [['/chat','attachments',C],['/hub','attachment',H]])for(const declared of [true,false])for(const size of [max,max+1]){
  const p=parts({name,size});const r=await send(f,p,{route,...(declared?{length:total(p)}:{})});code(r,size===max?200:400,size===max?null:'file_too_large');if(size===max)assert.equal(r.body.files[0].size,max);
 }
}));
await test('Internal stage accepts50,000,000 and refusesN+1; exact body allowance enforced',()=>withFixture(async f=>{
 for(const size of [N,N+1]){const r=await send(f,parts({size}),{route:'/stage'});code(r,size===N?200:400,size===N?null:'file_too_large');if(size===N)assert.equal(r.body.files[0].size,N);}
 const epilogue=N+A-total(parts({size:N}));code(await send(f,parts({size:N,epilogue}),{route:'/stage'}),200);code(await send(f,parts({size:N,epilogue:epilogue+1}),{route:'/stage'}),400,'request_body_too_large');
}));
await test('Public three-file count, original filename, same-key ordinal and actor preserved',()=>withFixture(async f=>{
 const make=n=>[...Array.from({length:n},()=>[head('attachments'),8,Buffer.from('\r\n')]).flat(),Buffer.from(`--${boundary}--\r\n`)];
 const first=await send(f,make(3),{route:'/chat'}),repeat=await send(f,make(3),{route:'/chat'});code(first,200);assert.equal(first.body.actor,'1');assert.deepEqual(first.body.files,repeat.body.files);assert.equal(first.body.files.length,3);
 for(let i=0;i<3;i++){assert.equal(first.body.files[i].name,'Original local name.png');assert.equal(first.body.files[i].attempt,`review_fixed_operation:attachments:${i+1}`);}
 code(await send(f,make(4),{route:'/chat'}),400,'too_many_files');
}));
await test('Surface/field constraints retained including five flat fields and nested refusal',()=>withFixture(async f=>{
 assert.throws(()=>f.transport.stage('post'));
 for(const [route,mime] of [['/stage','application/pdf'],['/hub-stage','video/mp4']])code(await send(f,parts({mime}),{route}),400,'unsupported_media_type');
 code(await send(f,parts({fields:Array.from({length:5},(_,i)=>['f'+i,''+i])}),{route:'/stage'}),200);
 code(await send(f,parts({fields:Array.from({length:6},(_,i)=>['f'+i,''+i])}),{route:'/stage'}),400,'upload_error');
 code(await send(f,parts({fields:[['target[id]','42']]}),{route:'/stage'}),400,'upload_error');
 code(await send(f,parts({name:'other'}),{route:'/stage'}),400,'upload_error');
}));
await test('Missing/invalid actor cannot reserve capacity; trusted session fallback accepted',()=>withFixture(async f=>{
 for(const actor of ['none','0','-1','1.5','NaN','9007199254740992'])code(await send(f,parts(),{actor}),401,'UNAUTHENTICATED');assert.equal(f.state.called,0);
 const r=await send(f,parts(),{actor:'5',headers:{'x-session':'yes'}});code(r,200);assert.equal(r.body.actor,'5');
}));
await test('Shared actor/process admission stays occupied through disconnect until handler settles',()=>withFixture(async f=>{
 f.state.gate=defer();const c=begin(f);c.req.end(Buffer.concat([head(),Buffer.alloc(8),tail]));const first=await f.state.entered.promise;
 const closed=once(first.res,'close');c.req.destroy();await closed;
 const busy=await send(f,parts(),{route:'/stage'});code(busy,503,'upload_capacity');assert.equal(busy.headers['retry-after'],'3');assert.equal(busy.body.definite,undefined);assert.equal(busy.body.operation,undefined);
 code(await send(f,parts(),{route:'/hub-stage',actor:'2'}),503,'upload_capacity');f.state.gate.resolve();await f.state.complete.promise;f.state.gate=null;code(await send(f),200);
},{maxActiveRequests:1}));
await test('Response finish while handler continues does not release lease',()=>withFixture(async f=>{
 f.state.gate=defer();const first=await send(f,parts(),{headers:{'x-early':'yes'}});code(first,200);code(await send(f,parts(),{actor:'2'}),503,'upload_capacity');f.state.gate.resolve();await f.state.complete.promise;f.state.gate=null;code(await send(f),200);
},{maxActiveRequests:1}));
await test('Two distinct actors admitted across parsers, third refused; JSON bypass remains available',()=>withFixture(async f=>{
 f.state.gate=defer();const c1=begin(f);c1.req.end(Buffer.concat([head(),Buffer.alloc(8),tail]));await f.state.entered.promise;f.state.entered=defer();
 code(await send(f,parts(),{route:'/stage'}),503,'upload_capacity');
 const c2=begin(f,{route:'/hub-stage',actor:'2'});c2.req.end(Buffer.concat([head(),Buffer.alloc(8),tail]));await f.state.entered.promise;
 code(await send(f,parts(),{actor:'3'}),503,'upload_capacity');
 const old=f.state.gate;f.state.gate=null;code(await send(f,[Buffer.from('{}')],{route:'/chat',headers:{'Content-Type':'application/json'}}),200);old.resolve();code(await c1.response,200);code(await c2.response,200);code(await send(f),200);
}));
await test('Validation/handler failures release lease preserving failure status',()=>withFixture(async f=>{
 code(await send(f,parts(),{headers:{'x-validate':'yes'}}),400,'validation_error');code(await send(f,parts(),{headers:{'x-fail':'yes'}}),500,'isolated_failure');code(await send(f),200);
},{maxActiveRequests:1}));
await test('Premature disconnect during parse releases capacity without handler',()=>withFixture(async f=>{
 const c=begin(f);c.req.write(head());const {res}=await f.state.incoming.promise;const closed=once(res,'close');c.req.destroy();await closed;await tick();assert.equal(f.state.called,0);code(await send(f),200);
},{maxActiveRequests:1}));
await test('Multipart closing boundary cannot dispatch without HTTP EOF and eventually times out',()=>withFixture(async f=>{
 const c=begin(f);c.req.write(Buffer.concat([head(),Buffer.alloc(8),tail]));const r=await c.response;code(r,503,'upload_request_timeout');assert.equal(r.headers['retry-after'],'3');assert.equal(f.state.called,0);code(await send(f),200);
},{requestTimeoutMs:80,maxActiveRequests:1}));
await test('Stalled partial file timeout releases slot, no downstream write or false definite outcome',()=>withFixture(async f=>{
 const c=begin(f);c.req.write(head());code(await c.response,503,'upload_request_timeout');assert.equal(f.state.called,0);code(await send(f),200);
},{requestTimeoutMs:80,maxActiveRequests:1}));
await test('Malformed body and missing boundary reject; following request remains usable',()=>withFixture(async f=>{
 code(await send(f,[Buffer.from('broken multipart')]),400,'upload_error');code(await send(f,[Buffer.from('broken')],{headers:{'Content-Type':'multipart/form-data'}}),400,'upload_error');assert.equal(f.state.called,0);code(await send(f),200);
},{maxActiveRequests:1}));
await test('Multipart text-only request shares capacity and preserves fields',()=>withFixture(async f=>{
 const p=[field('text','ordinary text'),Buffer.from(`--${boundary}--\r\n`)];const r=await send(f,p,{route:'/chat'});code(r,200);assert.equal(r.body.body.text,'ordinary text');assert.deepEqual(r.body.files,[]);
}));
process.stdout.write(JSON.stringify({pass:true,cases:results.length,source:SOURCE})+'\n');
