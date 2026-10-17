// Independent exact-source review; only the six listed production modules run.
// DB/RPC boundaries are synthetic; no HTTP, Storage, credentials or phone access.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=path.resolve(HERE,'../../../../../..');
const SOURCE='59f9d63cee96d30a45591f7d521707f9b9cb038f';
const PRIOR='e321625bf7ec415829898bb4fd8d0d19c03be805';
const SERVICE='backend-logic/roraArch/services/feedShareRecipientsService.js';
const REAL=[SERVICE,'backend-logic/roraArch/contracts/profileVisibility.js','backend-logic/roraArch/contracts/profileDefaults.js',
 'backend-logic/mediaArch/mediaProjection.js','backend-logic/mediaArch/mediaReference.js','backend-logic/mediaArch/mediaContract.js'];
const blob=(p,ref=SOURCE)=>execFileSync('git',['show',`${ref}:${p}`],{cwd:ROOT,encoding:'utf8'});
const clean=x=>JSON.parse(JSON.stringify(x));
const stamp='2026-10-16T12:00:00.000Z';
class FixedDate extends Date { static now(){ return Date.parse(stamp); } }
const oldOrigin='https://tsghhaohnxlbdsrawsbc.supabase.co';
const stored=id=>`${oldOrigin}/storage/v1/object/public/rora-media/rora/${id}/pfp/review.png?v=7&upstream=discard-me`;
const recipient=(id,count=3)=>({user_id:id,username:'duplicate name',sort_username:'duplicate name',share_count:count,sort_count:count});
const profile=(id,visibility='public',picture=stored(id))=>({user_id:id,profile_picture:picture,privacy_settings:{profileVisibility:visibility}});
const setting=(id,visibility)=>({user_id:id,settings:{privacy:{profileVisibility:visibility}}});
const h={};
function reset(){Object.assign(h,{rows:[recipient(30)],profiles:[profile(30)],settings:[setting(30,'friends')],reads:[],rpcs:[],warnings:[],errorTable:null,throwTable:null,errorRpc:false,throwRpc:false,pageFn:null});}
function from(table){
 assert(['user_profiles','rora_main_settings'].includes(table),`unexpected table ${table}`);
 const read={table};h.reads.push(read);
 return {select(columns){read.columns=columns;return this;},async in(key,ids){
  assert.equal(key,'user_id');assert(ids.length<=50);read.ids=clean(ids);
  if(h.throwTable===table)throw Error('isolated read failure');
  if(h.errorTable===table)return {data:null,error:{code:'isolated-unavailable'}};
  return {data:(table==='user_profiles'?h.profiles:h.settings).filter(r=>ids.includes(Number(r.user_id))),error:null};
 }};
}
const db={supabase:{from,async rpc(name,args){
 assert.equal(name,'feed_share_recipients_v1');h.rpcs.push({name,args:clean(args)});
 if(h.throwRpc)throw Error('isolated RPC failure');
 if(h.errorRpc)return {data:null,error:{code:'isolated-unavailable'}};
 return {data:h.pageFn?h.pageFn(args):h.rows,error:null};
}}};
async function load(ref){
 const context=vm.createContext({Buffer,URL,URLSearchParams,Date:FixedDate,
  process:{env:{RORA_PUBLIC_MEDIA_ORIGIN:'https://api.rorasocial.com',SUPABASE_URL:'https://storage.example.invalid',RORA_MEDIA_REFERENCE_SECRET:'isolated-independent-review'}}});
 const cache=new Map();
 const mocks={crypto:{default:crypto},path:{default:path},'backend-logic/shared/db.js':db,
  'backend-logic/shared/logger.js':{logger:{warn(...a){h.warnings.push(clean(a));},info(){},error(){}}},
  'backend-logic/roraArch/models/settingsModel.js':{},'backend-logic/roraArch/models/socialModel.js':{}};
 const resolve=(specifier,parent)=>specifier.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(parent),specifier)):specifier;
 async function get(id){
  if(cache.has(id))return cache.get(id);
  let m;
  if(REAL.includes(id))m=new vm.SourceTextModule(blob(id,ref),{context,identifier:id,importModuleDynamically:async(s,p)=>{
   const dep=await get(resolve(s,p.identifier));if(dep.status==='unlinked')await dep.link(linker);if(dep.status!=='evaluated')await dep.evaluate();return dep;
  }});
  else {assert(Object.hasOwn(mocks,id),`unexpected import ${id}`);const values=mocks[id];m=new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v]of Object.entries(values))this.setExport(k,v);},{context,identifier:id});}
  cache.set(id,m);return m;
 }
 const linker=(s,p)=>get(resolve(s,p.identifier));
 return {async import(id){const m=await get(id);if(m.status==='unlinked')await m.link(linker);if(m.status!=='evaluated')await m.evaluate();return m.namespace;}};
}
const current=await load(SOURCE), previous=await load(PRIOR);
const api=await current.import(SERVICE), old=await previous.import(SERVICE);
const reference=await current.import('backend-logic/mediaArch/mediaReference.js');
const invoke=async(query={},userId=28,service=api)=>{
 const res={statusCode:200,headers:{},status(n){this.statusCode=n;return this;},set(k,v){this.headers[k]=v;return this;},json(body){this.body=clean(body);return this;}};
 await service.getFeedShareRecipients({query,session:{user:{id:userId}}},res);return res;
};
const checks=[];let privacyCombinations=0,paginationPages=0;
async function check(name,fn){reset();await fn();checks.push(name);}
const withoutPictures=body=>({...body,friends:body.friends.map(({profilePicture,...row})=>row)});
const pictureId=url=>reference.resolveOwnMediaUrl(url)?.objectKey;

await check('prior service reproduces null while candidate projects selected Main identity',async()=>{
 h.profiles=[profile(28),profile(90),profile(30)];
 assert.equal((await invoke({},28,old)).body.friends[0].profilePicture,null);
 const r=await invoke();assert.equal(pictureId(r.body.friends[0].profilePicture),'rora/30/pfp/review.png');
 assert.deepEqual(h.reads.map(x=>x.ids),[[30],[30]]);assert.deepEqual(Object.keys(r.body.friends[0]).sort(),['displayName','profilePicture','shareCount','userId','username']);
 assert.equal(r.headers['Cache-Control'],'private, no-store');
});
await check('duplicate names and shuffled profile rows never replace numeric Main identity',async()=>{
 h.rows=[recipient(31),recipient(30)];h.profiles=[profile(28),profile(30),profile(31)];h.settings=[];
 const r=await invoke();assert.deepEqual(r.body.friends.map(x=>pictureId(x.profilePicture)),['rora/31/pfp/review.png','rora/30/pfp/review.png']);
 assert.deepEqual(h.reads.map(x=>x.ids),[[31,30],[31,30]]);
});
await check('Main settings override legacy privacy; aliases and genuine absence retain established policy',async()=>{
 const main=[undefined,'public','friends','private','everyone','followers','no_one','none','self'];
 const legacy=[undefined,'public','friends','private','followers','no_one'];
 for(const m of main)for(const l of legacy){
  h.settings=m===undefined?[]:[setting(30,m)];h.profiles=[profile(30,l)];
  if(l===undefined)h.profiles[0].privacy_settings={};
  const effective=m??l??'public';const allowed=!['private','no_one','none','self'].includes(effective);
  const r=await invoke();assert.equal(!!r.body.friends[0].profilePicture,allowed,JSON.stringify([m,l]));
  assert.equal(r.body.friends.length,1);privacyCombinations++;
 }
});
await check('missing and malformed profile values keep eligible recipients with null decoration',async()=>{
 for(const value of [null,'','  ',{},[],17]){h.profiles=[profile(30,'public',value)];assert.equal((await invoke()).body.friends[0].profilePicture,null);}
 h.profiles=[];assert.equal((await invoke()).body.friends[0].profilePicture,null);
});
await check('legacy null-like/default values retain existing local default resolution',async()=>{
 for(const value of ['null','undefined','https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg']){
  h.profiles=[profile(30,'public',value)];assert.equal((await invoke()).body.friends[0].profilePicture,'/brand/default-avatar.png');
 }
});
await check('trusted Storage projection preserves bucket/key and v but drops upstream query',async()=>{
 const url=(await invoke()).body.friends[0].profilePicture;
 const identity=reference.resolveOwnMediaUrl(url);assert.equal(identity.bucket,'rora-media');assert.equal(identity.objectKey,'rora/30/pfp/review.png');
 assert.equal(new URL(url).origin,'https://api.rorasocial.com');assert.equal(new URL(url).searchParams.get('v'),'7');assert(!url.includes('discard-me'));
});
await check('already-projected, root-relative and external URLs retain helper behavior',async()=>{
 const canonical=(await invoke()).body.friends[0].profilePicture;
 for(const value of [canonical,'/brand/custom.png','https://images.example.invalid/avatar.png','https://unrelated.supabase.co/storage/v1/object/public/rora-media/a.png']){
  h.profiles=[profile(30,'public',value)];assert.equal((await invoke()).body.friends[0].profilePicture,value);
 }
});
for(const table of ['user_profiles','rora_main_settings'])for(const method of ['errorTable','throwTable']){
 await check(`${table} ${method} fails closed without changing eligibility/cursor`,async()=>{
  h.rows=[recipient(30),recipient(31)];h[method]=table;
  const oldRes=await invoke({limit:1},28,old),r=await invoke({limit:1});
  assert.equal(r.statusCode,200);assert.equal(r.body.friends[0].profilePicture,null);
  assert.deepEqual(withoutPictures(r.body),withoutPictures(oldRes.body));assert(!JSON.stringify(r.body).includes('isolated'));
 });
}
await check('empty eligible page performs no profile or settings reads',async()=>{
 h.rows=[];const r=await invoke();assert.deepEqual(r.body.friends,[]);assert.equal(r.body.nextCursor,null);assert.equal(r.body.hasMore,false);assert.equal(h.reads.length,0);
});
await check('RPC error/throw remains 503 with no profile fallback',async()=>{
 for(const key of ['errorRpc','throwRpc']){reset();h[key]=true;const r=await invoke();assert.equal(r.statusCode,503);assert.equal(r.body.code,'share_recipients_unavailable');assert.equal(r.headers['Retry-After'],'3');assert.equal(h.reads.length,0);}
});
await check('unauthenticated/invalid viewer cannot reach RPC or hydration',async()=>{
 for(const user of [null,0,-1,'bad',1.5]){const r=await invoke({},user);assert.equal(r.statusCode,401);}assert.equal(h.rpcs.length+h.reads.length,0);
});
await check('invalid limit and overlong query reject before reads',async()=>{
 for(const query of [{limit:0},{limit:51},{limit:1.5},{q:'x'.repeat(31)}])assert.equal((await invoke(query)).statusCode,400);
 assert.equal(h.rpcs.length+h.reads.length,0);
});
await check('cursor binds viewer/query/expiry before any profile read',async()=>{
 h.rows=[recipient(30),recipient(31)];const valid=(await invoke({limit:1})).body.nextCursor;
 const obj=JSON.parse(Buffer.from(valid,'base64url'));h.rpcs=[];h.reads=[];
 for(const change of [{userId:29},{q:'other'},{asOf:'2026-10-16T11:44:59.000Z'},{asOf:'2026-10-16T12:01:01.000Z'}]){
  const cursor=Buffer.from(JSON.stringify({...obj,...change})).toString('base64url');assert.equal((await invoke({cursor,limit:1})).statusCode,400);
 }assert.equal(h.rpcs.length+h.reads.length,0);
});
await check('only emitted IDs hydrate, not sentinel, with two reads at page maximum',async()=>{
 h.rows=Array.from({length:51},(_,i)=>recipient(100+i));h.profiles=h.rows.map(r=>profile(r.user_id));
 const r=await invoke({limit:50});assert.equal(r.body.friends.length,50);assert(r.body.hasMore);
 assert.equal(h.reads.length,2);assert(h.reads.every(x=>x.ids.length===50&&!x.ids.includes(150)));
 assert.equal(h.rpcs[0].args.p_limit,51);
});
await check('current privacy/avatar changes are re-read without cached pictures',async()=>{
 assert(pictureId((await invoke()).body.friends[0].profilePicture));
 h.profiles[0].profile_picture=stored(300);assert.equal(pictureId((await invoke()).body.friends[0].profilePicture),'rora/300/pfp/review.png');
 h.settings=[setting(30,'private')];assert.equal((await invoke()).body.friends[0].profilePicture,null);
 h.rows=[];assert.deepEqual((await invoke()).body.friends,[]);
});
await check('decoration preserves prior response for every bounded simulated RPC page',async()=>{
 const rows=Array.from({length:61},(_,i)=>({...recipient(100+i,61-i),username:`friend${i}`,sort_username:`friend${i}`}));
 h.profiles=rows.map(r=>profile(r.user_id,r.user_id%3?'public':'private'));h.settings=[];
 for(const limit of [1,7,20,50]){
  let offset=0,cursor;const seen=[];
  do{
   h.rows=rows.slice(offset,offset+limit+1);h.reads=[];
   const query={limit,...(cursor?{cursor}:{})};const a=await invoke(query,28,old),b=await invoke(query);
   assert.deepEqual(withoutPictures(a.body),withoutPictures(b.body));
   const ids=b.body.friends.map(x=>x.userId);assert(h.reads.every(r=>JSON.stringify(r.ids)===JSON.stringify(ids)));
   seen.push(...ids);cursor=b.body.nextCursor;offset+=ids.length;paginationPages++;
  }while(cursor);
  assert.deepEqual(seen,rows.map(r=>r.user_id));
 }
});

const result={source:SOURCE,prior:PRIOR,passed:true,checkCount:checks.length,checks,privacyCombinations,paginationPages,
 executedModules:REAL,sourceHashes:Object.fromEntries(REAL.map(p=>[p,crypto.createHash('sha256').update(blob(p)).digest('hex')])),
 scope:'Exact service, privacy and media-reference helpers; synthetic read-only DB/RPC boundaries. No Express, PostgreSQL, byte authorization, HTTP decode, production or phone execution.'};
fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({passed:true,checks:checks.length,privacyCombinations,paginationPages})+'\n');
