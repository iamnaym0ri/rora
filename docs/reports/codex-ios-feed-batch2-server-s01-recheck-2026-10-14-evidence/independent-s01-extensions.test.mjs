// IR-FB2-S01, extending iMac's independent committed-create/replay regression.
// Real create service and persona projector; DB/receipt/authority/hooks isolated.
import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ tables: {}, failTable: null, blockError: false,
  committed: null, inserts: [], counters: [], moderation: [] }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    if (!Object.hasOwn(h.tables, table)) throw new Error(`Unexpected table ${table}`);
    h.events.push('query:'+table); const filters = [];
    const result = () => ({ data: h.tables[table].filter(row => filters.every(f => f(row))),
      error: table === h.failTable ? new Error(`failed ${table}`) : null });
    return { select() { return this; }, eq(k,v) { filters.push(r => String(r[k]) === String(v)); return this; },
      in(k,vs) { filters.push(r => vs.map(String).includes(String(r[k]))); return this; },
      then(resolve) { return Promise.resolve(result()).then(resolve); },
      async maybeSingle() { const r=result(); return { ...r, data:r.data[0] || null }; },
    };
  },
  async rpc(name,payload) {
    if (name !== 'adjust_post_counter') throw new Error(`Unexpected RPC ${name}`);
    h.events.push('counter'); h.counters.push(payload); return { data:null, error:null };
  },
} }));
vi.mock('../shared/logger.js', () => ({ logger: { error(...args) {h.logs.push(args);}, warn() {} } }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => {
  if(h.blockError) throw new Error('block read failed'); return [];
} }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () =>
  ({ id:100, user_id:7, verse_id:'41', verse_type:'self_verse', verse_subaccount_id:17 }),
  versePostParticipation: async () => ({ participant:true, subaccountId:18 }), verseMembershipRequired: () => ({}),
}));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: async () => {if(h.accessDenied)throw Object.assign(new Error('Access ended'),{status:403});return { subaccountId:18 };} }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({
  requestOperation: async () => ({ id:'12345678-1234-4234-8234-123456789abc', userId:8 }),
  readOperationResult: async () => h.committed && Object.defineProperty({ ...h.committed },'operationReplayed',{ value:true }),
  insertOperationRow: async (_table,payload) => {
    const row={ ...payload,id:90,created_at:'2026-10-14T00:00:00Z' };
    h.events.push('insert'); h.inserts.push(row); h.committed=row; h.tables.rora_comments.push(row); return row;
  }, operationError: () => null,
}));
vi.mock('../roraArch/services/mainContentService.js', () => ({}));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked:vi.fn(),emitPostUnliked:vi.fn(),
  emitCommentCreated:vi.fn(async()=>{}),emitContentShared:vi.fn(),emitVersePostShared:vi.fn() }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread:vi.fn(),addMessage:vi.fn(),getThreadForUser:vi.fn() }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({}));
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateComment:async (row, origin) => {h.events.push('moderation');h.origins.push(origin);h.moderation.push(row);if(h.rejectHook)throw Error('Isolated hook rejection');if(h.holdHook)await h.holdHook;},filterComments:async rows => rows }));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare:vi.fn(),recordShare:vi.fn() }));
import { createInteractionV2 } from '../roraArch/services/feedInteractionService.js';
const request = parent => ({ params:{ postId:'100' },headers:{ 'idempotency-key':'12345678-1234-4234-8234-123456789abc' },
  body:{ text:'Original', ...(parent ? { parentCommentId:parent } : {}) },session:{ user:{ id:8,username:'PRIVATE_MAIN_NAME',pfp:'PRIVATE_MAIN_PFP' } } });
async function call(req) {
  const res={ statusCode:200,status(n) { this.statusCode=n;return this; },json(body) { this.body=body;return this; } };
  await createInteractionV2(req,res);return res;
}
beforeEach(() => {globalThis.fetch=vi.fn(()=>{throw Error('Network forbidden in isolated review');});
  Object.assign(h,{ failTable:null,blockError:false,committed:null,inserts:[],counters:[],moderation:[],events:[],origins:[],logs:[],accessDenied:false,rejectHook:false,holdHook:null });
  h.tables={ verses:[{ verse_id:41,is_predefined:false,template_key:'channel_hub' }],verse_sub_accounts:[
    { id:17,user_id:7,verse_id:41,versetype:'channel_hub' },
    { id:18,user_id:8,verse_id:41,versetype:'channel_hub',profiledata:{ username:'verse-only' } },
  ],verse_memberships:[{ user_id:8,verse_id:41,subaccount_id:18,status:'active' }],rora_comments:[],media_legacy_context_aliases:[] };
});

const cases=['verse_sub_accounts','verses','verse_memberships','blocks'].flatMap(table=>[null,81].map(parent=>({table,parent})));
function seedParent(parent){if(parent)h.tables.rora_comments.push({id:parent,post_id:100,user_id:7,verse_subaccount_id:17,text:'Root',parent_comment_id:null});}
function assertSingle(parent){expect(h.inserts).toHaveLength(1);expect(h.counters).toHaveLength(parent?0:1);expect(h.moderation).toHaveLength(1);expect(h.origins).toEqual(['verse']);}
test.each(cases)('independent repeated $table failure, parent $parent: fail closed twice then replay once without repeated work',async({table,parent})=>{
 seedParent(parent);if(table==='blocks')h.blockError=true;else h.failTable=table;
 for(let n=0;n<2;n++){
  const failed=await call(request(parent));expect(failed.statusCode).toBe(500);expect(failed.body).toEqual({error:'Failed to create comment'});assertSingle(parent);
 }
 expect(h.events.indexOf('moderation')).toBeGreaterThan(h.events.indexOf('insert'));
 const firstIdentityRead=h.events.findIndex(x=>x.startsWith('query:verse'));
 expect(h.events.indexOf('moderation')).toBeLessThan(firstIdentityRead);
 h.failTable=null;h.blockError=false;
 for(let n=0;n<2;n++){
  const recovered=await call(request(parent));expect(recovered.statusCode).toBe(201);expect(recovered.body.comment).toMatchObject({id:90,text:'Original',postId:100,parentCommentId:parent,username:'verse-only'});expect(JSON.stringify(recovered.body)).not.toContain('PRIVATE_MAIN');assertSingle(parent);
 }
});
test.each([null,81])('independent pending moderation invocation is preserved before failed projection and successful replay, parent %s',async parent=>{
 seedParent(parent);let release;h.holdHook=new Promise(r=>release=r);h.failTable='verse_memberships';
 try {const failed=await call(request(parent));expect(failed.statusCode).toBe(500);assertSingle(parent);h.failTable=null;expect((await call(request(parent))).statusCode).toBe(201);assertSingle(parent);}
 finally {release();}
});
test.each([null,81])('independent rejecting hook is logged once and does not grant fallback or repeat on replay, parent %s',async parent=>{
 seedParent(parent);h.rejectHook=true;h.failTable='verse_sub_accounts';
 expect((await call(request(parent))).statusCode).toBe(500);await Promise.resolve();assertSingle(parent);
 expect(h.logs.filter(args=>args[0]?.context==='moderationHook')).toHaveLength(1);
 h.failTable=null;expect((await call(request(parent))).statusCode).toBe(201);assertSingle(parent);expect(h.logs.filter(args=>args[0]?.context==='moderationHook')).toHaveLength(1);
});
test.each(['access','parent'])('independent precommit %s denial invokes no insert, counter or moderation',async scenario=>{
 if(scenario==='access')h.accessDenied=true;
 const failed=await call(request(scenario==='parent'?999:null));expect(failed.statusCode).toBeGreaterThanOrEqual(400);expect(failed.body.comment).toBeUndefined();expect(h.inserts).toEqual([]);expect(h.counters).toEqual([]);expect(h.moderation).toEqual([]);
});
