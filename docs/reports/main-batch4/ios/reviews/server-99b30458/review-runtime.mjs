// Independent offline review. Exact function bodies are extracted from Git;
// privacy/media/access helpers execute as full modules. DB and unrelated preview
// metadata/containment/session boundaries are synthetic. No HTTP, device or writes.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../../../../../..');
const SOURCE='99b30458b3574cf52412f2976a231bba22259b4c',PRIOR='59f9d63cee96d30a45591f7d521707f9b9cb038f';
const MODEL='backend-logic/verseArch/verseModel.js',SERVICE='backend-logic/verseArch/verseService.js';
const CONTENT='backend-logic/roraArch/models/mainContentModel.js';
const REAL=['backend-logic/roraArch/models/blockModel.js','backend-logic/roraArch/contracts/profileVisibility.js',
 'backend-logic/roraArch/contracts/profileDefaults.js','backend-logic/mediaArch/mediaProjection.js',
 'backend-logic/mediaArch/mediaReference.js','backend-logic/mediaArch/mediaContract.js',
 'backend-logic/verseArch/contracts/versePreviewAccess.js','shared/legal/releaseGuard.mjs'];
const cacheBlobs=new Map();
const blob=(p,ref=SOURCE)=>{const k=ref+':'+p;if(!cacheBlobs.has(k))cacheBlobs.set(k,execFileSync('git',['show',k],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024}));return cacheBlobs.get(k);};
const clean=x=>JSON.parse(JSON.stringify(x)),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const excerpts={};
function extract(file,name,ref=SOURCE){
 const src=blob(file,ref),pattern=new RegExp(`^(?:export )?(?:async )?function ${name}\\(`,'m');
 const m=pattern.exec(src);assert(m,`missing function ${name}`);const end=src.indexOf('\n}\n',m.index);assert(end>m.index);
 const out=src.slice(m.index,end+3);excerpts[`${ref}:${file}:${name}`]=hash(out);
 return out.startsWith('export ')?out:`export ${out}`;
}
const h={};
const stored=id=>`https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/rora/${id}/pfp/review.png?v=9&discard=1`;
const profile=(id,picture=stored(id),visibility='public')=>({user_id:id,profile_picture:picture,privacy_settings:{profileVisibility:visibility}});
const setting=(id,visibility)=>({user_id:id,settings:{privacy:{profileVisibility:visibility}}});
function reset(){Object.assign(h,{reads:[],warnings:[],calls:[],accounts:[{id:30,username:'same name',name:'Creator30'},{id:28,username:'same name',name:'Viewer28'}],
 profiles:[profile(28),profile(30)],settings:[],friends:[{user_id:30,friend_id:28}],blocks:[],errorTable:null,throwTable:null,contained:false,
 verse:{verse_id:195,owner_user_id:30,slug:'fixture',status:'active',visibility:'public',template_key:'fixture_template',is_predefined:false,
  compiled_payload:{name:'Fixture',manifest:{kind:'self-verse'}},builder_config:{authorDescription:'Creator description'}},members:[28],invite:null});}
function from(table){
 assert(['rora','user_profiles','rora_main_settings','friends','user_blocks'].includes(table));
 const r={table,filters:{}};h.reads.push(r);
 function answer(){
  if(h.throwTable===table)throw Error('isolated failure');if(h.errorTable===table)return {error:{code:'isolated-unavailable'},data:null};
  let rows={rora:h.accounts,user_profiles:h.profiles,rora_main_settings:h.settings,friends:h.friends,user_blocks:h.blocks}[table];
  rows=rows.filter(n=>Object.entries(r.filters).every(([k,v])=>Array.isArray(v)?v.includes(n[k]):n[k]===v));
  if(r.or){const m=/^and\(user_id.eq.(\d+),blocked_user_id.eq.(\d+)\),and\(user_id.eq.(\d+),blocked_user_id.eq.(\d+)\)$/.exec(r.or);assert(m,r.or);
   rows=rows.filter(n=>(n.user_id===Number(m[1])&&n.blocked_user_id===Number(m[2]))||(n.user_id===Number(m[3])&&n.blocked_user_id===Number(m[4])));}
  if(r.limit)rows=rows.slice(0,r.limit);
  return {data:r.single?(rows[0]||null):rows,error:null};
 }
 return {select(s){r.columns=s;return this;},eq(k,v){r.filters[k]=v;return this;},in(k,v){r.filters[k]=clean(v);return this;},
  or(s){r.or=s;return this;},limit(n){r.limit=n;return this;},maybeSingle(){r.single=true;return Promise.resolve().then(answer);},
  then(a,b){return Promise.resolve().then(answer).then(a,b);}};
}
const db={supabase:{from}},logger={warn(...a){h.warnings.push(clean(a));},info(){},error(){}};
async function load(ref){
 const context=vm.createContext({Buffer,URL,URLSearchParams,Date,process:{env:{RORA_PUBLIC_MEDIA_ORIGIN:'https://api.rorasocial.com',SUPABASE_URL:'https://storage.example.invalid',RORA_MEDIA_REFERENCE_SECRET:'independent-review-fixture'}}});
 const modules=new Map();let model;
 const mocked={crypto:{default:crypto},path:{default:path},'node:crypto':{createHash:crypto.createHash},
  'node:fs':{readFileSync(url,encoding){const p=new URL(url).pathname.replace(/^\/review-source\//,'');const out=blob(p,ref);return encoding?out:Buffer.from(out);}},
  'backend-logic/shared/db.js':db,'backend-logic/shared/logger.js':{logger},
  'backend-logic/roraArch/models/settingsModel.js':{},'backend-logic/roraArch/models/socialModel.js':{},
  'review:preview-deps':{getTraceId:()=> 'isolated-trace',sendError:(res,t,status,error)=>res.status(status).json({error,traceId:t}),logError:()=>{},logger,
   getVerseMetadata:async()=>null,effectiveBuilderSurface:v=>v.builder_config||{},resolveVerseHeroImages:()=>({heroImageUrl:null,backgroundImageUrl:null}),
   foundingAtFor:()=>null,buildVerseSupportAttachment:()=>({}),loadSupportPolicy:async()=>({}),accountLifecycleModel:{findDormancyForVerse:async()=>null},
   ACCESS_CLASS:{PREVIEW:'preview'},blockStatesFor:()=>[],refuseIfContained:async res=>{if(!h.contained)return false;res.status(404).json({error:'contained'});return true;}},
 };
 const resolve=(s,p)=>s.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(p),s)):s;
 function transformed(id){
  if(id===MODEL)return `import {supabase} from '../shared/db.js';import {logger} from '../shared/logger.js';
   import {isBlocked} from '../roraArch/models/blockModel.js';import {areFriends} from '../roraArch/models/mainContentModel.js';
   import {canViewAtVisibility,getEffectiveProfileVisibilityMany} from '../roraArch/contracts/profileVisibility.js';
   import {resolveProfilePicture} from '../roraArch/contracts/profileDefaults.js';\n${extract(MODEL,'fetchVerseAuthorProfile',ref)}`;
  if(id===CONTENT)return `import {supabase} from '../../shared/db.js';\n${extract(CONTENT,'areFriends',ref)}`;
  if(id===SERVICE)return `import * as verseModel from 'review:verse-model';
   import {versePreviewAccess,invitationPreview,privatePreviewCache} from './contracts/versePreviewAccess.js';
   import {getTraceId,sendError,logError,logger,getVerseMetadata,effectiveBuilderSurface,resolveVerseHeroImages,foundingAtFor,buildVerseSupportAttachment,loadSupportPolicy,accountLifecycleModel,ACCESS_CLASS,blockStatesFor,refuseIfContained} from 'review:preview-deps';\n`
   +['cleanPreviewUrl','formatPreviewCount','buildPreviewActivityLabel','normalizePreviewStatRows','buildVersePreviewPayload','getVersePreview'].map(n=>extract(SERVICE,n,ref)).join('\n');
  return blob(id,ref);
 }
 async function get(id){
  if(modules.has(id))return modules.get(id);let m;
  if(REAL.includes(id)||[MODEL,SERVICE,CONTENT].includes(id))m=new vm.SourceTextModule(transformed(id),{context,identifier:id,
   initializeImportMeta(meta){meta.url='file:///review-source/'+id;},
   importModuleDynamically:async(s,p)=>{const dep=await get(resolve(s,p.identifier));if(dep.status==='unlinked')await dep.link(linker);if(dep.status!=='evaluated')await dep.evaluate();return dep;}});
  else {assert(Object.hasOwn(mocked,id),`unexpected import ${id}`);const values=mocked[id];m=new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v]of Object.entries(values))this.setExport(k,v);},{context,identifier:id});}
  modules.set(id,m);return m;
 }
 const linker=(s,p)=>get(resolve(s,p.identifier));
 async function imp(id){const m=await get(id);if(m.status==='unlinked')await m.link(linker);if(m.status!=='evaluated')await m.evaluate();return m.namespace;}
 model=await imp(MODEL);
 mocked['review:verse-model']={fetchVerseAuthorProfile:model.fetchVerseAuthorProfile,fetchVerseBySlug:async slug=>{h.calls.push(['slug',slug]);return slug==='fixture'?{verse_id:195}:null;},
  fetchVerseById:async id=>{h.calls.push(['id',id]);return h.verse;},fetchInviteByToken:async()=>h.invite,
  fetchActiveMembership:async(id,uid)=>{h.calls.push(['member',id,uid]);return h.members.includes(Number(uid))?{verse_id:id,user_id:uid}:null;},
  fetchSubAccountUser:async()=>null,countActiveMembers:async()=>2,countActiveRooms:async()=>1,sumVersePostLikes:async()=>3,fetchVerseLastActivityAt:async()=>null};
 return {model,service:await imp(SERVICE),reference:await imp('backend-logic/mediaArch/mediaReference.js'),legal:await imp('shared/legal/releaseGuard.mjs')};
}
reset();const api=await load(SOURCE),old=await load(PRIOR);
const author=(viewer=null,id=30,a=api)=>a.model.fetchVerseAuthorProfile(id,{viewerUserId:viewer});
const identity=url=>api.reference.resolveOwnMediaUrl(url)?.objectKey;
async function preview(viewer=null,{slug='fixture',invite=''}={},a=api){
 const res={statusCode:200,headers:{},varies:[],set(k,v){this.headers[k]=v;return this;},vary(v){this.varies.push(v);return this;},status(n){this.statusCode=n;return this;},json(v){this.body=clean(v);return this;}};
 await a.service.getVersePreview({params:{slug},user:viewer?{id:viewer}:null,get:()=>invite},res);return res;
}
const checks=[];let matrixCases=0;
async function check(name,fn){reset();await fn();checks.push(name);}
await check('prior returns raw picture; candidate resolves exact creator despite same-name viewer',async()=>{
 assert.equal((await author(28,30,old)).avatarUrl,stored(30));const p=await author(28);assert.equal(identity(p.avatarUrl),'rora/30/pfp/review.png');
 assert.deepEqual(Object.keys(clean(p)).sort(),['avatarUrl','displayName','userId','username']);assert.equal(p.userId,30);assert.equal(p.displayName,'Creator30');
 assert.deepEqual(h.reads.slice(2,4).map(r=>r.filters),[{id:30},{user_id:30}]);
});
await check('Main-over-legacy visibility matrix including anonymous, self, stranger and friend',async()=>{
 for(const main of [undefined,'public','friends','private','everyone','followers','no_one','none','self'])for(const legacy of [undefined,'public','friends','private'])for(const viewer of [null,28,30,77]){
  h.settings=main===undefined?[]:[setting(30,main)];h.profiles=[profile(30)];h.profiles[0].privacy_settings=legacy===undefined?{}:{profileVisibility:legacy};
  const effective=main??legacy??'public',level=['everyone','public'].includes(effective)?'public':['friends','followers'].includes(effective)?'friends':'private';
  assert.equal(!!(await author(viewer)).avatarUrl,viewer===30||level==='public'||(level==='friends'&&viewer===28),JSON.stringify([main,legacy,viewer]));matrixCases++;
 }
});
await check('both block directions deny; restrict and unrelated pairs do not',async()=>{
 for(const [a,b]of [[28,30],[30,28]]){h.blocks=[{user_id:a,blocked_user_id:b,kind:'block'}];assert.equal((await author(28)).avatarUrl,null);}
 for(const row of [{user_id:28,blocked_user_id:30,kind:'restrict'},{user_id:30,blocked_user_id:77,kind:'block'}]){h.blocks=[row];assert(identity((await author(28)).avatarUrl));}
 assert(h.reads.filter(r=>r.table==='user_blocks').every(r=>r.filters.kind==='block'&&r.limit===1));
});
await check('exact friendship query does not scan or substitute reverse/unrelated rows',async()=>{
 h.settings=[setting(30,'friends')];h.friends=[{user_id:28,friend_id:30},{user_id:30,friend_id:77}];assert.equal((await author(28)).avatarUrl,null);
 h.friends.push({user_id:30,friend_id:28});assert(identity((await author(28)).avatarUrl));
 assert(h.reads.filter(r=>r.table==='friends').every(r=>r.single&&r.filters.user_id===30&&r.filters.friend_id===28));
});
for(const table of ['rora_main_settings','user_blocks','friends'])for(const kind of ['errorTable','throwTable'])await check(`${table} ${kind} withholds picture`,async()=>{
 h.settings=[setting(30,'friends')];h[kind]=table;const p=await author(28);assert.equal(p.avatarUrl,null);assert.equal(p.userId,30);
});
await check('missing/malformed pictures retain identity without extra authority reads',async()=>{
 for(const p of [null,'',' ',{},[],42]){h.profiles=[profile(30,p)];h.reads=[];assert.equal((await author(28)).avatarUrl,null);assert.equal(h.reads.length,2);}
 h.profiles=[];assert.equal((await author(28)).avatarUrl,null);
});
await check('self uses own picture with no unrelated relationship/settings dependency',async()=>{
 h.settings=[setting(30,'private')];h.errorTable='rora_main_settings';assert(identity((await author(30)).avatarUrl));assert.equal(h.reads.length,2);
});
await check('source identity/version preserved, canonical/local/external/default semantics unchanged',async()=>{
 const p=await author(28),u=new URL(p.avatarUrl);assert.equal(u.origin,'https://api.rorasocial.com');assert.equal(u.searchParams.get('v'),'9');assert.equal(u.searchParams.has('discard'),false);
 const ref=api.reference.resolveOwnMediaUrl(p.avatarUrl);assert.equal(ref.bucket,'rora-media');assert.equal(ref.objectKey,'rora/30/pfp/review.png');
 for(const v of [p.avatarUrl,'/brand/custom.png','https://outside.example/avatar.png','https://unrelated.supabase.co/storage/v1/object/public/rora-media/a.png']){h.profiles=[profile(30,v)];assert.equal((await author(28)).avatarUrl,v);}
 for(const v of ['null','undefined','https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg']){h.profiles=[profile(30,v)];assert.equal((await author(28)).avatarUrl,'/brand/default-avatar.png');}
});
await check('current privacy and avatar are re-read without cached decoration',async()=>{
 assert(identity((await author(28)).avatarUrl));h.settings=[setting(30,'private')];assert.equal((await author(28)).avatarUrl,null);
 h.settings=[setting(30,'public')];h.profiles=[profile(30,stored(300))];assert.equal(identity((await author(28)).avatarUrl),'rora/300/pfp/review.png');
});
await check('invalid owner or absent account cannot select viewer identity',async()=>{
 for(const id of [null,0,-1,'no-id'])assert.equal(await author(28,id),null);assert.equal(await author(28,999),null);
});
await check('full handler forwards current viewer; keeps cache, description and other response fields',async()=>{
 h.settings=[setting(30,'friends')];const a=await preview(28),b=await preview(77);assert.equal(a.statusCode,200);assert(identity(a.body.author.avatarUrl));assert.equal(b.body.author.avatarUrl,null);
 assert.equal(a.body.author.description,'Creator description');assert.equal(a.body.verse.verse_id,195);
 assert.equal(a.headers['Cache-Control'],'private, no-store');assert.equal(a.headers['CDN-Cache-Control'],'no-store');assert.deepEqual(a.varies,['Cookie','X-Verse-Invite']);
 const previous=await preview(28,{},old);delete previous.body.author.avatarUrl;delete a.body.author.avatarUrl;assert.deepEqual(a.body,previous.body);
});
await check('restricted previews reject before author reads; permitted member still hydrates',async()=>{
 for(const visibility of ['private','invite_only']){h.verse.visibility=visibility;h.reads=[];assert.equal((await preview(77)).statusCode,404);assert.equal(h.reads.length,0);assert.equal((await preview(28)).statusCode,200);}
});
await check('valid restricted invitation exposes only admission card; wrong/expired invitation denies',async()=>{
 h.verse.visibility='invite_only';h.invite={verse_id:195,expires_at:'2099-01-01T00:00:00Z',max_uses:2,use_count:0};
 const r=await preview(77,{invite:'fixture'});assert.equal(r.statusCode,200);assert(!r.body.author&&!r.body.stats);assert.equal(h.reads.length,0);
 for(const delta of [{verse_id:196},{expires_at:'2000-01-01T00:00:00Z'},{use_count:2},{recipient_user_id:99}]){const save={...h.invite};Object.assign(h.invite,delta);assert.equal((await preview(77,{invite:'fixture'})).statusCode,404);h.invite=save;}
});
await check('terminal, missing and contained Verse never reaches author; predefined has null author',async()=>{
 for(const status of ['archived','discarded']){h.verse.status=status;assert.equal((await preview(30)).statusCode,404);}h.verse.status='active';h.contained=true;assert.equal((await preview(28)).statusCode,404);
 assert.equal((await preview(28,{slug:'missing'})).statusCode,404);assert.equal((await preview(28,{slug:''})).statusCode,400);assert.equal(h.reads.length,0);
 h.contained=false;h.verse.is_predefined=true;assert.equal((await preview()).body.author,null);assert.equal(h.reads.length,0);
});
await check('account/profile errors preserve existing null-author preview fallback',async()=>{
 for(const table of ['rora','user_profiles'])for(const kind of ['errorTable','throwTable']){h.errorTable=h.throwTable=null;h[kind]=table;const r=await preview(28);assert.equal(r.statusCode,200);assert.equal(r.body.author,null);}
});
await check('bounded queries: owner2, anonymous3, other public4 and friends5',async()=>{
 for(const [viewer,visibility,count]of [[30,'private',2],[null,'public',3],[28,'public',4],[28,'friends',5]]){h.settings=[setting(30,visibility)];h.reads=[];await author(viewer);assert.equal(h.reads.length,count);}
});
await check('exact candidate legal integrity and unchanged activation refusal',async()=>{
 const r=api.legal.assertLegalArtifactIntegrity({verifySources:true});assert.equal(r.activationAllowed,false);assert.equal(Object.keys(r.sourceBindings).length,306);
 assert.throws(()=>api.legal.assertLegalReleaseReady({verifySources:true}),e=>e.code==='legal_release_not_ready'&&!e.issues.some(s=>s.startsWith('source_')));
});
const result={source:SOURCE,prior:PRIOR,passed:true,checkCount:checks.length,matrixCases,checks,fullModules:REAL,extractedFunctions:excerpts,
 sourceHashes:Object.fromEntries([...REAL,MODEL,SERVICE,CONTENT].map(p=>[p,hash(blob(p))])),
 scope:'Exact extracted creator/preview/friendship functions and full privacy/block/media/access/legal helpers. Synthetic DB/metadata/containment; no whole-module startup, Express/auth HTTP, database, bytes/decode, production or device verification.'};
fs.writeFileSync(path.join(HERE,'runtime-checks.json'),JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify({passed:true,checks:checks.length,matrixCases,legalBindings:306,activationAllowed:false})+'\n');
