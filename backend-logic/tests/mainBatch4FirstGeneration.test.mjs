import { decideVersePost } from '../roraArch/contracts/versePostReadRule.js';
import { beforeEach, expect, test, vi } from 'vitest';
const f=vi.hoisted(()=>({rows:{},writes:[],fail:null,existing:null}));
vi.mock('../shared/db.js',()=>({supabase:{from(table){
 const filters=[];let limit=Infinity;
 const answer=(single=false)=>{const data=(f.rows[table]||[]).filter(r=>filters.every(fn=>fn(r))).slice(0,limit);
   return {data:single?(data[0]||null):data,error:f.fail===table?new Error('isolated unavailable'):null};};
 const q={select:()=>q,eq:(k,v)=>{filters.push(r=>String(r[k])===String(v));return q;},
  in:(k,values)=>{filters.push(r=>values.includes(r[k]));return q;},
  is:(k,v)=>{filters.push(r=>(r[k]??null)===v);return q;},limit:n=>{limit=n;return q;},order:()=>q,
  maybeSingle:async()=>answer(true),single:async()=>answer(true),
  update:patch=>{f.writes.push({table,patch});return q;},
  then:(resolve,reject)=>Promise.resolve(answer()).then(resolve,reject)};return q;
},rpc:async(name)=>{f.writes.push({rpc:name});return {data:[],error:null};}}}));
vi.mock('../shared/supabaseAdmin.js',()=>({supabaseAdmin:{}}));
vi.mock('../shared/logger.js',()=>({logger:{error(){},warn(){},info(){},debug(){}}}));
vi.mock('../roraArch/models/identityModel.js',()=>({subAccCreation:async()=>{f.writes.push('create');return {id:8};}}));
vi.mock('../roraArch/models/verseHubModel.js',async original=>({...await original(),findSubaccountByVerseId:async()=>f.existing,
 getJoinedVerseSubaccounts:async()=>f.existing?[f.existing]:[],findSubaccount:async()=>f.existing,
 reactivateSubaccount:async()=>{f.writes.push('reactivate');return {id:8};}}));
vi.mock('../roraArch/services/recommendationService.js',()=>({recordVerseSignal:async()=>{},recordEventSafe:async()=>{},invalidateSnapshotCache(){}}));
vi.mock('../roraArch/services/verseEventService.js',()=>({recordEventSafe:async()=>{}}));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js',()=>({getVerseMetadata:async()=>({isEnabled:true,isPublic:true,status:'active'})}));
vi.mock('../verseArch/designStudio/designStudioService.js',()=>({designStudioService:{}}));
// MAIN-B5 round 3 (C5-3.04.2): a signed-in outsider gets the Verse's card, never
// the full preview. Recorded here; real behaviour in mainBatch5R3PreviewCatalog.
vi.mock('../roraArch/services/verseCatalogPreview.js',()=>({catalogVersePreview:async(verse,viewer)=>{
 if(!(Number(viewer)>0)||verse.status!=='active')return null;
 (f.catalog||=[]).push({verseId:verse.verse_id,viewer:Number(viewer)});
 return {access:'catalog',verse:{verse_id:verse.verse_id,visibility:verse.visibility},viewer:{isMember:false,joinState:'locked'}};
}}));
vi.mock('../verseArch/controlPlane/supportPolicyStore.js',()=>({loadSupportPolicy:async()=>({})}));
vi.mock('../verseArch/verseModel.js',async original=>({...await original(),
 resolveVerseIdByName:async slug=>f.rows.verses.find(v=>v.slug===slug)?.verse_id,
 fetchVerseBySlug:async slug=>f.rows.verses.find(v=>v.slug===slug),
 fetchVerseById:async id=>f.rows.verses.find(v=>v.verse_id===Number(id)),
 countActiveMembers:async()=>1,countActiveRooms:async()=>0,sumVersePostLikes:async()=>0,fetchVerseLastActivityAt:async()=>null,
 fetchVerseAuthorProfile:async()=>null,fetchSubAccountUser:async()=>null,
 // 2.2.19n S10: the info sheet's post count (a read).
 countVersePosts:async()=>4,
}));
// 2.2.19n S10: the Verse's own like count is a read (this file's database double records every RPC as a write).
vi.mock('../roraArch/services/verseEngagementService.js',async original=>({...await original(),verseOwnLikeCount:async()=>2}));
import { assertFirstGenerationSelfJoin, isFirstGenerationVerse, hasExistingFirstGenerationAccess } from '../verseArch/shared/firstGenerationAdmission.js';
import { joinVerse } from '../roraArch/services/verseHubService.js';
import { verse as enterVerse, getVersePreview, resolveVerse } from '../verseArch/verseService.js';
import { listActiveStarterVerses } from '../roraArch/services/starterVerseService.js';
import { reactivateSubaccount } from '../roraArch/contracts/subaccountCockpit.js';
// B4 production state: Aesthetic is invite_only and first generation. MAIN-B5
// B5-12.2 makes it public again; that state is covered at the end of the file.
const row=(over={})=>({verse_id:1,slug:'aesthetics',template_key:'aesthetics',status:'active',visibility:'invite_only',is_predefined:true,compiled_payload:{name:'Aesthetics'},...over});
const response=()=>({statusCode:200,locals:{},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;},set(){},vary(){}});
const req=body=>({user:{id:28},body,params:{},headers:{},query:{},get:()=>''});
beforeEach(()=>{f.rows={verses:[row()]};f.writes=[];f.fail=null;f.existing=null;});
test('exact legacy identity, manifest and active registry determine generation; failures do not permit joins',async()=>{
 expect(await isFirstGenerationVerse(row())).toBe(true);
 expect(await isFirstGenerationVerse(row({slug:'renamed'}))).toBe(true);
 expect(await isFirstGenerationVerse(row({verse_id:999,slug:'aesthetics'}))).toBe(false);
 expect(await isFirstGenerationVerse(row({compiled_payload:{manifest:{recipe:{key:'reader'}}}}))).toBe(false);
 f.rows.verse_recipe_instances=[{verse_id:1,status:'active'}];expect(await isFirstGenerationVerse(row())).toBe(false);
 f.fail='verse_recipe_instances';await expect(isFirstGenerationVerse(row())).rejects.toThrow('isolated unavailable');
});
test('active predefined persona preserves access without manufactured membership; inactive/purged/wrong type do not',async()=>{
 for(const extra of [{deactivated_at:'2026-01-01'},{purged_at:'2026-01-01'},{versetype:'tech'},{verse_id:2}]){
  f.rows.verse_sub_accounts=[{id:8,user_id:28,versetype:'aesthetics',...extra}];expect(await hasExistingFirstGenerationAccess(row(),28)).toBe(false);
 }
 f.rows.verse_sub_accounts=[{id:8,user_id:28,versetype:'aesthetic'}];expect(await hasExistingFirstGenerationAccess(row(),28)).toBe(true);
 await expect(assertFirstGenerationSelfJoin({verseType:'aesthetics',userId:28})).resolves.toBeUndefined();expect(f.writes).toEqual([]);
});
test('self-Verse access requires exact active membership or owner, not an orphan persona',async()=>{
 const v=row({verse_id:145,slug:'spiders',template_key:'aesthetic_club',is_predefined:false,owner_user_id:30});
 expect(await hasExistingFirstGenerationAccess(v,30)).toBe(true);
 f.rows.verse_sub_accounts=[{user_id:28,versetype:'aesthetic_club',verse_id:145}];expect(await hasExistingFirstGenerationAccess(v,28)).toBe(false);
 f.rows.verse_memberships=[{id:1,verse_id:145,user_id:28,status:'active'}];expect(await hasExistingFirstGenerationAccess(v,28)).toBe(true);
 f.rows.verse_memberships[0].status='left';expect(await hasExistingFirstGenerationAccess(v,28)).toBe(false);
});
test.each([{verseType:'aesthetics'},{verseType:'aesthetics',verseId:1}])('Main join denies first-generation outsider for %j before mutation',async body=>{
 const res=response();await joinVerse(req(body),res);expect(res.statusCode).toBe(403);expect(res.body.code).toBe('VERSE_INVITE_ONLY');expect(f.writes).toEqual([]);
});
test('Main rejoin cannot reactivate a departed first-generation member; active member remains idempotent',async()=>{
 f.existing={id:8,versetype:'aesthetics',deactivated_at:'2026-01-01'};
 let res=response();await joinVerse(req({verseType:'aesthetics',verseId:1}),res);expect(res.statusCode).toBe(403);expect(f.writes).toEqual([]);
 f.existing={id:8,versetype:'aesthetics'};f.rows.verse_sub_accounts=[{...f.existing,user_id:28}];
 res=response();await joinVerse(req({verseType:'aesthetics',verseId:1}),res);expect(res.statusCode).toBe(200);expect(res.body.alreadyJoined).toBe(true);expect(f.writes).toEqual([]);
});
test('direct entry cannot create a first-generation identity before the operator data update',async()=>{
 const r=req({verseName:'aesthetics'});r.params.verseId='1';const res=response();await enterVerse(r,res);
 expect(res.statusCode).toBe(403);expect(res.body.code).toBe('VERSE_INVITE_ONLY');expect(f.writes).toEqual([]);
});
test('cockpit restore cannot bypass first-generation admission',async()=>{
 f.rows.verse_sub_accounts=[{id:8,user_id:28,versetype:'aesthetics',deactivated_at:'2026-01-01'}];
 await expect(reactivateSubaccount(28,8)).rejects.toMatchObject({code:'VERSE_INVITE_ONLY'});expect(f.writes).toEqual([]);
});
test('starter onboarding does not automatically join first-generation Verses',async()=>{
 expect(await listActiveStarterVerses()).toEqual([]);expect(f.writes).toEqual([]);
});
test('first-generation preview denies outsider and preserves member-only full preview through legacy persona',async()=>{
 // Round 3: the outsider's answer is the card-only preview (access "catalog"), never the full one.
 f.catalog=[];const r=req({});r.params.slug='aesthetics';let res=response();await getVersePreview(r,res);
 expect(res.statusCode).toBe(200);expect(res.body.access).toBe('catalog');expect(res.body.viewer.isMember).toBe(false);expect(f.catalog).toEqual([{verseId:1,viewer:28}]);
 f.rows.verse_sub_accounts=[{id:8,user_id:28,versetype:'aesthetics'}];
 res=response();await getVersePreview(r,res);expect(res.statusCode).toBe(200);expect(res.body.viewer).toMatchObject({isMember:true,cta:'enter'});expect(res.body.verse.visibility).toBe('invite_only');
 expect(f.writes).toEqual([]);
});
test('recipe public and unlisted join behavior stays unchanged',async()=>{
 f.rows.verses=[row({verse_id:219,slug:'quiet-machines',template_key:'aesthetic_club',visibility:'public',is_predefined:false,compiled_payload:{manifest:{recipe:{key:'reader'}}}})];
 let res=response();await joinVerse(req({verseType:'aesthetic_club',verseId:219}),res);expect(res.statusCode).toBe(201);
 f.writes=[];f.rows.verses[0].visibility='unlisted';res=response();await joinVerse(req({verseType:'aesthetic_club',verseId:219}),res);expect(res.statusCode).toBe(403);expect(f.writes).toEqual([]);
});


test('slug resolution preserves legacy persona access after invite-only migration',async()=>{
 f.rows.verses[0].visibility='invite_only';const r=req({});r.params.verseName='aesthetics';let res=response();
 await resolveVerse(r,res);expect(res.statusCode).toBe(404);
 f.rows.verse_sub_accounts=[{id:8,user_id:28,versetype:'aesthetics'}];res=response();await resolveVerse(r,res);
 expect(res.statusCode).toBe(200);expect(res.body.verseId).toBe(1);expect(f.writes).toEqual([]);
});


test('Main post access preserves active legacy persona after visibility change without widening post tiers',()=>{
 const v=row({visibility:'invite_only'}),author={id:30,user_id:30,verse_id:null,versetype:'aesthetics',deactivated_at:null,purged_at:null,acc_settings:{}};
 const seat={id:28,user_id:28,verse_id:null,versetype:'aesthetic',deactivated_at:null,purged_at:null,acc_settings:{}};
 const post={id:1,user_id:30,verse_subaccount_id:30,verse_id:'1',verse_type:'aesthetics',visibility:'public',metadata:{}};
 const facts={viewerId:28,verseById:new Map([['1',v]]),predefinedVerses:[v],personaById:new Map([['30',author]]),viewerPersonas:[seat]};
 expect(decideVersePost(post,facts)).toMatchObject({readable:true,participation:{participant:true,subaccountId:28}});
 for(const extra of [{deactivated_at:'now'},{purged_at:'now'},{verse_id:2},{versetype:'tech'}])
  expect(decideVersePost(post,{...facts,viewerPersonas:[{...seat,...extra}]}).readable).toBe(false);
 expect(decideVersePost(post,{...facts,viewerId:29}).readable).toBe(false);
 expect(decideVersePost({...post,visibility:'private'},facts).readable).toBe(false);
 expect(decideVersePost({...post,visibility:'followers'},facts).readable).toBe(false);
 expect(decideVersePost(post,{...facts,containedVerseIds:new Set(['1'])}).readable).toBe(false);
});


// MAIN-B5 B5-12.2 (owner decision 2026-10-17): once its row is public,
// Aesthetic is an ordinary public predefined Verse: not first generation,
// joinable, restorable, and new users are joined to it again. Tech, Anime and
// Car stay first generation (Predefined shelf, invite-only admission).
test('B5-12.2: a public Aesthetic is not first generation; Tech stays first generation', async () => {
 expect(await isFirstGenerationVerse(row({visibility:'public'}))).toBe(false);
 expect(await isFirstGenerationVerse(row({verse_id:2,slug:'tech',template_key:'tech',visibility:'public'}))).toBe(true);
 expect(await isFirstGenerationVerse(row({verse_id:2,slug:'tech',template_key:'tech'}))).toBe(true);
});
test('B5-12.2: an outsider may join a public Aesthetic; starter onboarding joins new users to it', async () => {
 f.rows.verses=[row({visibility:'public'})];
 await expect(assertFirstGenerationSelfJoin({verse:row({visibility:'public'}),verseId:1,verseType:'aesthetics',userId:28})).resolves.toBeUndefined();
 await expect(assertFirstGenerationSelfJoin({verseType:'aesthetics',userId:28})).resolves.toBeUndefined();
 expect((await listActiveStarterVerses()).map(v=>v.verseId)).toEqual([1]);
});
test('B5-12.2: cockpit restore of an Aesthetic persona is allowed once Aesthetic is public', async () => {
 f.rows.verses=[row({visibility:'public'})];
 f.rows.verse_sub_accounts=[{id:8,user_id:28,versetype:'aesthetics',deactivated_at:'2026-01-01'}];
 await expect(assertFirstGenerationSelfJoin({verseType:'aesthetics',userId:28})).resolves.toBeUndefined();
});
