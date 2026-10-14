// iMac-authored assertions; isolated native service setup adapted from S2 server tests.
import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ recipe: 'reader', member: true, renditionAllowed: true, profile: {}, rows: {}, writes: 0 }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
vi.mock('../verseArch/designStudio/designStudioService.js', () => ({ designStudioService: {} }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    const filters = [];
    const query = { select() { return this; }, eq(k,v) { filters.push(r => String(r[k]) === String(v)); return this; },
      is(k,v) { filters.push(r => (r[k] ?? null) === v); return this; }, in(k,vs) { filters.push(r => vs.map(String).includes(String(r[k]))); return this; },
      contains(k, value) {
        const includes = (actual, expected) => Object.entries(expected).every(([key, entry]) => entry && typeof entry === 'object'
          ? includes(actual?.[key], entry) : actual?.[key] === entry);
        filters.push(row => includes(row[k], value)); return this;
      },
      order() { return this; }, limit() { return this; }, or() { return this; },
      then(resolve) { return Promise.resolve({ data: (h.rows[table] || []).filter(r => filters.every(f => f(r))), error: h.failTable===table ? new Error("identity read failed") : null }).then(resolve); },
      maybeSingle: async () => ({ data: (h.rows[table] || []).find(r => filters.every(f => f(r))) || null, error: null }),
    }; return query;
  }, rpc: vi.fn(),
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ filterPosts: rows => rows, filterComments: rows => rows, moderateSharedContent: async () => {} }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => h.blocked || [] }));
vi.mock('../verseArch/verseModel.js', () => ({
  fetchVerseById: async () => ({ verse_id: 41, owner_user_id: 7, is_predefined: false, compiled_payload: { manifest: { recipe: { key: h.recipe } } } }),
  fetchActiveMembership: async () => h.member ? { user_id: 8, verse_id: 41, subaccount_id: 18, status: 'active' } : null,
}));
vi.mock('../verseArch/services/recipeInstanceService.js', () => ({ getActiveRecipeInstanceForVerse: async () => ({
  id: 1, status: 'active', recipe_key: h.recipe, archetype_key: h.recipe === 'reader' ? 'editorial_journal' : 'gallery_showcase',
}) }));
vi.mock('../verseArch/shared/recipeCompatibilityGate.js', () => ({ assertRecipeCompatibility() {} }));
vi.mock('../verseArch/shared/verseContentSubstrate.js', () => ({ fetchAuthorizedSelfVersePost: async () => ({ id: 100 }) }));
vi.mock('../verseArch/shared/selfVerseVisibilityPolicy.js', () => ({ evaluateSelfVersePostVisibility: () => ({ canView: true }) }));
vi.mock('../verseArch/recipes/recipePublicationRead.js', () => ({ filterRecipePublicationRows: async rows => rows, getRecipePublicationReview: async () => null }));
vi.mock('../verseArch/recipes/discussionOperation.js', () => ({ createNativeDiscussionRow: async () => { h.writes++; return h.rows.rora_comments[0]; } }));
vi.mock('../shared/commentMutationModel.js', () => ({ mutateOwnedComment: async ({ text }) => ({
  outcome: 'updated', result: { ...h.rows.rora_comments[0], text, edited_at: '2026-10-14T00:01:00Z' },
}) }));
vi.mock('../verseArch/resources/verseResourceService.js', () => ({
  commitProfileImageResourceChange: vi.fn(), createProfileImageResource: vi.fn(), discardProfileImageResource: vi.fn(),
  resolveProfileImageRenditions: vi.fn(async (context, descriptors) => h.renditionAllowed ? {
    ok: true, renditions: descriptors.map(d => ({ ...d, src: `/verses/${context.verseId}/resources/${d.resourceId}/renditions/${d.renditionKey}` })),
  } : { ok: false, httpStatus: 404 }), validateProfileImageResources: vi.fn(),
  SHOWCASE_WORK_IMAGE_AUTHORITY: 'showcase', SHOWCASE_WORK_IMAGE_RENDITION: 'work.main',
  describeDelegatedImages: vi.fn(), resolveDelegatedImageAccess: vi.fn(), resolveDelegatedImageTarget: vi.fn(),
}));
import { listReaderDiscussion, createReaderDiscussionComment, mutateReaderDiscussionComment } from '../verseArch/recipes/readerRuntimeService.js';
import { listShowcaseDiscussion, createShowcaseDiscussionComment, mutateShowcaseDiscussionComment } from '../verseArch/recipes/showcaseRuntimeService.js';

const resourceId = '12345678-1234-4234-8234-123456789abc';
const args = { verseId: 41, userId: 8, workId: 100, text: 'Native reply' };
beforeEach(() => {
  h.member = true; h.renditionAllowed = true; h.writes = 0; h.blocked = []; h.failTable = null;
  h.rows = {
    verse_sub_accounts: [{ id: 18, user_id: 8, verse_id: 41, profiledata: { displayName: 'Native persona', pfp: { resourceId, renditionKey: 'avatar.sq' } } }],
    verse_memberships: [{ user_id: 8, verse_id: 41, subaccount_id: 18, status: 'active' }],
    rora_posts: [{ id: 100, user_id: 7, verse_id: '41', metadata: { reader: { kind: 'work', discussionEnabled: true }, showcase: { kind: 'work' } }, visibility: 'public' }],
    rora_comments: [{ id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: 'Native reply', parent_comment_id: null, created_at: '2026-10-14T00:00:00Z' }],
  };
});

test.each(['javascript:alert(1)', 'data:image/png;base64,test', '//foreign.invalid/a', 'https://user:pass@foreign.invalid/a', '/media/evil\\path', 'http://plain.invalid/a', {resourceId, renditionKey:'banner.wide'}])('Showcase withholds disallowed media %j', async value=>{
 h.recipe='showcase_wall';h.rows.verse_sub_accounts[0].profiledata.pfp=value;
 expect((await listShowcaseDiscussion(args)).threads[0].author.avatar).toBeNull();
});
test.each(['reader','showcase_wall'])('%s departed and deactivated persona stays withheld; failed reads do not turn into absence',async recipe=>{
 h.recipe=recipe;const list=recipe==='reader'?listReaderDiscussion:listShowcaseDiscussion;
 h.rows.verse_sub_accounts.push({...h.rows.verse_sub_accounts[0],id:19,user_id:9});
 Object.assign(h.rows.rora_comments[0],{user_id:9,verse_subaccount_id:19});
expect((await list(args)).threads[0].author).toBeNull();
 h.rows.verse_memberships.push({user_id:9,verse_id:41,subaccount_id:19,status:'active'});h.rows.verse_sub_accounts[1].deactivated_at='2026-10-14';
 expect((await list(args)).threads[0].author).toBeNull();
 h.rows.verse_sub_accounts[1].deactivated_at=null;h.failTable='verse_sub_accounts';await expect(list(args)).rejects.toThrow('identity read failed');
});
test.each(['reader','showcase_wall'])('%s blocked author does not reach native discussion output',async recipe=>{
 h.recipe=recipe;h.blocked=[9];h.rows.verse_sub_accounts.push({...h.rows.verse_sub_accounts[0],id:19,user_id:9});h.rows.verse_memberships.push({user_id:9,verse_id:41,subaccount_id:19,status:'active'});Object.assign(h.rows.rora_comments[0],{user_id:9,verse_subaccount_id:19});const list=recipe==='reader'?listReaderDiscussion:listShowcaseDiscussion;
 expect((await list(args)).threads).toHaveLength(0);
});
test('Reader maps mixed plain and descriptor personas without changing positional identity',async()=>{
 h.recipe='reader';h.rows.verse_sub_accounts.push({id:19,user_id:9,verse_id:41,profiledata:{displayName:'Second persona',pfp:'https://images.invalid/second.png'}});
 h.rows.verse_memberships.push({user_id:9,verse_id:41,subaccount_id:19,status:'active'});
 h.rows.rora_comments.push({...h.rows.rora_comments[0],id:91,user_id:9,verse_subaccount_id:19,parent_comment_id:90});
 const root=(await listReaderDiscussion(args)).threads[0];expect(root.author.avatar.src).toContain(resourceId);expect(root.replies[0].author.avatar.src).toBe('https://images.invalid/second.png');
});

import fs from 'node:fs';
import {acknowledgedComment} from '/Users/josh/Projects/rora-ios-feed2-c1ac/rora-frontend/src/main/feed/commentModel.js';
test.each(['reader','showcase_wall'])('exact S2 native create through exact C matcher %s',async recipe=>{
 h.recipe=recipe;
 const create=recipe==='reader'?createReaderDiscussionComment:createShowcaseDiscussionComment;
 const response=await create(args);
 const resource={native:true,recipeKey:recipe,workId:'100'};
 const row=acknowledgedComment(response,resource,{text:'Native reply'});
 expect(row.id).toBe('90');expect(row.author.displayName).toBe('Native persona');expect(row.author.avatar.src).toBe('/verses/41/resources/'+resourceId+'/renditions/avatar.sq');
 fs.writeFileSync(process.env.REVIEW_ACK_OUTPUT+'/'+recipe+'-initial-response.json',JSON.stringify({source:'802668777139f01d7ff459203352587c58a93d35',client:'1ac209133238dac02adb3dce6e8ed616e35263f9',response,matched:row},null,2)+'\n');
});
