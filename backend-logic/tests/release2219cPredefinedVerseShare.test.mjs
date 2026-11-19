// Release 2.2.19c (owner: "i cant share saved posts in the saved section of someone elses profile ... check both
// internal (the failing one) and external shares").
//
// Found on the A16: three attempts to share an Aesthetic Verse post (id 3529) from a friend's Saved section each got
// 404 "Content not found" from POST /rora/main/feed/share. The post carried the Aesthetic Verse's verse_id, and
// shareContent passed that Verse to getAccessibleVerseForShare, the profile library's rule for a person's own Verses,
// which refuses every predefined Verse. A post in a predefined Verse is readable to the sender by
// accessiblePostReference already, so the Verse itself needs no further check. A self-made Verse still does.
//
// The harness is feedBatch3Share.test.mjs's, with the Verse row as a variable.
import { beforeEach, expect, test, vi } from 'vitest';

const m = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), operation: vi.fn(), previous: vi.fn(), tombstoned: vi.fn(),
  blocked: vi.fn(), restricted: vi.fn(), post: vi.fn(), verse: vi.fn(), add: vi.fn(), thread: vi.fn(), membership: vi.fn(),
  message: vi.fn(), ownerView: vi.fn(), signal: vi.fn(), emit: vi.fn(), profileShare: vi.fn(), moderate: vi.fn() }));
vi.mock('../shared/db.js', () => ({ supabase: { from: m.from, rpc: m.rpc } }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {} } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: m.post, versePostParticipation: vi.fn(), verseMembershipRequired: vi.fn(),
  SHARED_POST_ACCESS: { MEMBER: 'member', JOINABLE: 'joinable', LOCKED: 'locked', UNAVAILABLE: 'unavailable' },
  sharedVersePostAccess: async (ids, viewer) => new Map(await Promise.all(ids.map(async (id) => [String(id),
    (await m.post(id, viewer)) ? { access: 'member' } : { access: 'unavailable', reason: 'not_visible' }]))) }));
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
let post, verseRow, friendship;
const req = () => ({ session: { user: { id: 8, username: 'sender' } }, body: { friendId: 9, contentId: '3529', contentType: 'verse_post' }, headers: { 'idempotency-key': operation.id } });
const response = () => ({ statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
  set(key, value) { this.headers[key] = value; return this; }, json(body) { this.body = body; return this; } });
const invoke = async () => { const res = response(); await shareContent(req(), res); await new Promise(resolve => setTimeout(resolve, 0)); return res; };

beforeEach(() => {
  vi.clearAllMocks(); friendship = true;
  // An Aesthetic Verse post by another account (the sender is neither its author nor the person who saved it).
  post = { id: 3529, user_id: 7, verse_type: 'aesthetics', verse_id: 1, text_content: 'Aeshetic', media: [], metadata: {} };
  verseRow = { verse_id: 1, status: 'active', slug: 'aesthetics', is_predefined: true, template_key: 'aesthetics', visibility: 'public',
    compiled_payload: { manifest: { runtime: { defaultSurface: 'feed' } } } };
  m.operation.mockResolvedValue(operation); m.previous.mockResolvedValue(null); m.tombstoned.mockResolvedValue(false);
  m.blocked.mockResolvedValue(false); m.restricted.mockResolvedValue([]); m.post.mockImplementation(async () => post);
  // What the real profile-library rule answers for a predefined Verse.
  m.verse.mockResolvedValue(null);
  m.thread.mockResolvedValue({ id: 90 }); m.membership.mockResolvedValue({ thread: { id: 90, kind: 'dm' } });
  m.message.mockResolvedValue({ id: 55 }); m.ownerView.mockResolvedValue({ id: 55 });
  m.add.mockResolvedValue({ id: 55, thread_id: 90, sender_id: 8 }); m.signal.mockResolvedValue(null); m.emit.mockResolvedValue(null);
  m.profileShare.mockResolvedValue(null); m.moderate.mockResolvedValue(null); m.rpc.mockResolvedValue({ error: null });
  m.from.mockImplementation(table => ({
    select() { return this; }, eq() { return this; }, in() { return this; }, is() { return this; },
    maybeSingle: async () => ({ data: table === 'friends' ? (friendship ? { friend_id: 9 } : null)
      : table === 'rora_posts' ? post : table === 'verses' ? verseRow : null, error: null }),
    insert() { return Promise.resolve({ error: null }); },
  }));
});

test('a readable post in a predefined Verse (the Aesthetic Verse) shares to a friend', async () => {
  const res = await invoke();
  expect(res.statusCode).toBe(200);
  expect(res.body.shared).toBe(true);
  expect(m.verse).not.toHaveBeenCalled();
  expect(m.add).toHaveBeenCalledTimes(1);
  expect(m.add.mock.calls[0][0].meta.sharedContent).toMatchObject({ contentId: '3529', contentType: 'verse_post' });
});

test('a self-made Verse still needs the profile library rule: refused there, refused here', async () => {
  verseRow = { ...verseRow, is_predefined: false, slug: 'someone-else' };
  const res = await invoke();
  expect(res.statusCode).toBe(404);
  expect(m.verse).toHaveBeenCalledWith(1, 8);
  expect(m.add).not.toHaveBeenCalled();
});

test('a predefined Verse that is not active is still refused', async () => {
  verseRow = { ...verseRow, status: 'dormant' };
  const res = await invoke();
  expect(res.statusCode).toBe(404);
  expect(m.add).not.toHaveBeenCalled();
});

test('a post the sender may not read is refused before any Verse rule', async () => {
  m.post.mockImplementation(async () => null);
  const res = await invoke();
  expect(res.statusCode).toBe(404);
  expect(m.verse).not.toHaveBeenCalled();
  expect(m.add).not.toHaveBeenCalled();
});
