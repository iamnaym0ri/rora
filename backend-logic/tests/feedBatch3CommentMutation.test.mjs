import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ post: null, participant: true, seatError: false, writes: [], moderation: [], outcome: 'updated', seats: 0 }));
vi.mock('../shared/db.js', () => ({ supabase: {
  // VERSE-B6 Q5: the edit path reads the Verse mute; this harness has no Verse
  // row, so no one is muted (tests/verseB6MainSeamMuteEdit.test.mjs covers it).
  from() { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) }; return q; },
  async rpc(name, args) {
  if (name !== 'mutate_owned_rora_comment_v1') throw new Error(`Unexpected RPC ${name}`);
  h.writes.push(args);
  return { error: null, data: { outcome: h.outcome, result: { id: 90, post_id: 100, user_id: 8,
    verse_subaccount_id: 18, text: args.p_text, created_at: '2026-10-14T00:00:00Z', edited_at: '2026-10-14T01:00:00Z' } } };
} } }));
vi.mock('../shared/logger.js', () => ({ logger: { error() {}, warn() {}, info() {} } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () => h.post,
  versePostParticipation: async () => { h.seats++; if (h.seatError) throw new Error('membership unavailable'); return { participant: h.participant, subaccountId: h.participant ? 18 : null }; },
  verseMembershipRequired: () => ({ code: 'VERSE_MEMBERSHIP_REQUIRED' }),
}));
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: async ({ rows }) => rows.map(row => ({
  id: row.id, postId: row.post_id, text: row.text, editedAt: row.edited_at, username: 'Native persona',
  author: { subaccountId: '18', displayName: 'Native persona', avatar: null },
})) }));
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
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateComment: async row => h.moderation.push(row), moderateMainPost: vi.fn(), filterPosts: vi.fn(), filterSinglePost: vi.fn(), filterComments: vi.fn() }));

import { editInteraction, deleteInteraction } from '../roraArch/services/mainContentService.js';

const request = () => ({ params: { postId: '100', commentId: '90' }, body: { text: 'Edited' }, session: { user: { id: 8, username: 'Main identity' } } });
async function invoke(operation) {
  const res = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(body) { this.body = body; return this; } };
  await (operation === 'edit' ? editInteraction : deleteInteraction)(request(), res);
  return res;
}
beforeEach(() => {
  Object.assign(h, { post: { id: 100, verse_type: 'self_verse', verse_id: '41', metadata: {} }, participant: true, seatError: false,
    writes: [], moderation: [], outcome: 'updated', seats: 0 });
});

test.each(['reader', 'showcase'].flatMap(recipe => ['edit', 'delete'].flatMap(operation => [false, true].map(stringMetadata => ({ recipe, operation, stringMetadata })))))(
  '$recipe $operation cannot bypass native authority through generic mutation (string=$stringMetadata)', async ({ recipe, operation, stringMetadata }) => {
    const metadata = { [recipe]: { kind: 'work' } };
    h.post.metadata = stringMetadata ? JSON.stringify(metadata) : metadata;
    const response = await invoke(operation);
    expect(response.statusCode).toBe(409);
    expect(response.body.code).toBe('native_discussion_required');
    expect(h.writes).toEqual([]); expect(h.moderation).toEqual([]);
  },
);
test.each(['edit', 'delete'])('%s refuses removed Verse membership before writing', async operation => {
  h.participant = false;
  const response = await invoke(operation);
  expect(response.statusCode).toBe(403); expect(response.body.code).toBe('VERSE_MEMBERSHIP_REQUIRED');
  expect(h.writes).toEqual([]);
});
test.each(['edit', 'delete'])('%s fails closed when current participation cannot be read', async operation => {
  h.seatError = true;
  expect((await invoke(operation)).statusCode).toBe(500); expect(h.writes).toEqual([]);
});
test.each(['edit', 'delete'])('%s keeps active generic Verse ownership mutation', async operation => {
  const response = await invoke(operation);
  expect(response.statusCode).toBe(200); expect(h.writes).toHaveLength(1);
  expect(h.writes[0]).toMatchObject({ p_comment_id: 90, p_post_id: 100, p_user_id: 8, p_operation: operation });
  if (operation === 'edit') expect(response.body.interaction).toMatchObject({ editedAt: '2026-10-14T01:00:00Z', author: { displayName: 'Native persona' } });
});
test.each(['edit', 'delete'])('%s preserves Main-native behavior without requiring a Verse seat', async operation => {
  h.post.verse_type = null; h.participant = false;
  expect((await invoke(operation)).statusCode).toBe(200); expect(h.writes).toHaveLength(1); expect(h.seats).toBe(0);
});
test('inaccessible post never reaches the mutation RPC', async () => {
  h.post = null;
  expect((await invoke('edit')).statusCode).toBe(404); expect(h.writes).toEqual([]);
});
test('the owner-only RPC still refuses another account or work comment', async () => {
  h.outcome = 'not_found';
  expect((await invoke('edit')).statusCode).toBe(404); expect(h.moderation).toEqual([]);
});
