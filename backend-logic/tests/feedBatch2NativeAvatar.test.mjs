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
      then(resolve) { return Promise.resolve({ data: (h.rows[table] || []).filter(r => filters.every(f => f(r))), error: null }).then(resolve); },
      maybeSingle: async () => ({ data: (h.rows[table] || []).find(r => filters.every(f => f(r))) || null, error: null }),
    }; return query;
  }, rpc: vi.fn(),
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ filterPosts: rows => rows, filterComments: rows => rows, moderateSharedContent: async () => {} }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => [] }));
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
  h.member = true; h.renditionAllowed = true; h.writes = 0;
  h.rows = {
    verse_sub_accounts: [{ id: 18, user_id: 8, verse_id: 41, profiledata: { displayName: 'Native persona', pfp: { resourceId, renditionKey: 'avatar.sq' } } }],
    verse_memberships: [{ user_id: 8, verse_id: 41, subaccount_id: 18, status: 'active' }],
    rora_posts: [{ id: 100, user_id: 7, verse_id: '41', metadata: { reader: { kind: 'work', discussionEnabled: true }, showcase: { kind: 'work' } }, visibility: 'public' }],
    rora_comments: [{ id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: 'Native reply', parent_comment_id: null, created_at: '2026-10-14T00:00:00Z' }],
  };
});
test.each(['reader', 'showcase_wall'])('%s create and refreshed read carry the same persona and authorized avatar gate', async recipe => {
  h.recipe = recipe;
  const create = recipe === 'reader' ? createReaderDiscussionComment : createShowcaseDiscussionComment;
  const list = recipe === 'reader' ? listReaderDiscussion : listShowcaseDiscussion;
  const initial = (await create(args)).comment;
  const refreshed = (await list(args)).threads[0];
  expect(initial.author).toEqual(refreshed.author);
  expect(initial.id).toBe(refreshed.id);
  expect(initial.author).toMatchObject({ subaccountId: '18', displayName: 'Native persona', avatar: {
    resourceId, renditionKey: 'avatar.sq', src: `/verses/41/resources/${resourceId}/renditions/avatar.sq`,
  } });
});
test.each(['reader', 'showcase_wall'])('%s absent avatar stays absent with the correct persona', async recipe => {
  h.recipe = recipe; h.rows.verse_sub_accounts[0].profiledata.pfp = '';
  const list = recipe === 'reader' ? listReaderDiscussion : listShowcaseDiscussion;
  expect((await list(args)).threads[0].author).toMatchObject({ displayName: 'Native persona', avatar: null });
});
test.each(['reader', 'showcase_wall'])('%s access loss prevents reads and creates', async recipe => {
  h.recipe = recipe; h.member = false;
  const list = recipe === 'reader' ? listReaderDiscussion : listShowcaseDiscussion;
  const create = recipe === 'reader' ? createReaderDiscussionComment : createShowcaseDiscussionComment;
  await expect(list(args)).rejects.toMatchObject({ httpStatus: 404 });
  await expect(create(args)).rejects.toMatchObject({ httpStatus: 404 });
  expect(h.writes).toBe(0);
});
test('Showcase retains an authorized relative avatar instead of dropping it', async () => {
  h.recipe = 'showcase_wall'; h.rows.verse_sub_accounts[0].profiledata.pfp = '/media/v1/o/avatar.png';
  expect((await listShowcaseDiscussion(args)).threads[0].author.avatar.src).toBe('/media/v1/o/avatar.png');
});

test('Reader resource denial withholds the avatar without substituting an account profile', async () => {
  h.recipe = 'reader'; h.renditionAllowed = false;
  const comment = (await createReaderDiscussionComment(args)).comment;
  expect(comment.author).toMatchObject({ subaccountId: '18', displayName: 'Native persona', avatar: null });
  expect((await listReaderDiscussion(args)).threads[0].author).toEqual(comment.author);
});
test.each(['reader', 'showcase_wall'])('%s PATCH retains the canonical persona and avatar', async recipe => {
  h.recipe = recipe;
  const mutate = recipe === 'reader' ? mutateReaderDiscussionComment : mutateShowcaseDiscussionComment;
  const comment = (await mutate({ ...args, commentId: 90, operation: 'edit', text: 'Edited reply' })).comment;
  expect(comment).toMatchObject({ id: '90', text: 'Edited reply', editedAt: '2026-10-14T00:01:00Z',
    author: { subaccountId: '18', avatar: { src: `/verses/41/resources/${resourceId}/renditions/avatar.sq` } } });
});
