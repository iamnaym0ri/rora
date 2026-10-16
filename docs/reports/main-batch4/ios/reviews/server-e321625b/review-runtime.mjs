// Independent offline review: exact Git service/helper modules in a VM.
// Only listed modules execute. All persistence/permission dependencies are fake;
// unused dependencies throw if invoked. No live DB, HTTP, installs or writes.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=path.resolve(HERE,'../../../../../..');
const SOURCE='e321625bf7ec415829898bb4fd8d0d19c03be805';
const PRIOR='2fb0be782b152b83553d5304c053738dc10a3dad';
const PREFIX='backend-logic/verseArch/recipes/';
const blob=(file,ref=SOURCE)=>execFileSync('git',['show',`${ref}:${file}`],{cwd:ROOT,encoding:'utf8'});
const clean=x=>JSON.parse(JSON.stringify(x));
const h={};
const stamp='2026-10-16T00:00:00.123456+00:00';
const comment=(id,parent=90,extra={})=>({id,post_id:100,parent_comment_id:parent,user_id:8,verse_subaccount_id:18,text:`synthetic ${id}`,created_at:stamp,edited_at:null,...extra});
function reset(recipe='reader',rows=[]) {
 Object.assign(h,{recipe,reads:[],blocked:[],omitted:[],notices:[],member:true,workAllowed:true,publication:true,failTable:null,
 tables:{rora_posts:[{id:100,verse_id:'41',user_id:7,visibility:'public',metadata:{reader:{kind:'work',discussionEnabled:true},showcase:{kind:'work'}}}],
 verse_memberships:[{user_id:8,verse_id:41,subaccount_id:18,status:'active'}],
 verse_sub_accounts:[{id:18,user_id:8,verse_id:41,profiledata:{displayName:'Permitted persona',pfp:'/media/test.png',email:'fixture-only@example.invalid',secret:'must-not-project'}}],
 rora_comments:[comment(90,null),...rows]}});
}
const micros=v=>BigInt(Date.parse(v))*1000n+BigInt((String(v).match(/\.(\d+)/)?.[1]||'').padEnd(6,'0').slice(3,6)||0);
function query(table) {
 const read={table,filters:[],limit:null,orders:[]};h.reads.push(read);const predicates=[];
 const result=()=>{
  if(h.failTable===table)return {data:null,error:Error('isolated dependency failure')};
  let rows=(h.tables[table]||[]).filter(r=>predicates.every(p=>p(r)));
  const count=rows.length;
  rows.sort((a,b)=>{for(const [key,ascending] of read.orders){const x=key==='created_at'?micros(a[key]):a[key],y=key==='created_at'?micros(b[key]):b[key];if(x!==y)return(x<y?-1:1)*(ascending?1:-1);}return 0;});
  return {data:rows.slice(0,read.limit??rows.length),count,error:null};
 };
 return {
  select(columns,opts={}){read.columns=columns;read.head=opts.head;return this;},
  eq(k,v){read.filters.push([k,v]);predicates.push(r=>String(r[k])===String(v));return this;},
  is(k,v){read.filters.push([k,v]);predicates.push(r=>(r[k]??null)===v);return this;},
  in(k,vs){predicates.push(r=>vs.map(String).includes(String(r[k])));return this;},
  contains(k,v){const subset=(a,b)=>Object.entries(b).every(([k,v])=>v&&typeof v==='object'?subset(a?.[k],v):a?.[k]===v);predicates.push(r=>subset(r[k],v));return this;},
  order(k,{ascending}){read.orders.push([k,ascending]);return this;},
  limit(n){assert(Number.isInteger(n)&&n>=1&&n<=101);read.limit=n;return this;},
  or(raw){read.cursor=raw;const m=/^created_at\.(gt|lt)\.(.+),and\(created_at\.eq\.(.+),id\.(gt|lt)\.(\d+)\)$/.exec(raw);assert(m&&m[1]===m[4]&&m[2]===m[3]);const [,op,t,,,id]=m;predicates.push(r=>{const d=micros(r.created_at)-micros(t);return op==='gt'?d>0n||(d===0n&&r.id>Number(id)):d<0n||(d===0n&&r.id<Number(id));});return this;},
  maybeSingle(){const r=result();return Promise.resolve({...r,data:r.data?.[0]||null});},
  then(a,b){return Promise.resolve(result()).then(a,b);},
 };
}
const denied=name=>(...args)=>{throw Error(`Unpermitted dependency invoked: ${name}`);};
const real=new Set(['readerRuntimeService.js','showcaseRuntimeService.js','nativeDiscussionReplies.js','readerMetadata.js','showcaseMetadata.js','readerParticipationPolicy.js'].map(p=>PREFIX+p));
const external={
 'node:crypto':{default:crypto},
 'backend-logic/shared/db.js':{supabase:{from:query,rpc:denied('rpc')}},
 'backend-logic/shared/logger.js':{logger:{warn(){},info(){},error(){}}},
 'backend-logic/verseArch/verseModel.js':{
  fetchVerseById:async id=>({verse_id:id,owner_user_id:7,is_predefined:false,compiled_payload:{manifest:{recipe:{key:h.recipe}}}}),
  fetchActiveMembership:async(id,user)=>h.member?h.tables.verse_memberships.find(r=>r.verse_id===id&&r.user_id===user&&r.status==='active'):null},
 'backend-logic/verseArch/services/recipeInstanceService.js':{getActiveRecipeInstanceForVerse:async()=>({id:1,status:'active',recipe_key:h.recipe,archetype_key:h.recipe==='reader'?'editorial_journal':'gallery_showcase'})},
 'backend-logic/verseArch/shared/recipeCompatibilityGate.js':{assertRecipeCompatibility:()=>{}},
 'backend-logic/verseArch/shared/verseContentSubstrate.js':{fetchAuthorizedSelfVersePost:async()=>h.workAllowed?{id:100}:null},
 'backend-logic/verseArch/shared/selfVerseVisibilityPolicy.js':{evaluateSelfVersePostVisibility:()=>({canView:h.workAllowed})},
 [PREFIX+'recipePublicationRead.js']:{filterRecipePublicationRows:async rows=>h.publication?rows:[],getRecipePublicationReview:async()=>null},
 'backend-logic/roraArch/models/blockModel.js':{getBidirectionalBlockedIds:async()=>h.blocked},
 'backend-logic/moderationArch/moderationHooks.js':{filterComments:async rows=>rows.filter(r=>!h.omitted.includes(r.id)).map(r=>h.notices.includes(r.id)?{...r,text:'',_moderation:{viewerVisibility:'removed_notice',reportable:false}}:r),moderateSharedContent:denied('moderation write')},
 'backend-logic/mediaArch/mediaProjection.js':{projectMediaUrl:x=>x},
 'backend-logic/verseArch/schemas/channelHubAccountUrlPolicy.js':{normalizeChannelHubAccountUrl:x=>x?.startsWith('/')?x:null},
 'backend-logic/verseArch/channelHub/profile/profileMedia.js':{PROFILE_MEDIA_RENDITIONS:{AVATAR:'avatar.sq'},toRosterMediaDescriptor:x=>typeof x==='string'&&x.startsWith('/')?{src:x}:null},
};
async function load(ref) {
 const context=vm.createContext({Buffer,URL,URLSearchParams,structuredClone,setTimeout,clearTimeout});const cache=new Map(),stubs=new Map(),sources=new Map();
 const resolve=(spec,parent)=>spec.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(parent),spec)):spec;
 for(const id of real){if(ref===PRIOR&&id.endsWith('/nativeDiscussionReplies.js'))continue;const s=blob(id,ref);sources.set(id,s);for(const m of s.matchAll(/^import\s+([\s\S]*?)\s+from\s+["']([^"']+)["'];/gm)){
  const dep=resolve(m[2],id);if(real.has(dep))continue;const existing=stubs.get(dep)||{};
  if(m[1].trim().startsWith('{'))for(const item of m[1].replace(/[{}]/g,'').split(',').map(s=>s.trim()).filter(Boolean)){const name=item.split(/\s+as\s+/)[0];existing[name]??=denied(dep+':'+name);}
  else if(!m[1].includes('*'))existing.default??=denied(dep+':default');
  stubs.set(dep,existing);
 }}
 for(const [id,values] of Object.entries(external))stubs.set(id,{...(stubs.get(id)||{}),...values});
 async function get(id){if(cache.has(id))return cache.get(id);let mod;if(sources.has(id))mod=new vm.SourceTextModule(sources.get(id),{context,identifier:id});else{assert(stubs.has(id),`Unexpected import: ${id}`);const values=stubs.get(id);mod=new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v]of Object.entries(values))this.setExport(k,v);},{context,identifier:id});}cache.set(id,mod);return mod;}
 return {loaded:[...sources.keys()],async import(file){const m=await get(file);if(m.status==='unlinked')await m.link((s,p)=>get(resolve(s,p.identifier)));if(m.status!=='evaluated')await m.evaluate();return m.namespace;}};
}
const current=await load(SOURCE),previous=await load(PRIOR);
const helper=await current.import(PREFIX+'nativeDiscussionReplies.js');
const checks=[];let traversals=0;
async function check(name,fn){await fn();checks.push(name);}
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const decode=x=>JSON.parse(Buffer.from(x,'base64url').toString());
for(const [recipe,file,listKey,repliesKey,prefix] of [
 ['reader','readerRuntimeService.js','listReaderDiscussion','listReaderDiscussionReplies','READER'],
 ['showcase_wall','showcaseRuntimeService.js','listShowcaseDiscussion','listShowcaseDiscussionReplies','SHOWCASE'],
]) {
 const now=await current.import(PREFIX+file),old=await previous.import(PREFIX+file);
 const args={verseId:41,userId:8,workId:100};const list=extra=>now[listKey]({...args,...extra}),reply=extra=>now[repliesKey]({...args,parentId:90,...extra});
 await check(recipe+': previous source capped and lacks reply endpoint',async()=>{reset(recipe,Array.from({length:103},(_,i)=>comment(1000+i)));const before=await old[listKey](args);assert.equal(before.threads[0].replies.length,100);assert.equal(before.threads[0].repliesNextCursor,undefined);assert.equal(old[repliesKey],undefined);});
 await check(recipe+': interleaved preview + filtered pages complete without gaps',async()=>{
  for(const count of [0,1,99,100,101,137,251])for(const stride of [0,3,7])for(const pageSize of [1,17,100]){
   const children=Array.from({length:count},(_,i)=>comment(1000+i,[90,91,92][i%3],{created_at:`2026-10-16T00:00:00.${String(123450+Math.floor(i/5)).padStart(6,'0')}+00:00`}));
   reset(recipe,[comment(91,null),comment(92,null),...children]);h.omitted=stride?children.filter((_,i)=>i%stride===0).map(r=>r.id):[];
   const first=await list();assert.equal(first.nextCursor,null);assert.equal(first.threads.reduce((n,r)=>n+r.replies.length,0)<=100,true);
   for(const thread of first.threads){const ids=clean(thread.replies.map(r=>r.id));let cursor=thread.repliesNextCursor,lastCursor,loops=0;
    while(cursor){assert(++loops<300);assert.notEqual(cursor,lastCursor);lastCursor=cursor;const next=await reply({parentId:Number(thread.id),cursor,limit:pageSize});ids.push(...next.replies.map(r=>r.id));cursor=next.repliesNextCursor;assert.equal(next.repliesComplete,cursor===null);}
    assert.deepEqual(ids,children.filter(r=>String(r.parent_comment_id)===thread.id&&!h.omitted.includes(r.id)).map(r=>String(r.id)));assert.equal(new Set(ids).size,ids.length);traversals++;
   }
  }
 });
 await check(recipe+': zero-preview roots receive independent beginning cursor',async()=>{reset(recipe,[...Array.from({length:101},(_,i)=>comment(1000+i)),comment(91,null),comment(92,null),comment(2000,91)]);const first=await list();for(const id of ['91','92']){const t=first.threads.find(t=>t.id===id);assert.equal(t.replies.length,0);assert.equal(decode(t.repliesNextCursor).after,null);const n=await reply({parentId:Number(id),cursor:t.repliesNextCursor});assert.deepEqual(clean(n.replies.map(r=>r.id)),id==='91'?['2000']:[]);assert.equal(n.repliesComplete,true);}});
 await check(recipe+': root and reply cursors cannot be interchanged',async()=>{reset(recipe,[comment(91,null),...Array.from({length:103},(_,i)=>comment(1000+i))]);const first=await list({limit:1});assert(first.nextCursor);await assert.rejects(reply({cursor:first.nextCursor}),e=>e.code===prefix+'_DISCUSSION_CURSOR_INVALID');});
 await check(recipe+': filtered replies advance raw cursor and retain safe projection',async()=>{reset(recipe,[comment(1000),comment(1001),comment(1002),comment(1003,90,{edited_at:stamp}),comment(1004,90,{verse_subaccount_id:99})]);h.omitted=[1000,1001,1002];h.notices=[1003];const empty=await reply({limit:3});assert.equal(empty.replies.length,0);assert.equal(decode(empty.repliesNextCursor).after.id,1002);const next=await reply({cursor:empty.repliesNextCursor});assert.equal(next.replies[0].text,'');assert.equal(next.replies[0].editedAt,stamp);assert.equal(next.replies[0]._moderation.reportable,false);assert.equal(next.replies[0].canManage,true);assert.equal(next.replies[1].author,null);assert(!JSON.stringify(next).includes('fixture-only'));assert(!JSON.stringify(next).includes('must-not-project'));});
 for(const disposition of ['missing','wrong-work','nested','blocked','omitted'])await check(recipe+': denies '+disposition+' root before children',async()=>{reset(recipe,[comment(1000)]);const r=h.tables.rora_comments[0];if(disposition==='missing')h.tables.rora_comments.shift();if(disposition==='wrong-work')r.post_id=101;if(disposition==='nested')r.parent_comment_id=89;if(disposition==='blocked'){r.user_id=9;h.blocked=[9];}if(disposition==='omitted')h.omitted=[90];await assert.rejects(reply(),e=>e.httpStatus===404&&e.code===prefix+'_COMMENT_NOT_FOUND');assert.equal(h.reads.filter(r=>r.table==='rora_comments').length,1);});
 for(const disposition of ['membership','persona','work','publication','wrong-verse'])await check(recipe+': rechecks '+disposition+' with an existing cursor',async()=>{reset(recipe,[comment(1000),comment(1001)]);const cursor=(await reply({limit:1})).repliesNextCursor;h.reads=[];if(disposition==='membership')h.member=false;if(disposition==='persona')h.tables.verse_sub_accounts[0].purged_at=stamp;if(disposition==='work')h.workAllowed=false;if(disposition==='publication')h.publication=false;if(disposition==='wrong-verse')h.tables.rora_posts[0].verse_id='42';await assert.rejects(reply({cursor}),e=>[404,503].includes(e.httpStatus));assert.equal(h.reads.filter(r=>r.table==='rora_comments').length,0);});
 await check(recipe+': exact root/work scopes and nonzero user management',async()=>{reset(recipe,[comment(1000),comment(1001,90,{post_id:200}),comment(1002,91),comment(1003,90,{user_id:9})]);const p=await reply();assert.deepEqual(clean(p.replies.map(r=>r.id)),['1000','1003']);assert.equal(p.replies[1].canManage,false);const read=h.reads.find(r=>r.table==='rora_comments'&&r.limit);assert.deepEqual(read.filters,[['post_id',100],['parent_comment_id',90]]);});
 await check(recipe+': microseconds survive deleted cursor row',async()=>{reset(recipe,[comment(1000,90,{created_at:'2026-10-16T00:00:00.123455Z'}),comment(1001),comment(1002),comment(1003,90,{created_at:'2026-10-16T00:00:00.123457Z'})]);const first=await reply({limit:2});assert.equal(decode(first.repliesNextCursor).after.createdAt,stamp);h.tables.rora_comments=h.tables.rora_comments.filter(r=>r.id!==1001);const next=await reply({limit:2,cursor:first.repliesNextCursor});assert.deepEqual(clean(next.replies.map(r=>r.id)),['1002','1003']);});
 await check(recipe+': all cursor binding fields reject tampering before comment lookup',async()=>{reset(recipe,[comment(1000),comment(1001)]);const base=decode((await reply({limit:1})).repliesNextCursor);for(const key of ['version','kind','recipe','verseId','workId','parentId']){h.reads=[];await assert.rejects(reply({cursor:encode({...base,[key]:'other'})}),e=>e.httpStatus===400);assert.equal(h.reads.filter(r=>r.table==='rora_comments').length,0);}for(const cursor of ['=', 'x'.repeat(1025),encode(null),encode({}),encode({...base,after:{id:0,createdAt:stamp}}),encode({...base,after:{id:1000,createdAt:'2026-10-16T00:00:00Z),id.gt.0'}})])await assert.rejects(reply({cursor}),e=>e.httpStatus===400);});
 await check(recipe+': bounded limit and explicit dependency errors',async()=>{reset(recipe,Array.from({length:105},(_,i)=>comment(1000+i)));for(const [input,size] of [[0,20],[-5,1],['invalid',20],[3.8,3],[Infinity,100],[100000,100]]){h.reads=[];const p=await reply({limit:input});assert.equal(p.replies.length,size);assert.equal(h.reads.find(r=>r.table==='rora_comments'&&r.limit).limit,size+1);}h.failTable='rora_comments';await assert.rejects(reply(),/isolated dependency failure/);});
}
await check('Reader discussion-disabled work denies before comment lookup',async()=>{reset();h.tables.rora_posts[0].metadata.reader.discussionEnabled=false;const r=await current.import(PREFIX+'readerRuntimeService.js');await assert.rejects(r.listReaderDiscussionReplies({verseId:41,userId:8,workId:100,parentId:90}),e=>e.code==='READER_DISCUSSION_NOT_FOUND');assert.equal(h.reads.filter(r=>r.table==='rora_comments').length,0);});
const output={source:SOURCE,prior:PRIOR,passed:true,checks,checkCount:checks.length,paginationTraversals:traversals,executedExactModules:current.loaded,limits:['Synthetic persistence/filter/authorization dependencies; no real PostgREST or HTTP router executed.','Media projection dependency mocked; prior independent media review carries unchanged.','Unrelated imported operations throw if invoked; no live modules/network available.']};
fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify(output,null,2)+'\n');
process.stdout.write(JSON.stringify({passed:true,checks:checks.length,paginationTraversals:traversals})+'\n');
