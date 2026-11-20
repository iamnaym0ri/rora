// Release 2.2.19k (owner brief S1): stats and stars.
//   Showcase: "intead of a like button in the showcase verse there will be a star button … golden star" (the star IS the
//             existing like row, so counts carry over);
//   Reader:   "this one wont have a like stat at all nor a star … views, shares and saves as its main signals";
//   linking:  "if its not a invite only verse then the share button also linked as ussual";
//   19 Nov:   "It should be impossible to send a post from an invite only server since they dont have share button".
// Unit level: the engagement object per kind, the invite-only rule, the colour reduction, the Reader like refusal on
// the feed like route, and the invite-only refusal on the DM share route. Migration 60 itself is proved on PostgreSQL
// by release2219kPostEngagement.pgproof.mjs.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const m = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), operation: vi.fn(), previous: vi.fn(), tombstoned: vi.fn(),
  blocked: vi.fn(), restricted: vi.fn(), post: vi.fn(), verse: vi.fn(), add: vi.fn(), thread: vi.fn(), membership: vi.fn(),
  message: vi.fn(), ownerView: vi.fn(), signal: vi.fn(), emit: vi.fn(), profileShare: vi.fn(), moderate: vi.fn(),
  participation: vi.fn(), card: vi.fn() }));
vi.mock('../shared/db.js', () => ({ supabase: { from: m.from, rpc: m.rpc } }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: m.post, versePostParticipation: m.participation,
  verseMembershipRequired: () => ({ code: 'VERSE_MEMBERSHIP_REQUIRED' }),
  SHARED_POST_ACCESS: { MEMBER: 'member', JOINABLE: 'joinable', LOCKED: 'locked', UNAVAILABLE: 'unavailable' },
  sharedVersePostAccess: async (ids) => new Map(ids.map((id) => [String(id), { access: 'member' }])) }));
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: vi.fn() }));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: vi.fn() }));
vi.mock('../roraArch/services/mainContentService.js', () => ({ toggleLike: vi.fn() }));
vi.mock('../roraArch/models/blockModel.js', () => ({ isBlocked: m.blocked, filterRestrictorsOf: m.restricted }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({ requestOperation: m.operation, readOperationResult: m.previous,
  operationTombstoned: m.tombstoned, insertOperationRow: vi.fn(), operationError: () => null }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread: m.thread, addMessage: m.add,
  getThreadForUser: m.membership, findMessageForParticipant: m.message }));
vi.mock('../roraArch/services/messagingService.js', () => ({ ownerMainMessageView: m.ownerView }));
vi.mock('../roraArch/models/messageSignalModel.js', () => ({ SIGNAL_SOURCES: { DIRECT: 'direct' }, signalUnread: m.signal, directRecipients: async () => [9] }));
vi.mock('../moderationArch/moderationHooks.js', () => ({ moderateMainDm: m.moderate, moderateComment: vi.fn(), filterComments: vi.fn() }));
vi.mock('../roraArch/services/inboxService.js', () => ({ emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(),
  emitContentShared: m.emit, emitVersePostShared: m.emit }));
vi.mock('../roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare: m.verse, recordShare: m.profileShare }));
vi.mock('../roraArch/services/verseEngagementService.js', () => ({ loadVerseCard: m.card, recordProfileVerseShare: vi.fn() }));

const engagementMod = await import('../roraArch/services/postEngagement.js');
const { buildEngagement, legacyStats, verseIsInviteOnly, verseOffersShare, readEngagementCounts, engagementForPosts,
  LIKES_NOT_OFFERED, SHARE_NOT_ALLOWED_INVITE_ONLY } = engagementMod;
const { paintColour, colourFrom, verseColourFromParts } = await import('../roraArch/services/verseColour.js');
const { shareContent, toggleLikeV2, trackExternalShare } = await import('../roraArch/services/feedInteractionService.js');

const showcase = { id: 11, metadata: { showcase: { kind: 'work', title: 'T' } }, like_count: 5, comment_count: 2, share_count: 1, view_count: 9 };
const reader = { id: 12, metadata: { reader: { kind: 'work', discussionEnabled: true } }, like_count: 4, view_count: 3 };
const plain = { id: 13, metadata: {}, like_count: 2 };
const counts = { like_count: '7', liked_by_me: true, comment_count: '3', share_count: '2', view_count: '40', save_count: '6', saved_by_me: true };

describe('the engagement object', () => {
  test('Showcase: stars (the like rows), comments, views, shares; never likes or saves', () => {
    const e = buildEngagement(showcase, counts);
    expect(e).toEqual({ v: 1, kind: 'showcase', stars: { count: 7, byMe: true }, comments: { count: 3, enabled: true },
      views: { count: 40 }, shares: { count: 2 }, shareable: true });
  });
  test('Reader: views, comments (discussion on), saves, shares; no like and no star', () => {
    const e = buildEngagement(reader, counts);
    expect(e).toEqual({ v: 1, kind: 'reader', comments: { count: 3, enabled: true }, views: { count: 40 },
      saves: { count: 6, byMe: true }, shares: { count: 2 }, shareable: true });
    expect(buildEngagement({ ...reader, metadata: { reader: { kind: 'work' } } }, counts).comments.enabled).toBe(false);
  });
  test('any other Verse post keeps likes', () => {
    expect(buildEngagement(plain, counts)).toMatchObject({ kind: 'post', likes: { count: 7, byMe: true } });
  });
  test('an invite-only Verse: no share and no share count', () => {
    expect(buildEngagement(showcase, counts, { shareable: false })).toMatchObject({ shares: null, shareable: false });
  });
  test('without the read, cached columns (2.2.19j numbers), never "by me"', () => {
    expect(buildEngagement(showcase, null)).toMatchObject({ stars: { count: 5, byMe: false }, views: { count: 9 } });
  });
  test('legacy stats are filled from the same numbers', () => {
    expect(legacyStats(buildEngagement(showcase, counts))).toEqual({ likeCount: 7, commentCount: 3, viewCount: 40, shareCount: 2, saveCount: 0 });
    expect(legacyStats(buildEngagement(reader, counts))).toMatchObject({ likeCount: 0, saveCount: 6 });
  });
});

describe('the invite-only rule (the Library shelf rule)', () => {
  test('only a public Verse offers a share (owner, 19 Nov: "share button ( ONLY if its a public verse)")', () => {
    expect(verseIsInviteOnly({ verse_id: 300, visibility: 'unlisted' })).toBe(false);
    expect(verseOffersShare({ verse_id: 300, visibility: 'unlisted' })).toBe(false);
    expect(verseOffersShare({ verse_id: 300, visibility: 'public' })).toBe(true);
  });
  test.each([
    [{ verse_id: 300, visibility: 'public' }, false],
    [{ verse_id: 300, visibility: 'invite_only' }, true],
    [{ verse_id: 300, visibility: 'private' }, true],
    [{ verse_id: 140, visibility: 'public' }, true],     // first generation
    [{ verse_id: 1, visibility: 'public' }, false],      // Aesthetic is public again
    [{ verse_id: 2, visibility: 'invite_only' }, true],  // Tech
    [{ verse_id: 300 }, false],                          // visibility not read: not evidence of invite-only
  ])('%j → invite-only %s', (verse, expected) => {
    expect(verseIsInviteOnly(verse)).toBe(expected);
    expect(verseOffersShare(verse)).toBe(!expected);
  });
  test('a recipe Verse is never first generation', () => {
    expect(verseIsInviteOnly({ verse_id: 140, visibility: 'public' }, 'showcase_wall')).toBe(false);
  });
});

describe('reading counts', () => {
  test('batches of 50 through post_engagement_v1; a failed read falls back without throwing', async () => {
    const rpc = vi.fn(async (_fn, { p_ids }) => ({ data: p_ids.map((id) => ({ post_id: id, ...counts })) }));
    const { rows, available } = await readEngagementCounts(5, Array.from({ length: 120 }, (_, i) => i + 1), { supabase: { rpc } });
    expect(available).toBe(true); expect(rows.size).toBe(120); expect(rpc).toHaveBeenCalledTimes(3);
    expect(rpc.mock.calls[0][0]).toBe('post_engagement_v2'); // 2.2.19n: migration 66's read first (v1 when missing)
    const failed = await readEngagementCounts(5, [1], { supabase: { rpc: async () => ({ error: { code: '42883' } }) } });
    expect(failed).toMatchObject({ available: false }); expect(failed.rows.size).toBe(0);
  });
  test('a post the read does not return (held, hidden) shows zeros, not stale cache', async () => {
    const rpc = async () => ({ data: [] });
    const out = await engagementForPosts({ viewerId: 5, posts: [showcase] }, { supabase: { rpc } });
    expect(out.get('11')).toMatchObject({ stars: { count: 0 }, views: { count: 0 } });
  });
});

describe('the Verse colour', () => {
  test('a paint reduces to its first colour; scheme from luminance', () => {
    expect(paintColour('#0D0D10')).toBe('#0d0d10');
    expect(paintColour({ mode: 'solid', color: '#FFF' })).toBe('#ffffff');
    expect(paintColour({ mode: 'linear_gradient', stops: [{ color: '#112233', at: 0 }, { color: '#ffffff' }] })).toBe('#112233');
    expect(colourFrom('#0c0c0d', 's')).toEqual({ scheme: 'dark', value: '#0c0c0d', source: 's' });
    expect(colourFrom('#f5efe4', 's')).toMatchObject({ scheme: 'light' });
    expect(colourFrom('not a colour', 's')).toBeNull();
  });
  test('Showcase, Reader and Hub roots in order, then compiled tokens; predefined Verses none', () => {
    expect(verseColourFromParts({ presentation: { surfaces: { wall_canvas: { wallBackground: '#0D0D10' } } } }))
      .toEqual({ scheme: 'dark', value: '#0d0d10', source: 'wall_canvas.wallBackground' });
    expect(verseColourFromParts({ presentation: { surfaces: { verse_shell: { hubBackground: { mode: 'solid', color: '#0C0C0D' } } } } }))
      .toMatchObject({ source: 'verse_shell.hubBackground' });
    expect(verseColourFromParts({ verse: { compiled_payload: { manifest: { runtime: { themeTokens: { bgBase: '#f7f2ea' } } } } } }))
      .toEqual({ scheme: 'light', value: '#f7f2ea', source: 'themeTokens.bgBase' });
    expect(verseColourFromParts({ verse: { is_predefined: true } })).toBeNull();
  });
});

const response = () => ({ statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
  set(key, value) { this.headers[key] = value; return this; }, json(body) { this.body = body; return this; } });
const operation = { id: '12345678-1234-4234-8234-123456789abc', userId: 8, kind: 'main_message' };
let post, verseRow;

beforeEach(() => {
  vi.clearAllMocks();
  post = { id: 3600, user_id: 7, verse_type: 'self_verse', verse_id: 330, text_content: 'Work', media: [], metadata: { showcase: { kind: 'work' } } };
  verseRow = { verse_id: 330, status: 'active', slug: 'art', is_predefined: false, template_key: 'self_verse', visibility: 'invite_only',
    compiled_payload: { manifest: { recipe: { key: 'showcase_wall' } } } };
  m.operation.mockResolvedValue(operation); m.previous.mockResolvedValue(null); m.tombstoned.mockResolvedValue(false);
  m.blocked.mockResolvedValue(false); m.restricted.mockResolvedValue([]); m.post.mockImplementation(async () => post);
  m.verse.mockResolvedValue(verseRow); m.thread.mockResolvedValue({ id: 90 }); m.add.mockResolvedValue({ id: 55 });
  m.rpc.mockResolvedValue({ error: null }); m.card.mockResolvedValue({ verse: { verse_id: 330 } });
  // A chainable stand-in for the query builder: filters may follow maybeSingle(), as with supabase-js.
  m.from.mockImplementation((table) => {
    const row = () => (table === 'friends' ? { friend_id: 9 } : table === 'rora_posts' ? post : table === 'verses' ? verseRow : null);
    const q = {
      select() { return q; }, eq() { return q; }, in() { return q; }, is() { return q; }, not() { return q; }, limit() { return q; },
      maybeSingle() { return q; },
      then(resolve, reject) { return Promise.resolve({ data: row(), error: null }).then(resolve, reject); },
      insert() { return Promise.resolve({ error: null }); },
    };
    return q;
  });
});

describe('S1.4: an invite-only Verse cannot share, on the server', () => {
  test('a DM share of its post is refused before any message is written', async () => {
    const res = response();
    await shareContent({ session: { user: { id: 8 } }, body: { friendId: 9, contentId: '3600', contentType: 'verse_post' },
      headers: { 'idempotency-key': operation.id } }, res);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual(SHARE_NOT_ALLOWED_INVITE_ONLY);
    expect(m.add).not.toHaveBeenCalled();
  });
  test('a DM share of its Verse card is refused; an unlisted Verse is refused too (only public Verses share)', async () => {
    let res = response();
    await shareContent({ session: { user: { id: 8 } }, body: { friendId: 9, contentId: '330', contentType: 'verse' },
      headers: { 'idempotency-key': operation.id } }, res);
    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ code: 'SHARE_NOT_ALLOWED', reason: 'invite_only' });
    verseRow = { ...verseRow, visibility: 'unlisted' };
    res = response();
    await shareContent({ session: { user: { id: 8 } }, body: { friendId: 9, contentId: '3600', contentType: 'verse_post' },
      headers: { 'idempotency-key': operation.id } }, res);
    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ code: 'SHARE_NOT_ALLOWED', reason: 'not_public' });
    verseRow = { ...verseRow, visibility: 'public' };
    res = response();
    await shareContent({ session: { user: { id: 8 } }, body: { friendId: 9, contentId: '3600', contentType: 'verse_post' },
      headers: { 'idempotency-key': operation.id } }, res);
    expect(res.statusCode).not.toBe(403);
  });
  test('an external share of its post is refused and not counted', async () => {
    const res = response();
    await trackExternalShare({ session: { user: { id: 8 } }, body: { contentId: '3600', contentType: 'verse-post' } }, res);
    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ code: 'SHARE_NOT_ALLOWED' });
    expect(m.rpc).not.toHaveBeenCalledWith('increment_share_count', expect.anything());
  });
  test('an external share of a Verse post the sender may not read is refused (it used to check existence only)', async () => {
    verseRow = { ...verseRow, visibility: 'public' };
    m.post.mockImplementation(async () => null);
    const res = response();
    await trackExternalShare({ session: { user: { id: 8 } }, body: { contentId: '3600', contentType: 'verse-post' } }, res);
    expect(res.statusCode).toBe(404);
    expect(m.rpc).not.toHaveBeenCalledWith('increment_share_count', expect.anything());
  });
});

describe('S1.2: a Reader work takes no like', () => {
  test('the feed like route refuses it with LIKES_NOT_OFFERED and writes nothing', async () => {
    post = { ...post, metadata: { reader: { kind: 'work' } } };
    const res = response();
    await toggleLikeV2({ session: { user: { id: 8 } }, params: { postId: '3600' } }, res);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual(LIKES_NOT_OFFERED);
    expect(m.participation).not.toHaveBeenCalled();
    expect(m.from).not.toHaveBeenCalledWith('rora_post_likes');
  });
});
