import { beforeEach, expect, test, vi } from 'vitest';
const countsIO = vi.hoisted(() => ({ fail: false, total: 1, reads: [], previous: null, writes: 0, cacheCalls: 0 }));
vi.mock('../roraArch/services/postCountsService.js', () => ({ postCounts: { read: async (ids, userId) => {
  countsIO.reads.push({ ids, userId });
  if (countsIO.fail) throw new Error('isolated counts failure');
  return { items: ids.map(postId => ({ postId, counts: { postId, likeCount: 3, commentCount: countsIO.total, shareCount: 0, measuredAt: '2026-11-04T00:00:00.000Z' } })) };
} } }));
vi.mock('../shared/db.js', () => ({ supabase: { from: table => db.from(table), rpc: vi.fn(async () => { countsIO.cacheCalls++; throw new Error('isolated counter cache failure'); }) } }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => [] }));
vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {} } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () => post,
  versePostParticipation: async () => ({ participant: true, subaccountId: 18 }), verseMembershipRequired: () => ({}) }));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: async () => ({ subaccountId: 18 }) }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({ requestOperation: async () => null,
  readOperationResult: async () => countsIO.previous, insertOperationRow: async () => { countsIO.writes++; return comments[0]; }, operationError: () => null }));
vi.mock('../roraArch/services/mainContentService.js', () => ({}));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(),
  emitCommentCreated: async () => {}, emitContentShared: vi.fn(), emitVersePostShared: vi.fn() }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread: vi.fn(), addMessage: vi.fn(), getThreadForUser: vi.fn() }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({}));
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateComment: async () => {}, filterComments: async rows => rows }));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare: vi.fn(), recordShare: vi.fn() }));
import { createInteractionV2, getInteractionsV2 } from '../roraArch/services/feedInteractionService.js';
import { projectVerseComments } from '../roraArch/services/verseCommentProjection.js';

const resourceId = '12345678-1234-4234-8234-123456789abc';
let tables, queries, blocked, post, comments, db;
beforeEach(() => {
  queries = []; blocked = []; Object.assign(countsIO, { fail: false, total: 1, reads: [], previous: null, writes: 0, cacheCalls: 0 });
  post = { id: 100, user_id: 7, verse_id: '41', verse_type: 'self_verse', verse_subaccount_id: 17 };
  comments = [{ id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: 'Reply', parent_comment_id: null, created_at: '2026-10-14T00:00:00Z' }];
  tables = {
    verses: [{ verse_id: 41, is_predefined: false, template_key: 'editorial_journal' }],
    verse_sub_accounts: [
      { id: 17, user_id: 7, verse_id: 41, versetype: 'editorial_journal' },
      { id: 18, user_id: 8, verse_id: 41, versetype: 'editorial_journal', profiledata: {
        displayName: 'Verse persona', username: 'verse-only', pfp: { resourceId, renditionKey: 'avatar.sq', storagePath: 'never-expose' }, email: 'never-expose',
      } },
    ],
    verse_memberships: [{ user_id: 8, verse_id: 41, subaccount_id: 18, status: 'active' }],
    media_legacy_context_aliases: [], rora_comments: comments,
  };
  db = { from(table) {
    if (!(table in tables)) throw new Error(`Unexpected identity source: ${table}`);
    const filters = []; queries.push({ table, filters });
    return { select() { return this; }, order() { return this; }, eq(k, v) { filters.push(row => String(row[k]) === String(v)); return this; },
      in(k, values) { filters.push(row => values.map(String).includes(String(row[k]))); return this; },
      // VERSE-B6 Q5: the comment write and sheet read the Verse mute (one row).
      async maybeSingle() { return { data: tables[table].filter(row => filters.every(f => f(row)))[0] || null, error: null }; },
      then(resolve) { return Promise.resolve({ data: tables[table].filter(row => filters.every(f => f(row))), error: null }).then(resolve); } };
  } };
});
const project = () => projectVerseComments({ post, rows: comments, viewerId: 8 }, { db, blockedIds: async () => blocked });

test('Verse read/create/recovery projection uses one canonical ID and gated persona image, without querying Main profiles', async () => {
  const [row] = await project();
  expect(row).toMatchObject({ id: 90, postId: 100, parentCommentId: null, subaccountId: 18, username: 'verse-only',
    author: { subaccountId: '18', displayName: 'Verse persona', avatar: { resourceId, renditionKey: 'avatar.sq' } } });
  expect(row.pfp).toBe(`/verses/41/resources/${resourceId}/renditions/avatar.sq`);
  expect(row.author.avatar.src).toBe(row.pfp);
  expect(JSON.stringify(row)).not.toContain('never-expose');
  expect(queries.some(q => ['rora', 'user_profiles'].includes(q.table))).toBe(false);
});
test.each(['missing', 'deactivated', 'purged', 'foreign-verse', 'foreign-account', 'removed-membership', 'wrong-membership-account', 'blocked'])('%s persona is withheld without account fallback', async reason => {
  const persona = tables.verse_sub_accounts[1];
  if (reason === 'missing') tables.verse_sub_accounts.pop();
  if (reason === 'deactivated') persona.deactivated_at = '2026-10-14';
  if (reason === 'purged') persona.purged_at = '2026-10-14';
  if (reason === 'foreign-verse') persona.verse_id = 42;
  if (reason === 'foreign-account') persona.user_id = 9;
  if (reason === 'removed-membership') tables.verse_memberships[0].status = 'removed';
  if (reason === 'wrong-membership-account') tables.verse_memberships[0].user_id = 9;
  if (reason === 'blocked') blocked = [8];
  expect((await project())[0]).toMatchObject({ id: 90, author: null, pfp: null, username: 'Former member' });
});
test.each([null, {}, { pfp: '' }, { pfp: { resourceId, renditionKey: 'banner.wide' } }])('absent/invalid avatar remains absent (%j)', async profile => {
  tables.verse_sub_accounts[1].profiledata = profile;
  expect((await project())[0]).toMatchObject({ author: { subaccountId: '18', avatar: null }, pfp: null });
});
test('JSON profile and historical relative media keep the native identity', async () => {
  tables.verse_sub_accounts[1].profiledata = JSON.stringify({ name: 'Local persona', pfp: '/media/v1/o/avatar.png' });
  expect((await project())[0]).toMatchObject({ username: 'Local persona', pfp: '/media/v1/o/avatar.png' });
});
test('name-keyed predefined aliases resolve through the existing Verse rule', async () => {
  post.verse_id = 'grunge'; post.verse_type = 'aesthetics';
  tables.verses[0] = { verse_id: 41, is_predefined: true, template_key: 'aesthetics' };
  tables.media_legacy_context_aliases = [{ context_label: 'grunge', verse_type: 'aesthetics' }];
  tables.verse_sub_accounts.forEach(row => { row.verse_id = null; row.versetype = 'aesthetics'; });
  tables.verse_memberships = [];
  expect((await project())[0].author.subaccountId).toBe('18');
  tables.verse_sub_accounts[1].versetype = 'cars';
  expect((await project())[0].author).toBeNull();
});
test('membership read failure fails closed instead of borrowing account identity', async () => {
  const from = db.from;
  db.from = table => table === 'verse_memberships' ? {
    select() { return this; }, eq() { return this; }, in: async () => ({ data: null, error: new Error('isolated read failure') }),
  } : from(table);
  await expect(project()).rejects.toThrow('isolated read failure');
});
test('reply identity, edited timestamp and moderation notice survive projection', async () => {
  Object.assign(comments[0], { parent_comment_id: 81, edited_at: '2026-10-14T00:01:00Z', _moderation: { moderationState: 'removed' } });
  expect((await project())[0]).toMatchObject({ parentCommentId: 81, editedAt: '2026-10-14T00:01:00Z', _moderation: { moderationState: 'removed' } });
});
test('a comment from another work cannot be projected under this authorized resource', async () => {
  comments[0].post_id = 101;
  await expect(project()).rejects.toThrow('authorized work');
  expect(queries).toEqual([]);
});

const response = () => ({ statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } });
const request = () => ({ params: { postId: '100' }, headers: {}, body: { text: 'Reply' }, session: { user: { id: 8, username: 'PRIVATE_MAIN_NAME', pfp: 'PRIVATE_MAIN_AVATAR' } } });
test('generic Verse POST and GET execute the same persona projection end to end', async () => {
  const created = response(); await createInteractionV2(request(), created);
  const read = response(); await getInteractionsV2(request(), read);
  expect(created.statusCode).toBe(201); expect(read.statusCode).toBe(200);
  expect(created.body.comment).toEqual(read.body.interactions[0]);
  expect(created.body.comment.author.displayName).toBe('Verse persona');
  expect(JSON.stringify([created.body,read.body])).not.toContain('PRIVATE_MAIN');
});
test('generic Verse GET/POST do not fill a missing persona avatar from the session', async () => {
  tables.verse_sub_accounts[1].profiledata = {};
  const created = response(); await createInteractionV2(request(), created);
  const read = response(); await getInteractionsV2(request(), read);
  expect(created.body.comment.pfp).toBeNull();
  expect(read.body.interactions[0].pfp).toBeNull();
});


test('W-04 generic Verse create and receipt replay return current counts without another insert or counter adjustment', async () => {
  const first = response(); await createInteractionV2(request(), first);
  expect(first.statusCode).toBe(201); expect(first.body.counts).toMatchObject({ postId: '100', commentCount: 1 });
  expect(countsIO.writes).toBe(1); expect(countsIO.cacheCalls).toBe(1);
  countsIO.previous = { ...comments[0], operationReplayed: true }; countsIO.total = 5;
  const replay = response(); await createInteractionV2(request(), replay);
  expect(replay.statusCode).toBe(201); expect(replay.body.counts.commentCount).toBe(5);
  expect(countsIO.writes).toBe(1); expect(countsIO.cacheCalls).toBe(1);
  expect(countsIO.reads).toEqual([{ ids: ['100'], userId: 8 }, { ids: ['100'], userId: 8 }]);
});
test('W-04 generic Verse counts failure preserves its committed safe persona projection', async () => {
  countsIO.fail = true;
  const created = response(); await createInteractionV2(request(), created);
  expect(created.statusCode).toBe(201);
  expect(created.body).toMatchObject({ counts: null, countsUnavailable: true, comment: { author: { subaccountId: '18' } } });
  expect(countsIO.writes).toBe(1);
});
