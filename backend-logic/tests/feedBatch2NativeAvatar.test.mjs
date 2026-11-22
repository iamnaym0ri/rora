import { afterEach, beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ recipe: 'reader', member: true, renditionAllowed: true, profile: {}, rows: {}, writes: 0, commentProjection: row => row, previews: [], failCommentRead: false, reads: [] }));
vi.mock('../roraArch/services/postCountsService.js', () => ({ postCounts: { read: async (ids, userId) => {
  h.countsReads.push({ ids, userId });
  if (h.countsFail) throw new Error('isolated counts failure');
  return { items: ids.map(postId => ({ postId, counts: { postId, likeCount: 3, commentCount: h.total, shareCount: 0, measuredAt: '2026-11-04T00:00:00.000Z' } })) };
} } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
vi.mock('../verseArch/designStudio/designStudioService.js', () => ({ designStudioService: {} }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    const filters = [], read = { table, filters: [] }; h.reads.push(read);
    const query = { select(columns) { read.columns = columns; return this; }, eq(k,v) { filters.push(r => String(r[k]) === String(v)); return this; },
      is(k,v) { filters.push(r => (r[k] ?? null) === v); return this; }, in(k,vs) { read.filters.push({ key: k, values: vs }); filters.push(r => vs.map(String).includes(String(r[k]))); return this; },
      gte() { return this; }, neq(k,v) { filters.push(r => String(r[k]) !== String(v)); return this; },
      contains(k, value) {
        const includes = (actual, expected) => Object.entries(expected).every(([key, entry]) => entry && typeof entry === 'object'
          ? includes(actual?.[key], entry) : actual?.[key] === entry);
        filters.push(row => includes(row[k], value)); return this;
      },
      order() { return this; }, limit(value) { read.limit = value; return this; }, or() { return this; },
      then(resolve) { return Promise.resolve({ data: (h.rows[table] || []).filter(r => filters.every(f => f(r))), error: table === 'rora_comments' && h.failCommentRead ? new Error('Preview metadata unavailable') : null }).then(resolve); },
      maybeSingle: async () => ({ data: (h.rows[table] || []).find(r => filters.every(f => f(r))) || null, error: null }),
    }; return query;
  }, rpc: vi.fn(async name => name === 'reader_discussion_previews_v1' ? { data: h.previews, error: null } : { data: null, error: null }),
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ filterPosts: rows => rows, filterComments: rows => rows.map(h.commentProjection).filter(Boolean), moderateSharedContent: async () => {} }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => [] }));
vi.mock('../verseArch/verseModel.js', () => ({
  fetchVerseById: async () => ({ verse_id: 41, owner_user_id: 7, is_predefined: false, compiled_payload: { manifest: { recipe: { key: h.recipe } } } }),
  fetchActiveMembership: async (verseId, userId) => h.member
    ? h.rows.verse_memberships.find(row => row.verse_id === verseId && row.user_id === userId && row.status === 'active') || null : null,
}));
vi.mock('../verseArch/services/recipeInstanceService.js', () => ({ getActiveRecipeInstanceForVerse: async () => ({
  id: 1, status: 'active', recipe_key: h.recipe, archetype_key: h.recipe === 'reader' ? 'editorial_journal' : 'gallery_showcase',
}) }));
vi.mock('../verseArch/shared/recipeCompatibilityGate.js', () => ({ assertRecipeCompatibility() {} }));
vi.mock('../verseArch/shared/verseContentSubstrate.js', () => ({ fetchAuthorizedSelfVersePost: async () => ({ id: 100 }) }));
vi.mock('../verseArch/shared/selfVerseVisibilityPolicy.js', () => ({ evaluateSelfVersePostVisibility: () => ({ canView: true }) }));
vi.mock('../verseArch/recipes/recipePublicationRead.js', () => ({ filterRecipePublicationRows: async rows => rows, getRecipePublicationReview: async () => null }));
vi.mock('../verseArch/recipes/discussionOperation.js', () => ({ createNativeDiscussionRow: async () => { h.writes++; return h.rows.rora_comments[0]; },
  // VERSE-B6 SH-1: the native mute read; these avatar fixtures are never muted.
  readNativeDiscussionMute: async () => ({ muted: false, until: null }), assertNativeDiscussionNotMuted: async () => {} }));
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
import { getReaderWorkProjection, listReaderDiscussion, createReaderDiscussionComment, mutateReaderDiscussionComment } from '../verseArch/recipes/readerRuntimeService.js';
import { listShowcaseDiscussion, createShowcaseDiscussionComment, mutateShowcaseDiscussionComment } from '../verseArch/recipes/showcaseRuntimeService.js';
import { projectMediaUrl } from '../mediaArch/mediaProjection.js';
import { resetMediaReferenceKeys, resolveOwnMediaUrl } from '../mediaArch/mediaReference.js';

const resourceId = '12345678-1234-4234-8234-123456789abc';
const args = { verseId: 41, userId: 8, workId: 100, text: 'Native reply' };
beforeEach(() => {
  h.member = true; h.renditionAllowed = true; h.writes = 0; h.commentProjection = row => row;
  h.countsReads = []; h.countsFail = false; h.total = 1;
  h.previews = []; h.failCommentRead = false; h.reads = [];
  h.rows = {
    verse_sub_accounts: [{ id: 18, user_id: 8, verse_id: 41, profiledata: { displayName: 'Native persona', pfp: { resourceId, renditionKey: 'avatar.sq' } } }],
    verse_memberships: [{ user_id: 8, verse_id: 41, subaccount_id: 18, status: 'active' }],
    rora_posts: [{ id: 100, user_id: 7, verse_id: '41', metadata: { reader: { kind: 'work', discussionEnabled: true }, showcase: { kind: 'work' } }, visibility: 'public' }],
    rora_comments: [{ id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: 'Native reply', parent_comment_id: null, created_at: '2026-10-14T00:00:00Z' }],
  };
});
afterEach(() => { vi.unstubAllEnvs(); resetMediaReferenceKeys(); });

const legacyAvatar = 'https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/personas/fixture/avatar.jpg?v=7';
function configureAvatarGate() {
  vi.stubEnv('SUPABASE_URL', 'https://storage.fixture.invalid');
  vi.stubEnv('RORA_PUBLIC_MEDIA_ORIGIN', 'https://api.fixture.invalid');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET', 'isolated-reader-avatar-test-key');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET_PREVIOUS', '');
  resetMediaReferenceKeys();
}
test.each(['read', 'reply', 'create', 'edit', 'preview'])('Batch4 Reader %s resolves its native persona legacy avatar through the existing media gate', async surface => {
  h.recipe = 'reader'; configureAvatarGate();
  h.rows.verse_sub_accounts[0].profiledata.pfp = legacyAvatar;
  h.rows.rora_comments.push({ ...h.rows.rora_comments[0], id: 91, parent_comment_id: 90 });
  h.previews = [{ post_id: 100, total_count: 1, comments: [{ ...h.rows.rora_comments[0] }] }];
  const comment = surface === 'read' ? (await listReaderDiscussion(args)).threads[0]
    : surface === 'reply' ? (await listReaderDiscussion(args)).threads[0].replies[0]
    : surface === 'create' ? (await createReaderDiscussionComment(args)).comment
      : surface === 'edit' ? (await mutateReaderDiscussionComment({ ...args, commentId: 90, operation: 'edit' })).comment
        : (await getReaderWorkProjection(args)).discussion.preview[0];
  expect(comment.author.subaccountId).toBe('18');
  expect(comment.author.avatar.src).toBe(projectMediaUrl(legacyAvatar));
  expect(new URL(comment.author.avatar.src).origin).toBe('https://api.fixture.invalid');
  expect(new URL(comment.author.avatar.src).searchParams.get('v')).toBe('7');
  expect(resolveOwnMediaUrl(comment.author.avatar.src)).toMatchObject({ bucket: 'rora-media', objectKey: 'personas/fixture/avatar.jpg' });
  expect(h.rows.verse_sub_accounts[0].profiledata.pfp).toBe(legacyAvatar);
});

test('Batch4 Reader work curator projects the exact owner persona legacy avatar', async () => {
  h.recipe = 'reader'; configureAvatarGate();
  h.rows.verse_sub_accounts.push({ id: 17, user_id: 7, verse_id: 41, profiledata: { displayName: 'Curator persona', pfp: legacyAvatar } });
  h.rows.verse_memberships.push({ user_id: 7, verse_id: 41, subaccount_id: 17, status: 'active' });
  expect((await getReaderWorkProjection(args)).author).toEqual({
    name: 'Curator persona', subaccountId: 17, avatar: { src: projectMediaUrl(legacyAvatar) },
  });
});

test.each(['/media/owned/12345678-1234-4234-8234-123456789abc', 'https://external.fixture.invalid/avatar.jpg',
  'https://untrusted.supabase.co/storage/v1/object/public/rora-media/avatar.jpg'])('Batch4 Reader preserves validated external or already-gated avatar: %s', async src => {
  h.recipe = 'reader'; h.rows.verse_sub_accounts[0].profiledata.pfp = src;
  expect((await listReaderDiscussion(args)).threads[0].author.avatar.src).toBe(src);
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
// REFINEMENT List 02 S3 (owner: "pfp doesn't show when I send a comment"): every Showcase write answers the list
// read's `author` projection (displayName plus the avatar descriptor), root, reply and edit alike.
test('List 02 S3: Showcase create, reply and edit answer the same author as the list read', async () => {
  h.recipe = 'showcase_wall';
  const listed = (await listShowcaseDiscussion(args)).threads[0].author;
  expect(listed).toMatchObject({ subaccountId: '18', displayName: 'Native persona', avatar: { resourceId, src: `/verses/41/resources/${resourceId}/renditions/avatar.sq` } });
  const created = await createShowcaseDiscussionComment(args);
  const replied = await createShowcaseDiscussionComment({ ...args, parentId: 90 });
  const edited = await mutateShowcaseDiscussionComment({ ...args, commentId: 90, operation: 'edit', text: 'Edited' });
  for (const answer of [created, replied, edited]) {
    expect(Object.keys(answer.comment.author).sort()).toEqual(Object.keys(listed).sort());
    expect(answer.comment.author).toEqual(listed);
  }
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

test.each(['reader', 'showcase_wall'].flatMap(recipe => [
  ['removed', 'removed_notice', ''],
  ['removed', 'stripped', ''],
  ['quarantined', 'under_review_notice', 'Owner review text'],
  ['soft_hidden', 'own_content', 'Owner review text'],
].map(([moderationState, viewerVisibility, text]) => ({ recipe, moderationState, viewerVisibility, text }))))(
  'Batch3 $recipe keeps the safe $viewerVisibility projection on roots and replies', async ({ recipe, moderationState, viewerVisibility, text }) => {
    h.recipe = recipe;
    h.rows.rora_comments.push({ ...h.rows.rora_comments[0], id: 91, parent_comment_id: 90 });
    // Exercise the actual service after the existing moderation boundary has
    // made its visibility/redaction decision. Neither recipe may restore the
    // stored body or silently discard the safe owner/recipient notice.
    h.commentProjection = row => ({ ...row, text, _moderation: {
      moderationState, viewerVisibility, reportable: false,
      reportTarget: { subject_type: 'comment', subject_id: String(row.id), origin_architecture: 'verse', verse_type: recipe },
      removalReasonCode: viewerVisibility === 'removed_notice' ? 'fixture_reason' : null,
    } });
    const list = recipe === 'reader' ? listReaderDiscussion : listShowcaseDiscussion;
    const result = await list(args);
    expect(result.threads).toHaveLength(1);
    expect(result.threads[0].replies).toHaveLength(1);
    for (const row of [result.threads[0], ...result.threads[0].replies]) {
      expect(row.text).toBe(text);
      expect(row._moderation).toEqual(h.commentProjection({ id: row.id })._moderation);
      expect(row.canManage).toBe(true); // Existing ownership flag is not rewritten by the adapter.
      expect(row.author?.subaccountId).toBe('18');
    }
    expect(JSON.stringify(result)).not.toContain('Native reply');
  },
);

test.each(['reader', 'showcase_wall'])('Batch3 %s cannot reconstruct a comment omitted by the visibility filter', async recipe => {
  h.recipe = recipe; h.commentProjection = () => null;
  const list = recipe === 'reader' ? listReaderDiscussion : listShowcaseDiscussion;
  expect((await list(args)).threads).toEqual([]);
});

test.each([null, '2026-10-14T00:02:00.123456Z'])('Batch3 Reader preview preserves authoritative edited_at %s from its exact comment', async editedAt => {
  h.recipe = 'reader';
  h.previews = [{ post_id: 100, total_count: 1, comments: [{ ...h.rows.rora_comments[0] }] }];
  h.rows.rora_comments[0].edited_at = editedAt;
  const work = await getReaderWorkProjection(args);
  expect(work.discussion.preview[0]).toMatchObject({ id: '90', editedAt });
  const reads = h.reads.filter(read => read.table === 'rora_comments');
  expect(reads).toHaveLength(1);
  expect(reads[0]).toMatchObject({ columns: 'id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id', limit: 1,
    filters: [{ key: 'id', values: [90] }, { key: 'post_id', values: [100] }] });
});

test.each(['deleted', 'cross-work'])('Batch3 Reader preview drops a %s comment from the bounded metadata refresh', async disposition => {
  h.recipe = 'reader';
  h.previews = [{ post_id: 100, total_count: 1, comments: [{ ...h.rows.rora_comments[0] }] }];
  if (disposition === 'deleted') h.rows.rora_comments = [];
  else h.rows.rora_comments[0].post_id = 200;
  expect((await getReaderWorkProjection(args)).discussion.preview).toEqual([]);
});

test('Batch3 Reader preview metadata failure is unavailable, not an invented unedited result', async () => {
  h.recipe = 'reader'; h.failCommentRead = true;
  h.previews = [{ post_id: 100, total_count: 1, comments: [{ ...h.rows.rora_comments[0] }] }];
  await expect(getReaderWorkProjection(args)).rejects.toThrow('Preview metadata unavailable');
});

test('Batch3 Reader preview keeps concurrent edit text and timestamp from the same current row', async () => {
  h.recipe = 'reader';
  h.previews = [{ post_id: 100, total_count: 1, comments: [{ ...h.rows.rora_comments[0] }] }];
  Object.assign(h.rows.rora_comments[0], { text: 'Current edit', edited_at: '2026-10-14T00:03:00.123456Z' });
  const preview = (await getReaderWorkProjection(args)).discussion.preview;
  expect(preview).toHaveLength(1);
  expect(preview[0]).toMatchObject({ id: '90', text: 'Current edit', editedAt: '2026-10-14T00:03:00.123456Z' });
  expect(JSON.stringify(preview)).not.toContain('Native reply');
});

test('Batch3 Reader preview retains RPC selection and order while filtering the refreshed body', async () => {
  h.recipe = 'reader';
  h.rows.rora_comments.push({ ...h.rows.rora_comments[0], id: 91, text: 'Refreshed private body', edited_at: '2026-10-14T00:04:00Z' });
  h.previews = [{ post_id: 100, total_count: 2, comments: [
    { ...h.rows.rora_comments[1], text: 'Stale private body' },
    { ...h.rows.rora_comments[0] },
  ] }];
  h.commentProjection = row => row.id === 91 ? { ...row, text: '', _moderation: { moderationState: 'removed', viewerVisibility: 'stripped' } } : row;
  const preview = (await getReaderWorkProjection(args)).discussion.preview;
  expect(preview.map(row => row.id)).toEqual(['91', '90']);
  expect(preview[0]).toMatchObject({ text: '', editedAt: '2026-10-14T00:04:00Z', _moderation: { viewerVisibility: 'stripped' } });
  expect(JSON.stringify(preview)).not.toContain('private body');
});


test.each(['reader', 'showcase_wall'].flatMap(recipe => ['create', 'edit', 'delete', 'replay'].map(action => ({ recipe, action }))))(
  'W-04 $recipe $action returns fresh counts under canonical work identity, including read failure', async ({ recipe, action }) => {
    h.recipe = recipe;
    const create = recipe === 'reader' ? createReaderDiscussionComment : createShowcaseDiscussionComment;
    const mutate = recipe === 'reader' ? mutateReaderDiscussionComment : mutateShowcaseDiscussionComment;
    if (action === 'replay') h.rows.rora_comments[0].operationReplayed = true;
    const execute = () => ['create','replay'].includes(action) ? create(args) : mutate({ ...args, commentId: 90, operation: action });
    const first = await execute();
    expect(first.counts).toMatchObject({ postId: '100', commentCount: 1 });
    expect(h.countsReads).toEqual([{ ids: ['100'], userId: 8 }]);
    if (action === 'delete') expect(first).toMatchObject({ deleted: true, commentId: '90' });
    else expect(first.comment.author.subaccountId).toBe('18');
    h.total = 7;
    expect((await execute()).counts.commentCount).toBe(7);
    h.countsFail = true;
    expect(await execute()).toMatchObject({ counts: null, countsUnavailable: true });
  },
);
test.each(['reader', 'showcase_wall'])('W-04 %s denied authority never queries post counts', async recipe => {
  h.recipe = recipe; h.member = false;
  const create = recipe === 'reader' ? createReaderDiscussionComment : createShowcaseDiscussionComment;
  await expect(create(args)).rejects.toMatchObject({ httpStatus: 404 });
  expect(h.countsReads).toEqual([]); expect(h.writes).toBe(0);
});
