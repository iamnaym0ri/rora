// MAIN-B5 §9 (C5-9.1): who a Verse post may be shared with. Built on the B3
// share harness (feedBatch3Share.test.mjs); the recipient's position comes
// from sharedVersePostAccess, whose real behaviour is in
// mainBatch5ShareAccess.test.mjs.
import { beforeEach, expect, test, vi } from 'vitest';

const m = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), operation: vi.fn(), previous: vi.fn(), tombstoned: vi.fn(),
  blocked: vi.fn(), restricted: vi.fn(), post: vi.fn(), verse: vi.fn(), add: vi.fn(), thread: vi.fn(), membership: vi.fn(),
  message: vi.fn(), ownerView: vi.fn(), signal: vi.fn(), emit: vi.fn(), profileShare: vi.fn(), moderate: vi.fn(), position: vi.fn() }));
vi.mock('../shared/db.js', () => ({ supabase: { from: m.from, rpc: m.rpc } }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {} } }));
// MAIN-B5 C5-9.1: a Verse post recipient is checked by position. Here the
// position follows the same fixture as reading: a reader is a member, anyone
// else finds it unavailable (joinable/locked: mainBatch5ShareAccess.test.mjs).
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: m.post, versePostParticipation: vi.fn(), verseMembershipRequired: vi.fn(),
  SHARED_POST_ACCESS: { MEMBER: 'member', JOINABLE: 'joinable', LOCKED: 'locked', UNAVAILABLE: 'unavailable' },
  sharedVersePostAccess: async (ids, viewer) => new Map(ids.map((id) => [String(id), m.position(id, viewer)])) }));
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: vi.fn() }));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: vi.fn() }));
vi.mock('../roraArch/services/mainContentService.js', () => ({}));
vi.mock('../roraArch/models/blockModel.js', () => ({ isBlocked: m.blocked, filterRestrictorsOf: m.restricted }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({ requestOperation: m.operation, readOperationResult: m.previous,
  operationTombstoned: m.tombstoned, insertOperationRow: vi.fn(), operationError: error => error.status ? { status: error.status, body: { code: error.code } } : null }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread: m.thread, addMessage: m.add,
  getThreadForUser: m.membership, findMessageForParticipant: m.message }));
vi.mock('../roraArch/services/messagingService.js', () => ({ ownerMainMessageView: m.ownerView }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({ SIGNAL_SOURCES: { DIRECT: 'direct' }, signalUnread: m.signal, directRecipients: async () => [9] }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateMainDm: m.moderate, moderateComment: vi.fn(), filterComments: vi.fn() }));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(),
  emitContentShared: m.emit, emitVersePostShared: m.emit }));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare: m.verse, recordShare: m.profileShare }));
const { shareContent } = await import('../roraArch/services/feedInteractionService.js');

const operation = { id: '12345678-1234-4234-8234-123456789abc', userId: 8, kind: 'main_message' };
let post, recipe, friendship, inserts, lookupErrors;
const req = () => ({ session: { user: { id: 8, username: 'sender' } }, body: { friendId: 9, contentId: '100', contentType: 'verse_post' }, headers: { 'idempotency-key': operation.id } });
const response = () => ({ statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
  set(key, value) { this.headers[key] = value; return this; }, json(body) { this.body = body; return this; } });
const invoke = async (request = req()) => { const res = response(); await shareContent(request, res); await new Promise(resolve => setTimeout(resolve, 0)); return res; };
beforeEach(() => {
  vi.clearAllMocks(); friendship = true; recipe = 'reader'; inserts = []; lookupErrors = {};
  post = { id: 100, user_id: 7, verse_type: 'self_verse', verse_id: 41, text_content: 'Authorized body', metadata: { reader: { kind: 'work', title: 'Work' } } };
  m.operation.mockResolvedValue(operation); m.previous.mockResolvedValue(null); m.tombstoned.mockResolvedValue(false);
  m.blocked.mockResolvedValue(false); m.restricted.mockResolvedValue([]); m.post.mockImplementation(async () => post);
  m.verse.mockResolvedValue({ verse_id: 41 }); m.thread.mockResolvedValue({ id: 90 });
  m.membership.mockResolvedValue({ thread: { id: 90, kind: 'dm' } }); m.message.mockResolvedValue({ id: 55 }); m.ownerView.mockResolvedValue({ id: 55 });
  m.add.mockResolvedValue({ id: 55, thread_id: 90, sender_id: 8 }); m.signal.mockResolvedValue(null); m.emit.mockResolvedValue(null);
  m.profileShare.mockResolvedValue(null); m.moderate.mockResolvedValue(null); m.rpc.mockResolvedValue({ error: null });
  m.from.mockImplementation(table => ({
    select() { return this; }, eq() { return this; }, in() { return this; }, is() { return this; },
    maybeSingle: async () => ({ data: table === 'friends' ? (friendship ? { friend_id: 9 } : null)
      : table === 'rora_posts' ? post : table === 'verses' ? { verse_id: 41, status: 'active', slug: 'native-verse',
        compiled_payload: { manifest: { recipe: { key: recipe }, runtime: { defaultSurface: 'feed' } } } } : null, error: lookupErrors[table] || null }),
    insert(value) { inserts.push({ table, value }); return Promise.resolve({ error: null }); },
  }));
});


beforeEach(() => { m.position.mockImplementation(() => ({ access: 'member' })); });

test.each(['joinable', 'locked'])('a friend without a seat (%s) receives the share; the stored message is a reference only', async (access) => {
  m.position.mockImplementation((_id, viewer) => (viewer === 9 ? { access } : { access: 'member' }));
  m.verse.mockImplementation(async (_verseId, viewer) => (viewer === 9 ? null : { verse_id: 41 }));
  const res = await invoke();
  expect(res.body).toMatchObject({ shared: true, committed: true, deliveredToUserId: 9 });
  const inserted = m.add.mock.calls[0][0];
  expect(inserted.body).toBe('Shared a post with you.');
  expect(inserted.meta.sharedContent).not.toHaveProperty('text');
  expect(inserted.meta.sharedContent).not.toHaveProperty('media');
});

test('a recipient who holds a seat but may not read the post is still refused before any send', async () => {
  m.position.mockImplementation((_id, viewer) => (viewer === 9 ? { access: 'unavailable', reason: 'not_visible' } : { access: 'member' }));
  const res = await invoke();
  expect(res.statusCode).toBe(404); expect(res.body).toEqual({ error: 'Content not found' });
  expect(m.thread).not.toHaveBeenCalled(); expect(m.add).not.toHaveBeenCalled();
});

test('a private author keeps the explicit post-access refusal', async () => {
  m.position.mockImplementation((_id, viewer) => (viewer === 9 ? { access: 'unavailable', reason: 'author_private' } : { access: 'member' }));
  const res = await invoke();
  expect(res.statusCode).toBe(403); expect(res.body.code).toBe('share_recipient_post_access_denied'); expect(m.add).not.toHaveBeenCalled();
});

test('the sender must still read the post, and blocks and friendship still decide first', async () => {
  m.post.mockResolvedValue(null);
  expect((await invoke()).statusCode).toBe(404);
  m.post.mockImplementation(async () => post); m.blocked.mockResolvedValue(true);
  expect((await invoke()).statusCode).toBe(403);
  m.blocked.mockResolvedValue(false); friendship = false;
  expect((await invoke()).body.code).toBe('share_recipient_not_friend');
  expect(m.add).not.toHaveBeenCalled();
});

test('a Profile Verse share (contentType verse) still requires every recipient to have access to that Verse', async () => {
  m.verse.mockImplementation(async (_verseId, viewer) => (viewer === 9 ? null : { verse_id: 41, slug: 'native-verse' }));
  const request = req(); request.body.contentType = 'verse'; request.body.contentId = '41';
  const res = await invoke(request);
  expect(res.statusCode).toBe(403); expect(res.body.code).toBe('share_recipient_verse_access_denied'); expect(m.add).not.toHaveBeenCalled();
});

test('Joined Verse group destinations still cannot bypass the current-friend picker', async () => {
  m.membership.mockResolvedValue({ thread: { id: 90, kind: 'group' } });
  const request = req(); delete request.body.friendId; request.body.threadId = 90;
  expect((await invoke(request)).body.code).toBe('share_friend_required'); expect(m.add).not.toHaveBeenCalled();
});
