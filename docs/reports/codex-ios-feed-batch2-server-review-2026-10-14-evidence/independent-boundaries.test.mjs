// iMac-authored. Copy to exact S2 backend-logic/tests to run with Vitest.
// Database/RPC, receipt storage and external visibility are isolated boundaries;
// services, persona projection, client retry engine and acknowledgment matcher are real.
import { beforeEach, expect, test, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const h = vi.hoisted(() => ({ tables: {}, queries: [], failTable: null, blocked: [], blockError: false,
  post: null, committed: null, inserts: [], writes: [], counters: [], moderate: [], visible: true, access: true }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    if (!Object.hasOwn(h.tables, table)) throw new Error(`Unexpected table ${table}`);
    h.queries.push(table); const filters = [];
    const result = () => ({ data: h.tables[table].filter(row => filters.every(f => f(row))), error: table === h.failTable ? new Error(`failed ${table}`) : null });
    return { select() { return this; }, order() { return this; },
      eq(k,v) { filters.push(r => String(r[k]) === String(v)); return this; },
      in(k,vs) { filters.push(r => vs.map(String).includes(String(r[k]))); return this; },
      then(resolve) { return Promise.resolve(result()).then(resolve); },
      async maybeSingle() { const r=result(); return { ...r, data: r.data[0] || null }; },
    };
  },
  async rpc(name, payload) {
    if (name === 'adjust_post_counter') { h.counters.push(payload); return { data: null, error: null }; }
    if (name !== 'mutate_owned_rora_comment_v1') throw new Error(`Unexpected RPC ${name}`);
    h.writes.push(payload);
    const row = h.tables.rora_comments.find(r => r.id === payload.p_comment_id && r.post_id === payload.p_post_id && r.user_id === payload.p_user_id);
    if (!row) return { data: { outcome: 'not_found' } };
    Object.assign(row, { text: payload.p_text, edited_at: '2026-10-14T01:00:00Z' });
    return { data: { outcome: 'updated', result: row }, error: null };
  },
} }));
vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {}, info() {} } }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => { if(h.blockError) throw new Error('block read failed'); return h.blocked; }, isBlocked: async () => false }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () => h.post,
  versePostParticipation: async () => ({ participant: true, subaccountId: 18 }), verseMembershipRequired: () => ({}) }));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: async () => {
  if(!h.access) throw Object.assign(new Error('lost access'), { status:403, code:'operation_target_unavailable' }); return {subaccountId:18};
} }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({
  OPERATION_TABLES: { main_comment:'rora_comments' }, CANCELLABLE_OPERATION_KINDS:new Set(['main_message']),
  requestOperation: async req => ({ id:req.headers?.['idempotency-key'], userId:req.session.user.id }),
  readOperationResult: async op => h.committed && op?.userId===8 ? Object.defineProperty({...h.committed},'operationReplayed',{value:true}) : null,
  insertOperationRow: async (_table,payload) => { const row={...payload,id:90,created_at:'2026-10-14T00:00:00Z'}; h.inserts.push(row); h.committed=row; h.tables.rora_comments.push(row); return row; },
  operationError: e => e.status ? {status:e.status,body:{code:e.code}} : null,
  operationTombstoned:async()=>false, cancelOperation:vi.fn(),
}));
vi.mock('../pushArch/pushEligibility.js', () => ({subjectVisible:async()=>h.visible}));
vi.mock('../roraArch/services/messagingService.js', () => ({ownerMainMessageView:vi.fn()}));
vi.mock('../roraArch/services/inboxService.js', () => ({emitPostLiked:vi.fn(),emitPostUnliked:vi.fn(),emitCommentCreated:vi.fn(async()=>{}),emitContentShared:vi.fn(),emitVersePostShared:vi.fn(),emitMentionsFromText:vi.fn()}));
vi.mock('../roraArch/models/messagingModel.js', () => ({findOrCreateDirectThread:vi.fn(),addMessage:vi.fn(),getThreadForUser:vi.fn()}));
vi.mock('../roraArch/models/messageSignalModel.js',()=>({}));
vi.mock('../moderationArch/moderationHooks.js',()=>({moderateComment:async row=>{h.moderate.push(row);},filterComments:async rows=>rows.filter(r=>!r.hidden),moderateMainPost:vi.fn(),filterPosts:vi.fn(),filterSinglePost:vi.fn()}));
vi.mock('../roraArch/services/profileVerseLibraryService.js',()=>({getAccessibleVerseForShare:vi.fn(),recordShare:vi.fn()}));
// Unused Main service dependencies are sealed off; mutateInteraction and its
// real mutateOwnedComment projection execute, with only the RPC boundary mocked.
vi.mock('../roraArch/models/mainContentModel.js',()=>({}));
vi.mock('../mediaArch/mediaInvalidation.js',()=>({dispatchMediaInvalidation:vi.fn()}));
vi.mock('../shared/mediaUpload.js',()=>({uploadToBucket:vi.fn()}));
vi.mock('../mediaArch/mediaProjection.js',()=>({projectMediaUrl:x=>x}));
vi.mock('../roraArch/models/identityModel.js',()=>({resolveUsernames:vi.fn()}));
vi.mock('../roraArch/services/friendActivityService.js',()=>({emitPostedMainContent:vi.fn()}));
vi.mock('../roraArch/services/contentAccessService.js',()=>({applyContentAccess:vi.fn(),guardSingleContent:vi.fn()}));
vi.mock('../mediaArch/mediaRestrictions.js',()=>({recordPostMediaRestriction:vi.fn()}));
vi.mock('../moderationArch/moderation/publicationGate.js',()=>({GATE_OUTCOMES:{},gateBlockFor:vi.fn(),screenForPublication:vi.fn()}));
vi.mock('../moderationArch/moderation/publicationReview.js',()=>({getPostPublicationReview:vi.fn()}));
vi.mock('../shared/resourceStorage.js',()=>({deleteResourceObject:vi.fn()}));
import { createInteractionV2, getInteractionsV2 } from '../roraArch/services/feedInteractionService.js';
import { editInteraction } from '../roraArch/services/mainContentService.js';
import { getOperationResult, cancelOperationRequest } from '../roraArch/reliability/operationService.js';
import { createReliableActions } from '../../rora-frontend/src/platform/reliableActions.js';
import { acknowledgedComment, mergeComments, commentThreads } from '../../rora-frontend/src/main/feed/commentModel.js';
const operationId='12345678-1234-4234-8234-123456789abc';
const request=(body={text:'Original'},userId=8)=>({params:{postId:'100',commentId:'90',kind:'main_comment',operationId},headers:{'idempotency-key':operationId},body,session:{user:{id:userId,username:'PRIVATE_MAIN_NAME',pfp:'PRIVATE_MAIN_PFP'}}});
const response=()=>({statusCode:200,status(n){this.statusCode=n;return this;},set(){return this;},json(body){this.body=body;return this;}});
async function call(handler,req=request()){const res=response();await handler(req,res);return res;}
const row=()=>({id:90,post_id:100,user_id:8,verse_subaccount_id:18,text:'Original',parent_comment_id:null,created_at:'2026-10-14T00:00:00Z'});
beforeEach(()=>{
 Object.assign(h,{queries:[],failTable:null,blocked:[],blockError:false,committed:null,inserts:[],writes:[],counters:[],moderate:[],visible:true,access:true});
 h.post={id:100,user_id:7,verse_id:'41',verse_type:'self_verse',verse_subaccount_id:17};
 h.tables={verses:[{verse_id:41,is_predefined:false,template_key:'channel_hub'}],verse_sub_accounts:[
  {id:17,user_id:7,verse_id:41,versetype:'channel_hub'},
  {id:18,user_id:8,verse_id:41,versetype:'channel_hub',profiledata:{username:'verse-only',displayName:'Verse persona',pfp:'/media/v1/o/avatar.png'}},
 ],verse_memberships:[{user_id:8,verse_id:41,subaccount_id:18,status:'active'}],rora_comments:[],media_legacy_context_aliases:[]};
 vi.clearAllMocks();
 globalThis.fetch=vi.fn(()=>{throw new Error('Network forbidden in isolated review');});
});

test.each(['active','missing','departed','deactivated','purged','blocked','foreign-account','foreign-verse'])('real generic GET/create/edit/recovery retain only %s persona',async disposition=>{
 const p=h.tables.verse_sub_accounts[1];
 if(disposition==='missing')h.tables.verse_sub_accounts.pop();
 if(disposition==='departed')h.tables.verse_memberships=[];
 if(disposition==='deactivated')p.deactivated_at='2026-10-14';
 if(disposition==='purged')p.purged_at='2026-10-14';
 if(disposition==='blocked')h.blocked=[8];
 if(disposition==='foreign-account')p.user_id=9;
 if(disposition==='foreign-verse')p.verse_id=42;
 const created=await call(createInteractionV2); expect(created.statusCode).toBe(201);
 const edited=await call(editInteraction,request({text:'Edited'}));expect(edited.statusCode).toBe(200);
 const read=await call(getInteractionsV2);expect(read.statusCode).toBe(200);
 h.committed=h.tables.rora_comments[0]; const recovered=await call(getOperationResult);expect(recovered.statusCode).toBe(200);
 const all=[created.body.comment,edited.body.interaction,read.body.interactions[0],recovered.body.result.interaction];
 for(const item of all){expect(item.postId).toBe(100);expect(item.username).toBe(disposition==='active'?'verse-only':'Former member');expect(item.author===null).toBe(disposition!=='active');}
 expect(JSON.stringify(all)).not.toContain('PRIVATE_MAIN');expect(h.queries).not.toContain('rora');expect(h.queries).not.toContain('user_profiles');
});

test.each(['verse_sub_accounts','verses','verse_memberships','blocks'])('%s identity failure returns uncertain status, not absence or Main fallback',async table=>{
 h.committed=row(); if(table==='blocks')h.blockError=true;else h.failTable=table;
 const res=await call(getOperationResult);expect(res.statusCode).toBe(503);expect(res.body).toEqual({code:'operation_status_unavailable'});
});

test('IR-FB2-S01: a committed create still reaches moderation when response persona lookup fails',async()=>{
 h.failTable='verse_memberships';
 const failed=await call(createInteractionV2);expect([201,500]).toContain(failed.statusCode);expect(h.inserts).toHaveLength(1);
 h.failTable=null;
 const retry=await call(createInteractionV2);expect(retry.statusCode).toBe(201);expect(h.inserts).toHaveLength(1);expect(h.counters).toHaveLength(1);
 // Desired invariant, intentionally fails on S2: projection must not suppress
 // a committed action's write-time moderation forever through the replay guard.
 expect(h.moderate).toHaveLength(1);
});

function reliable(http){
 const rows=new Map();const store={get:(_a,k)=>rows.get(k),put:(_a,k,v)=>{rows.set(k,v);return true;},remove:(_a,k)=>rows.delete(k),flush:async()=>true};
 return createReliableActions({store,boundary:{capture:()=>1,current:v=>v===1,account:()=>8,onReset:()=>{}},http,uuid:()=>operationId,buildBody:s=>s.fields});
}
const asHttp=res=>{if(res.statusCode>=400)throw Object.assign(new Error('isolated response'),{response:{status:res.statusCode,data:res.body}});return {data:res.body};};
test.each([null,81])('actual retry engine routes committed status through real matcher with parent %s and no second POST',async parent=>{
 h.committed={...row(),parent_comment_id:parent};
 const fields={text:'Original',...(parent?{parentId:parent}:{})};let posts=0,gets=0;
 const actions=reliable({post:async()=>{posts++;throw Object.assign(new Error('lost response'),{response:{status:503}});},get:async()=>{gets++;return asHttp(await call(getOperationResult));}});
 await expect(actions.run(8,'review',{snapshot:{format:'json',fields},endpoint:'/verses/41/reader/works/100/discussion',kind:'main_comment',bodyOperationId:true})).rejects.toThrow();
 const result=await actions.run(8,'review');expect(result.reconciled).toBe(true);expect(posts).toBe(1);expect(gets).toBe(1);
 const recovered=acknowledgedComment(result.data,{native:true,workId:'100'},fields,result.reconciled);expect(recovered.author).toBeNull();expect(recovered.canManage).toBe(false);
 expect(()=>acknowledgedComment(result.data,{native:true,workId:'101'},fields,result.reconciled)).toThrow();
 const typed={...recovered,author:{displayName:'Typed native persona'}};
 const roots=parent?[{id:'81',text:'Root',parentId:null}]:[];
 const merged=mergeComments(roots,[typed],[recovered],[typed]);expect(merged.filter(r=>r.id==='90')).toHaveLength(1);
 expect(commentThreads(merged,true)).toHaveLength(1);if(parent)expect(commentThreads(merged,true)[0].replies).toHaveLength(1);
 expect(actions.clear(8,'review')).toBe(true);
});
test('uncertain not-found retry keeps exact body/header and operation, omitting absent parent',async()=>{
 const sends=[];let gets=0;
 const actions=reliable({get:async()=>{gets++;throw Object.assign(new Error('not found'),{response:{status:404,data:{code:'operation_not_found'}}});},post:async(_url,body,config)=>{sends.push({body,headers:config.headers});if(sends.length===1)throw new Error('uncertain');return {data:{}};}});
 await expect(actions.run(8,'review',{snapshot:{format:'json',fields:{text:'Original'}},endpoint:'/native',kind:'main_comment',bodyOperationId:true})).rejects.toThrow();
 await actions.run(8,'review');expect(gets).toBe(1);expect(sends).toHaveLength(2);expect(sends[0]).toEqual(sends[1]);expect(sends[1].body).toEqual({text:'Original',operationId});expect(sends[1].headers['Idempotency-Key']).toBe(operationId);
});
test('local Cancel after server commit retains journal until status reconciliation; no cancel endpoint or resend',async()=>{
 let posted;const started=new Promise(r=>posted=r);let release;const held=new Promise(r=>release=r);let posts=0;
 const actions=reliable({post:async()=>{posts++;h.committed=row();posted();await held;return {data:{comment:{id:90,text:'Original'}}};},get:async()=>asHttp(await call(getOperationResult))});
 const attempt=actions.run(8,'review',{snapshot:{format:'json',fields:{text:'Original'}},endpoint:'/native',kind:'main_comment'});const caught=attempt.catch(e=>e);
 await started;actions.cancel(8,'review');release();expect((await caught).code).toBe('operation_interrupted');
 expect(actions.get(8,'review')).toMatchObject({id:operationId,state:'unknown',attempts:1});expect(actions.clear(8,'review')).toBe(false);
 const result=await actions.run(8,'review',{checkOnly:true});expect(result.reconciled).toBe(true);expect(posts).toBe(1);
 expect((await call(cancelOperationRequest)).body.code).toBe('operation_cancel_unsupported');
});
test('website W exact normalizer accepts corrected generic create/edit/recovery and null avatars without Main fallback',async()=>{
 const source=readFileSync(process.env.REVIEW_WEBSITE_SOURCE,'utf8');
 const fn=source.slice(source.indexOf('function normalizeCommentRow('),source.indexOf('\nfunction buildCommentTree('));
 const normalize=vm.runInNewContext(`(${fn})`,{Date,Math,Number,String});
 h.tables.verse_sub_accounts[1].profiledata={username:'verse-only'};
 const created=await call(createInteractionV2), edited=await call(editInteraction,request({text:'Edited'})), recovered=await call(getOperationResult);
 for(const raw of [created.body.comment,edited.body.interaction,recovered.body.result.interaction]){
  expect(normalize(raw)).toMatchObject({id:'90',username:'verse-only',pfp:'',userId:8});
  expect(JSON.stringify(normalize(raw))).not.toContain('PRIVATE_MAIN');
 }
});
test('export isolated real service recovery projection for the R9 browser integration check',async()=>{
 h.committed=row();const res=await call(getOperationResult);expect(res.statusCode).toBe(200);
 writeFileSync(process.env.REVIEW_RECOVERY_OUTPUT,JSON.stringify({source:'802668777139f01d7ff459203352587c58a93d35',response:res.body},null,2)+'\n');
});
