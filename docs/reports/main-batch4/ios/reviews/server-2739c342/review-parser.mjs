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
const SOURCE='2739c3428e54a94cfb33c2b6cf9633c10a312d5f';
const PRIOR='99b30458b3574cf52412f2976a231bba22259b4c';
const files=JSON.parse(fs.readFileSync(path.join(HERE,'private/parser-sources.json')));
const receipt=JSON.parse(fs.readFileSync(path.join(HERE,'parser-source-receipt.json')));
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
function git(commit,p){return execFileSync('git',['show',commit+':'+p],{cwd:ROOT,encoding:'utf8'});}
async function app(commit){
 const modules=new Map();
 const loader=async(spec,ref)=>{
  if(spec==='multer')return new vm.SyntheticModule(['default'],function(){this.setExport('default',multer);});
  if(spec==='node:crypto')return new vm.SyntheticModule(['randomUUID'],function(){this.setExport('randomUUID',crypto.randomUUID);});
  const p=ref?path.posix.join(path.posix.dirname(ref.identifier),spec):spec;
  assert(['backend-logic/middlewares/multer.js','backend-logic/shared/mediaClasses.js'].includes(p),p);
  if(!modules.has(p))modules.set(p,new vm.SourceTextModule(git(commit,p),{identifier:p}));
  return modules.get(p);
 };
 const module=await loader('backend-logic/middlewares/multer.js');await module.link(loader);await module.evaluate();return module.namespace;
}
const candidate=await app(SOURCE),prior=await app(PRIOR);
assert.deepEqual({...candidate.CHAT_ATTACHMENT_LIMITS},{files:3,fileSize:12582912});
const routes={
 '/candidate':[candidate,candidate.uploadChat.array('attachments',3)],
 '/prior':[prior,prior.uploadChat.array('attachments',3)],
 '/hub':[candidate,candidate.uploadReliableAttachment.single('attachment')],
 '/resource':[candidate,candidate.uploadResource.single('file')],
 '/avatar':[candidate,candidate.uploadGroupAvatar.single('avatar')],
};
const server=http.createServer((request,response)=>{
 const [m,parser]=routes[request.url];request.get=k=>request.headers[k.toLowerCase()];
 parser(request,response,error=>{
  const mapped=error?m.mapUploadError(error):null;
  response.statusCode=error?(mapped?.status||500):200;response.setHeader('Content-Type','application/json');
  response.end(JSON.stringify(error?(mapped?.body||{code:'unexpected',name:error.name}):{
   files:(request.files||[request.file].filter(Boolean)).map(f=>({size:f.size,name:f.originalname,mime:f.mimetype,attempt:f.roraUploadAttempt})),body:request.body,
  }));
 });
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const boundary='review-2739-multipart',chunk=Buffer.alloc(65536,0x31),results=[];
async function send(route,items,{chunked=false,fields=[]}={}){
 const parts=[];let total=0;
 for(const [name,value] of fields){const b=Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);parts.push(b);total+=b.length;}
 for(const item of items){
  const b=Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${item.field||'attachments'}"; filename="${item.name||'Original local name.jpg'}"\r\nContent-Type: ${item.mime||'image/jpeg'}\r\n\r\n`);
  parts.push(b,item.size,Buffer.from('\r\n'));total+=b.length+item.size+2;
 }
 const end=Buffer.from(`--${boundary}--\r\n`);parts.push(end);total+=end.length;
 const request=http.request({hostname:'127.0.0.1',port:server.address().port,path:route,method:'POST',headers:{'Content-Type':`multipart/form-data; boundary=${boundary}`,'Idempotency-Key':'review_parser_fixed',...(chunked?{}:{'Content-Length':total})}});
 const response=new Promise((resolve,reject)=>{request.on('response',r=>{let b='';r.on('data',d=>b+=d);r.on('end',()=>resolve({status:r.statusCode,body:JSON.parse(b)}));});request.on('error',reject);});
 for(const part of parts){
  if(typeof part==='number'){for(let left=part;left>0;){const n=Math.min(left,chunk.length);if(!request.write(chunk.subarray(0,n)))await once(request,'drain');left-=n;}}
  else if(!request.write(part))await once(request,'drain');
 }
 request.end();return response;
}
async function check(name,route,items,options,status,code){
 const r=await send(route,items,options);assert.equal(r.status,status,name);
 if(code)assert.equal(r.body.code,code,name);
 else{
  assert.deepEqual(r.body.files.map(x=>x.size),items.map(x=>x.size),name);
  assert.deepEqual(r.body.files.map(x=>x.name),items.map(x=>x.name||'Original local name.jpg'),name);
  assert(r.body.files.every((f,i)=>f.attempt===`review_parser_fixed:${items[i].field||'attachments'}:${i+1}`),name);
 }
 results.push({name,status,code:r.body.code||null,sizes:r.body.files?.map(x=>x.size)||[],chunked:Boolean(options?.chunked)});
}
try{
 const N=12582912,H=10485760;
 for(const chunked of [false,true]){
  for(const size of [N-1,N,N+1])await check(`candidate ${size} ${chunked?'chunked':'length'}`,'/candidate',[{size}],{chunked},size>N?400:200,size>N?'file_too_large':null);
  await check(`prior accepts N+1 ${chunked?'chunked':'length'}`,'/prior',[{size:N+1}],{chunked},200);
  for(const size of [H,H+1])await check(`hub ${size} ${chunked?'chunked':'length'}`,'/hub',[{size,field:'attachment',mime:'application/pdf',name:'Meeting notes.pdf'}],{chunked},size>H?400:200,size>H?'file_too_large':null);
 }
 await check('three exact-max files one request','/candidate',Array.from({length:3},()=>({size:N})),{},200);
 await check('fourth file rejected','/candidate',Array.from({length:4},()=>({size:64})),{},400,'too_many_files');
 for(const mime of ['application/pdf','image/heic'])await check(`unchanged chat refusal ${mime}`,'/candidate',[{size:64,mime}],{},400,'unsupported_media_type');
 for(const route of ['/resource','/avatar'])for(const size of [N,N+1])await check(`unchanged ${route} ${size}`,route,[{size,field:route==='/avatar'?'avatar':'file'}],{},size>N?400:200,size>N?'file_too_large':null);
 await check('nested field rejected','/candidate',[{size:64}],{fields:[['target[owner]','999']]},400,'upload_error');
 await check('current chat rejects target 50MB','/candidate',[{size:50000000,mime:'video/mp4'}],{chunked:true},400,'file_too_large');
 await check('current Hub rejects target 50MB','/hub',[{size:50000000,field:'attachment',mime:'application/pdf'}],{chunked:true},400,'file_too_large');
}finally{await new Promise(resolve=>server.close(resolve));}
const out={source:SOURCE,prior:PRIOR,pass:true,checks:results.length,results,method:'Actual full Rora parser/media-class ESM from Git; actual integrity-pinned Multer/Busboy/dependencies in a virtual CJS loader; real loopback HTTP, synthetic bytes, no app routing/auth/storage/worker. No npm install or application node_modules.',parserMiddlewareSha256:sha(files['node_modules/multer/lib/make-middleware.js']),evaluatedCommonJsModules:cache.size};
fs.writeFileSync(path.join(HERE,'parser-checks.json'),JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify({pass:true,checks:results.length,source:SOURCE})+'\n');
