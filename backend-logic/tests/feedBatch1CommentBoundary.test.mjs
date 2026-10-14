import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ post: null, parent: null, inserts: [], filters: [], replay: null, participant: true }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    const filters = {};
    const query = {
      select() { return this; },
      eq(column, value) { filters[column] = value; h.filters.push([table, column, value]); return this; },
      maybeSingle: async () => ({ data: table === 'rora_comments' && h.parent
        && Object.entries(filters).every(([key, value]) => String(h.parent[key]) === String(value)) ? h.parent : null, error: null }),
    };
    return query;
  },
  rpc: vi.fn(async () => ({ data: null, error: null })),
} }));
vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {}, info() {} } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({
  accessiblePostReference: async () => h.post,
  versePostParticipation: async () => ({ participant: h.participant, subaccountId: 18 }),
  verseMembershipRequired: () => ({ code: 'verse_membership_required' }),
}));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: async () => ({ subaccountId: 18 }) }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({
  requestOperation: async () => null,
  readOperationResult: async () => h.replay,
  insertOperationRow: async (_table, payload) => { h.inserts.push(payload); return { ...payload, id: 90, created_at: '2026-10-13T00:00:00Z' }; },
  operationError: () => null,
}));
vi.mock('../roraArch/services/mainContentService.js', () => ({}));
// Persona projection has separate exact-identity fixtures in Batch 2.
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({
  projectVerseComments: async ({ rows }) => rows.map(row => ({ id: row.id, postId: row.post_id, text: row.text, parentCommentId: row.parent_comment_id })),
}));
vi.mock('../roraArch/services/inboxService.js', () => ({
  emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(async () => {}),
  emitContentShared: vi.fn(), emitVersePostShared: vi.fn(),
}));
vi.mock('../roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread: vi.fn(), addMessage: vi.fn(), getThreadForUser: vi.fn() }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({}));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  moderateComment: vi.fn(async () => {}),
  filterComments: async rows => rows.filter(row => !row.hidden),
}));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare: vi.fn(), recordShare: vi.fn() }));

import { createInteractionV2 } from '../roraArch/services/feedInteractionService.js';
import { supabase } from '../shared/db.js';
import { emitCommentCreated } from '../roraArch/services/inboxService.js';

beforeEach(() => {
  h.post = { id: 20, user_id: 7, verse_type: 'aesthetics', verse_id: 'aesthetics', metadata: {} };
  h.parent = null; h.inserts = []; h.filters = []; h.replay = null; h.participant = true;
  vi.clearAllMocks();
});
async function create(body = { text: 'A response' }, postId = '20') {
  const req = { params: { postId }, body, session: { user: { id: 8, username: 'member' } }, headers: {} };
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  await createInteractionV2(req, res);
  return res;
}

test('a disabled Verse comment control is enforced at the API boundary', async () => {
  h.post.metadata = { allowComments: false };
  expect((await create()).statusCode).toBe(403);
  expect(h.inserts).toEqual([]);
});
test.each([false, undefined, 'true'])("Main cannot bypass Reader's discussion flag (%s)", async discussionEnabled => {
  h.post.metadata = { reader: { kind: 'work', discussionEnabled } };
  expect((await create()).statusCode).toBe(403);
  expect(h.inserts).toEqual([]);
});
test.each(['reader', 'showcase'])('%s discussion keeps the native two-level and text bounds', async recipe => {
  h.post.metadata = { [recipe]: { kind: 'work', discussionEnabled: true } };
  h.parent = { id: 99, post_id: 20, user_id: 9, parent_comment_id: 98 };
  expect((await create({ text: 'Reply', parentCommentId: 99 })).statusCode).toBe(404);
  expect((await create({ text: 'x'.repeat(2001) })).statusCode).toBe(400);
  expect(h.inserts).toEqual([]);
});
test('a parent from a different work cannot receive this reply', async () => {
  h.parent = { id: 999, post_id: 21, user_id: 9, parent_comment_id: null };
  expect((await create({ text: 'Reply', parentCommentId: 999 })).statusCode).toBe(404);
  expect(h.inserts).toEqual([]);
});
test.each(['reader', 'showcase'])('%s work cannot bypass native archive/recipe/transaction authority through generic insertion', async recipe => {
  h.post.metadata = { [recipe]: { kind: 'work', discussionEnabled: true } };
  const res = await create();
  expect(res.statusCode).toBe(409);
  expect(res.body.code).toBe('native_discussion_required');
  expect(h.inserts).toEqual([]);
});
test('a removed or moderation-hidden parent cannot receive this reply', async () => {
  h.parent = { id: 99, post_id: 20, user_id: 9, parent_comment_id: null, hidden: true };
  expect((await create({ text: 'Reply', parentCommentId: 99 })).statusCode).toBe(404);
  expect(h.inserts).toEqual([]);
});
test('a removed-parent notice is not permission to reply to that parent', async () => {
  h.parent = { id: 99, post_id: 20, user_id: 8, parent_comment_id: null,
    _moderation: { moderationState: 'removed', viewerVisibility: 'removed_notice' } };
  expect((await create({ text: 'Reply', parentCommentId: 99 })).statusCode).toBe(404);
  expect(h.inserts).toEqual([]);
});
test('authorized same-work replies preserve canonical parent and do not increment root count', async () => {
  h.parent = { id: 99, post_id: 20, user_id: 9, parent_comment_id: null };
  const res = await create({ text: 'Reply', parentCommentId: 99 });
  expect(res.statusCode).toBe(201);
  expect(res.body.comment.parentCommentId).toBe(99);
  expect(h.filters).toContainEqual(['rora_comments', 'post_id', 20]);
  expect(supabase.rpc).not.toHaveBeenCalled();
});
test('lost access or membership denies before any insert', async () => {
  h.participant = false;
  expect((await create()).statusCode).toBe(403);
  h.post = null;
  expect((await create()).statusCode).toBe(404);
  expect(h.inserts).toEqual([]);
});
test('an acknowledged retry reuses canonical comment without another counter or notification', async () => {
  h.replay = { id: 90, post_id: 20, text: 'A response', parent_comment_id: null, operationReplayed: true };
  expect((await create()).body.comment.id).toBe(90);
  expect(h.inserts).toEqual([]);
  expect(supabase.rpc).not.toHaveBeenCalled();
  expect(emitCommentCreated).not.toHaveBeenCalled();
});
