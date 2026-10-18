// MAIN-B5 review finding R3 (iMac review of bf9bbc79), at the REAL send
// boundary: shareContent with the real Verse read rule, real position resolver
// (sharedVersePostAccess), real block and friendship reads, over isolated
// rows. Only the message write, signals, moderation hooks and notifications
// are stubbed. A private author's post is refused to a recipient without a
// seat (403 share_recipient_post_access_denied), while an ordinary public post
// still reaches that recipient as a join prompt.
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, added: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  filterPosts: async (rows) => rows.map((row) => ({ ...row, _moderation: { moderationState: 'visible' } })),
  moderateMainDm: async () => {}, moderateComment: async () => {}, filterComments: async (rows) => rows, annotatePacketsForFeed: async (p) => p,
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set() }));
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: vi.fn() }));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: vi.fn() }));
vi.mock('../roraArch/services/mainContentService.js', () => ({}));
vi.mock('../roraArch/models/messagingModel.js', () => ({
  findOrCreateDirectThread: async () => ({ id: 90 }),
  addMessage: async (input) => { h.added.push(input); return { id: 55, thread_id: 90, sender_id: input.senderUserId }; },
  getThreadForUser: async () => null, findMessageForParticipant: async () => null,
}));
vi.mock('../roraArch/services/messagingService.js', () => ({ ownerMainMessageView: async (_u, m) => m }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({ SIGNAL_SOURCES: { DIRECT: 'direct' }, signalUnread: async () => {}, directRecipients: async () => [] }));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(),
  emitContentShared: async () => {}, emitVersePostShared: async () => {} }));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({
  getAccessibleVerseForShare: async (verseId) => ({ verse_id: Number(verseId) }), recordShare: async () => {} }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { shareContent } = await import('../roraArch/services/feedInteractionService.js');

const OWNER = 28, STRANGER = 41;
function seed({ authorPrivate }) {
  h.added = [];
  h.store = createMemoryTables({
    friends: [{ user_id: OWNER, friend_id: STRANGER }, { user_id: STRANGER, friend_id: OWNER }],
    user_blocks: [], rora: [{ id: OWNER, username: 'fixture_owner' }, { id: STRANGER, username: 'fixture_stranger' }],
    verses: [{ verse_id: 303, owner_user_id: OWNER, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active',
      is_predefined: false, compiled_payload: { manifest: { recipe: { key: 'reader' }, runtime: { defaultSurface: 'shelf' } } }, builder_config: {} }],
    verse_sub_accounts: [{ id: 90, user_id: OWNER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null,
      acc_settings: authorPrivate ? { settings: { privacy: { accountPrivate: true } } } : {} }],
    verse_memberships: [{ verse_id: 303, user_id: OWNER, subaccount_id: 90, role: 'owner', status: 'active' }],
    verse_user_settings: [], moderation_subject_state: [], media_legacy_context_aliases: [], rora_post_shares: [],
    rora_posts: [{ id: 3460, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'public',
      post_type: 'post', text_content: 'PUBLIC WORK', metadata: {}, media: [] }],
  }, { rpc: { account_content_hidden_v1: async () => false, account_is_hidden: async () => false, increment_share_count: async () => null } });
}
const response = () => ({ statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
  set(key, value) { this.headers[key] = value; return this; }, json(body) { this.body = body; return this; } });
const send = async () => {
  const res = response();
  await shareContent({ session: { user: { id: OWNER, username: 'fixture_owner' } }, headers: {}, get: () => undefined,
    body: { friendId: STRANGER, contentId: '3460', contentType: 'verse_post' } }, res);
  return res;
};

beforeEach(() => seed({ authorPrivate: false }));

test('a public post in a public Verse reaches a friend without a seat (join prompt), as C5-9.1 promises', async () => {
  const res = await send();
  expect(res.body).toMatchObject({ shared: true, committed: true, deliveredToUserId: STRANGER });
  expect(h.added).toHaveLength(1);
});

test('R3: a private author\'s post is refused to a friend without a seat, before any message', async () => {
  seed({ authorPrivate: true });
  const res = await send();
  expect(res.statusCode).toBe(403);
  expect(res.body.code).toBe('share_recipient_post_access_denied');
  expect(h.added).toHaveLength(0);
});
