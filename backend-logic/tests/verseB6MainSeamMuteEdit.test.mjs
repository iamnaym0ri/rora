/**
 * VERSE-B6 owner Q5 (21 Oct): a muted member can't edit their comment on this
 * Verse's post from Main either; deleting stays allowed; an edit committed
 * before the mute still answers its retry. The real mainContentService edit /
 * delete handlers and the real mute rule run; the mutation RPC, post access and
 * projection are doubled as in tests/feedBatch3CommentMutation.test.mjs.
 *
 * Run: npx vitest run tests/verseB6MainSeamMuteEdit.test.mjs
 */
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = '/nonexistent/b6-main-seam-mute-edit.env';
  process.env.SUPABASE_URL = 'https://storage.b6-mute-edit.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'b6-mute-edit-tests-not-a-real-key';
  return { memory: null, post: null, writes: [], replayed: null };
});
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
vi.mock('../shared/db.js', () => ({ supabase: {
  from: (...args) => h.memory.client.from(...args),
  async rpc(name, args) {
    if (name !== 'mutate_owned_rora_comment_v1') throw new Error(`Unexpected RPC ${name}`);
    h.writes.push(args);
    return { error: null, data: { outcome: 'updated', result: { id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18,
      text: args.p_text, created_at: '2026-10-14T00:00:00Z', edited_at: '2026-10-21T01:00:00Z' } } };
  },
} }));
vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {}, info() {} } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () => h.post,
  versePostParticipation: async () => ({ participant: true, subaccountId: 18 }),
  verseMembershipRequired: () => ({ code: 'VERSE_MEMBERSHIP_REQUIRED' }),
}));
vi.mock('../roraArch/reliability/operationIdentity.js', async (importOriginal) => ({ ...(await importOriginal()),
  requestOperation: async (req) => (req.headers?.['idempotency-key'] ? { id: req.headers['idempotency-key'], kind: 'main_comment_edit' } : null),
  readOperationResult: async () => h.replayed,
}));
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: async ({ rows }) => rows.map(row => ({ id: row.id, text: row.text })) }));
vi.mock('../roraArch/models/mainContentModel.js', () => ({}));
vi.mock('../mediaArch/mediaInvalidation.js', () => ({ dispatchMediaInvalidation: vi.fn() }));
vi.mock('../shared/mediaUpload.js', () => ({ uploadToBucket: vi.fn() }));
vi.mock('../mediaArch/mediaProjection.js', () => ({ projectMediaUrl: value => value }));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(), emitMentionsFromText: vi.fn() }));
vi.mock('../roraArch/models/identityModel.js', () => ({ resolveUsernames: vi.fn() }));
vi.mock('../roraArch/services/friendActivityService.js', () => ({ emitPostedMainContent: vi.fn() }));
vi.mock('../roraArch/services/contentAccessService.js', () => ({ applyContentAccess: vi.fn(), guardSingleContent: vi.fn() }));
vi.mock('../mediaArch/mediaRestrictions.js', () => ({ recordPostMediaRestriction: vi.fn() }));
vi.mock('../moderationArch/moderation/publicationGate.js', () => ({ GATE_OUTCOMES: {}, gateBlockFor: vi.fn(), screenForPublication: vi.fn() }));
vi.mock('../moderationArch/moderation/publicationReview.js', () => ({ getPostPublicationReview: vi.fn() }));
vi.mock('../shared/resourceStorage.js', () => ({ deleteResourceObject: vi.fn() }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateComment: vi.fn(async () => {}), moderateMainPost: vi.fn(), filterPosts: vi.fn(), filterSinglePost: vi.fn(), filterComments: vi.fn() }));

const { editInteraction, deleteInteraction } = await import('../roraArch/services/mainContentService.js');

const LATER = '2999-01-01T00:00:00.000Z';
beforeEach(() => {
  h.post = { id: 100, verse_type: 'self_verse', verse_id: '41', metadata: {} };
  h.writes = []; h.replayed = null;
  h.memory = createMemoryTables({
    verses: [{ verse_id: 41, owner_user_id: 7, is_predefined: false }],
    verse_memberships: [{ id: 1, verse_id: 41, user_id: 8, role: 'member', status: 'active', metadata: { muted_until: LATER } }],
  });
});
async function invoke(operation, headers = {}) {
  const res = { statusCode: 200, set() {}, status(value) { this.statusCode = value; return this; }, json(body) { this.body = body; return this; } };
  await (operation === 'edit' ? editInteraction : deleteInteraction)({ params: { postId: '100', commentId: '90' }, body: { text: 'Edited' },
    headers, session: { user: { id: 8, username: 'Main identity' } } }, res);
  return res;
}

test('a muted member cannot edit from Main: 403 comment_muted, no write', async () => {
  const res = await invoke('edit');
  expect(res.statusCode).toBe(403);
  expect(res.body).toMatchObject({ code: 'comment_muted', details: { mutedUntil: LATER } });
  expect(h.writes).toEqual([]);
});
test('a muted member can still delete their own comment (silenced, not ejected)', async () => {
  const res = await invoke('delete');
  expect(res.statusCode).toBe(200);
  expect(h.writes).toHaveLength(1);
});
test('after the mute lapses the edit goes through', async () => {
  h.memory.tables.verse_memberships[0].metadata = { muted_until: '2020-01-01T00:00:00.000Z' };
  expect((await invoke('edit')).statusCode).toBe(200);
  expect(h.writes).toHaveLength(1);
});
test('an edit committed before the mute still answers its own retry, with no new write', async () => {
  h.replayed = { id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: 'Edited', edited_at: '2026-10-20T00:00:00Z' };
  const res = await invoke('edit', { 'idempotency-key': '0b6c0f3e-1d2a-4c5b-9e8f-7a6b5c4d3e2f' });
  expect(res.statusCode).toBe(200);
  expect(h.writes).toEqual([]);
});
