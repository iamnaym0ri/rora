// IR-FB2-S01, extending iMac's independent committed-create/replay regression.
// Real create service and persona projector; DB/receipt/authority/hooks isolated.
import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ tables: {}, failTable: null, armedFailTable: null, blockError: false,
  committed: null, inserts: [], counters: [], moderation: [] }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    if (!Object.hasOwn(h.tables, table)) throw new Error(`Unexpected table ${table}`);
    const filters = [];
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
    h.counters.push(payload); return { data:null, error:null };
  },
} }));
vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {} } }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => {
  if(h.blockError) throw new Error('block read failed'); return [];
} }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () =>
  ({ id:100, user_id:7, verse_id:'41', verse_type:'self_verse', verse_subaccount_id:17 }),
  versePostParticipation: async () => ({ participant:true, subaccountId:18 }), verseMembershipRequired: () => ({}),
}));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: async () => ({ subaccountId:18 }) }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({
  requestOperation: async () => ({ id:'12345678-1234-4234-8234-123456789abc', userId:8 }),
  readOperationResult: async () => h.committed && Object.defineProperty({ ...h.committed },'operationReplayed',{ value:true }),
  insertOperationRow: async (_table,payload) => {
    const row={ ...payload,id:90,created_at:'2026-10-14T00:00:00Z' };
    h.inserts.push(row); h.committed=row; h.tables.rora_comments.push(row);
    // The projection failure under test happens AFTER the commit (VERSE-B6: the
    // pre-commit Verse mute read uses some of the same tables).
    h.failTable=h.armedFailTable; return row;
  }, operationError: () => null,
}));
vi.mock('../roraArch/services/mainContentService.js', () => ({}));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked:vi.fn(),emitPostUnliked:vi.fn(),
  emitCommentCreated:vi.fn(async()=>{}),emitContentShared:vi.fn(),emitVersePostShared:vi.fn() }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread:vi.fn(),addMessage:vi.fn(),getThreadForUser:vi.fn() }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({}));
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateComment:async row => { h.moderation.push(row); },filterComments:async rows => rows }));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare:vi.fn(),recordShare:vi.fn() }));
import { createInteractionV2 } from '../roraArch/services/feedInteractionService.js';
const request = parent => ({ params:{ postId:'100' },headers:{ 'idempotency-key':'12345678-1234-4234-8234-123456789abc' },
  body:{ text:'Original', ...(parent ? { parentCommentId:parent } : {}) },session:{ user:{ id:8,username:'PRIVATE_MAIN_NAME',pfp:'PRIVATE_MAIN_PFP' } } });
async function call(req) {
  const res={ statusCode:200,status(n) { this.statusCode=n;return this; },json(body) { this.body=body;return this; } };
  await createInteractionV2(req,res);return res;
}
beforeEach(() => {
  Object.assign(h,{ failTable:null,armedFailTable:null,blockError:false,committed:null,inserts:[],counters:[],moderation:[] });
  h.tables={ verses:[{ verse_id:41,is_predefined:false,template_key:'channel_hub' }],verse_sub_accounts:[
    { id:17,user_id:7,verse_id:41,versetype:'channel_hub' },
    { id:18,user_id:8,verse_id:41,versetype:'channel_hub',profiledata:{ username:'verse-only' } },
  ],verse_memberships:[{ user_id:8,verse_id:41,subaccount_id:18,status:'active' }],rora_comments:[],media_legacy_context_aliases:[] };
});
const cases=['verse_sub_accounts','verses','verse_memberships','blocks'].flatMap(table => [null,81].map(parent => ({ table,parent })));
test.each(cases)('IR-FB2-S01: $table projection failure with parent $parent cannot suppress or duplicate moderation',async ({ table,parent }) => {
  if(parent) h.tables.rora_comments.push({ id:parent,post_id:100,user_id:7,verse_subaccount_id:17,text:'Root',parent_comment_id:null });
  if(table==='blocks') h.blockError=true;else h.armedFailTable=table;
  const failed=await call(request(parent));
  expect(failed.statusCode).toBe(500);expect(failed.body.comment).toBeUndefined();
  expect(JSON.stringify(failed.body)).not.toContain('PRIVATE_MAIN');
  expect(h.inserts).toHaveLength(1);expect(h.moderation).toHaveLength(1);
  expect(h.moderation[0]).toMatchObject({ id:90,post_id:100,user_id:8,verse_subaccount_id:18,parent_comment_id:parent,text:'Original' });
  h.failTable=null;h.armedFailTable=null;h.blockError=false;
  const replay=await call(request(parent));
  expect(replay.statusCode).toBe(201);expect(replay.body.comment).toMatchObject({ id:90,postId:100,parentCommentId:parent,username:'verse-only' });
  expect(JSON.stringify(replay.body)).not.toContain('PRIVATE_MAIN');
  expect(h.inserts).toHaveLength(1);expect(h.counters).toHaveLength(parent ? 0 : 1);expect(h.moderation).toHaveLength(1);
});
