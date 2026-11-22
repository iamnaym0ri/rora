// MAIN-B5 §9 (C5-9.2, C5-9.3): a shared Verse post as each viewer may see it —
// member, joinable (public Verse, no seat), locked (invite-only / first
// generation, no seat) or unavailable — through the REAL Verse read rule
// (visiblePostReferences, verseFacts, decideVersePost) over isolated rows.
// Moderation filtering and containment are injected here; they have their own
// suites. Nothing real is read or written.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, held: new Set(), contained: new Set(), guard: null, messages: new Map(), dmHidden: new Set(), streamed: null, resolved: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  filterPosts: async (rows) => rows.map((row) => ({ ...row, _moderation: { moderationState: h.held.has(String(row.id)) ? 'quarantined' : 'visible' } })),
  annotatePacketsForFeed: async (packets) => packets,
  filterMainMessages: async (messages) => messages.map((message) => ({ ...message,
    _moderation: { viewerVisibility: h.dmHidden.has(Number(message.id)) ? 'hidden' : 'full' } })),
}));
// C5-2.11.3: the message-bound read finds the message for an OPEN seat only
// (#428 R6; the real lookup over rows is in mainBatch5R2SharedPostSeat).
vi.mock('../roraArch/models/messagingModel.js', async (importOriginal) => ({ ...(await importOriginal()),
  findMessageForOpenParticipant: async ({ userId, threadId, messageId }) => {
    const found = h.messages.get(Number(messageId));
    return found && found.threadId === Number(threadId) && found.participants.includes(Number(userId))
      && !(found.closed || []).includes(Number(userId)) ? found.message : null;
  } }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set(h.contained),
  containmentFor: async (verseId) => ({ contained: h.contained.has(Number(verseId)) }) }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getVerseMetadataBatch: async (keys) => keys.filter((key) => key === 'aesthetics').map(() => ({ verseKey: 'aesthetics', displayName: 'Aesthetic', fontClass: 'font-aesthetic' })),
}));
// The real guard factory with fixture inputs (R4): inert by default, or
// excluding fixture coordinates, or failing over to the operator fallback.
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: {
  exclusion: (...a) => h.guard.exclusion(...a), filterRows: (...a) => h.guard.filterRows(...a), hidesVerse: (...a) => h.guard.hidesVerse(...a),
} }));
vi.mock('../roraArch/services/savedContentService.js', () => ({ checkSavedBatch: async () => new Set() }));
// C5-2.11.3 Showcase cover: the Verse's resolver and the byte streamer are injected and recorded.
vi.mock('../verseArch/resources/verseResourceService.js', async (importOriginal) => ({ ...(await importOriginal()),
  resolveDelegatedImageTarget: async ({ verseId, resourceId, authority }) => {
    h.resolved = { verseId, resourceId, authority };
    return resourceId === 'aaaaaaaa-0000-4000-8000-000000000160' ? { ok: true, target: { bucket: 'verse-resources', objectKey: 'cover.jpg', mimeType: 'image/jpeg' } } : { ok: false };
  } }));
vi.mock('../mediaArch/storageObjectStream.js', async (importOriginal) => ({ ...(await importOriginal()),
  streamStorageObject: async ({ res, bucket, objectKey }) => { h.streamed = `${bucket}/${objectKey}`; res.status(200).type('image/jpeg').send(Buffer.from('jpeg')); } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { makeOutreachDraftGuard } = await import('../verseArch/outreach/outreachDraftGuard.js');
const quietLogger = { error() {}, warn() {}, info() {} };
const inertGuard = () => makeOutreachDraftGuard({ loadCoordinates: async () => [], findDraft: async () => null, enabled: () => false, operatorIds: () => new Set(), logger: quietLogger });
const { refreshSharedPostMessages, sharedVersePostAccess } = await import('../roraArch/services/mainPostAccess.js');
const { getVersePostPacket, getSharedMessagePostPacket, getSharedMessagePostCover } = await import('../roraArch/services/contentDeliveryService.js');

const OWNER = 28, MEMBER = 30, STRANGER = 41;
const reader = (recipeKey) => ({ name: recipeKey === 'reader' ? 'My Library' : 'Hidden Circle',
  manifest: { recipe: { key: recipeKey }, runtime: { defaultSurface: 'shelf' }, builderSurface: { showcase: { heroImageUrl: '/media/hero-303.jpg' } }, configAuthority: 'canonical' } });
function seed() {
  h.held = new Set(); h.contained = new Set(); h.guard = inertGuard();
  h.store = createMemoryTables({
    friends: [{ user_id: MEMBER, friend_id: STRANGER }, { user_id: STRANGER, friend_id: MEMBER }],
    rora: [{ id: OWNER, username: 'fixture_owner' }, { id: MEMBER, username: 'fixture_member' }, { id: STRANGER, username: 'fixture_stranger' }],
    user_profiles: [],
    rora_post_likes: [],
    verses: [
      { verse_id: 303, owner_user_id: OWNER, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, compiled_payload: reader('reader'), builder_config: {} },
      { verse_id: 140, owner_user_id: OWNER, slug: 'hidden-circle', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, compiled_payload: reader('channel_hub'), builder_config: {} },
      { verse_id: 160, owner_user_id: OWNER, slug: 'the-wall', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false,
        compiled_payload: { name: 'The Wall', manifest: { recipe: { key: 'showcase_wall' }, runtime: { defaultSurface: 'wall' } } }, builder_config: {} },
    ],
    verse_sub_accounts: [
      { id: 90, user_id: OWNER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 91, user_id: MEMBER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 92, user_id: OWNER, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 93, user_id: MEMBER, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 94, user_id: OWNER, verse_id: 160, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
    ],
    verse_memberships: [
      { verse_id: 303, user_id: OWNER, subaccount_id: 90, role: 'owner', status: 'active' },
      { verse_id: 303, user_id: MEMBER, subaccount_id: 91, role: 'member', status: 'active' },
      { verse_id: 140, user_id: OWNER, subaccount_id: 92, role: 'owner', status: 'active' },
      { verse_id: 140, user_id: MEMBER, subaccount_id: 93, role: 'member', status: 'active' },
      { verse_id: 160, user_id: OWNER, subaccount_id: 94, role: 'owner', status: 'active' },
    ],
    verse_user_settings: [],
    moderation_subject_state: [],
    media_legacy_context_aliases: [],
    rora_posts: [
      { id: 3452, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'followers', post_type: 'post',
        text_content: 'MEMBERS ONLY WORK', metadata: { reader: { kind: 'work', title: 'MEMBERS ONLY TITLE' } }, media: [], created_at: '2026-10-10T00:00:00Z', like_count: 2, comment_count: 1 },
      { id: 3460, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'public', post_type: 'post',
        text_content: 'PUBLIC WORK', metadata: { reader: { kind: 'work', title: 'Public title' } }, media: [], created_at: '2026-10-11T00:00:00Z' },
      { id: 1600, user_id: OWNER, verse_id: '160', verse_type: 'self_verse', verse_subaccount_id: 94, visibility: 'followers', post_type: 'post',
        text_content: null, metadata: { showcase: { kind: 'work', title: 'Wall work', coverResourceId: 'aaaaaaaa-0000-4000-8000-000000000160' } }, media: [], created_at: '2026-10-13T00:00:00Z' },
      { id: 1400, user_id: OWNER, verse_id: '140', verse_type: 'self_verse', verse_subaccount_id: 92, visibility: 'public', post_type: 'post',
        text_content: 'INVITE ONLY BODY', metadata: {}, media: [{ url: '/media/INVITE_ONLY.jpg', type: 'image' }], created_at: '2026-10-12T00:00:00Z' },
    ],
  }, { rpc: { account_content_hidden_v1: async () => false, account_is_hidden: async () => false } });
}
beforeEach(seed);

const shared = (contentId) => ({ id: 700 + Number(contentId) % 100, body: 'Shared a post with you.', attachments: [],
  meta: { type: 'shared_content', sharedContent: { contentId: String(contentId), contentType: 'verse_post', source: 'verse', verseSlug: 'STORED SNAPSHOT' } } });

describe('C5-9.2 positions', () => {
  test('member: the post, as before, marked member', async () => {
    const position = (await sharedVersePostAccess([3452], MEMBER)).get('3452');
    expect(position.access).toBe('member');
    const [card] = await refreshSharedPostMessages([shared(3452)], MEMBER);
    expect(card.meta.sharedContent).toMatchObject({ access: 'member', contentId: '3452', text: 'MEMBERS ONLY WORK', recipeKey: 'reader',
      enterVerseUrl: '/verse/my-liblary/shelf?work=3452' });
  });

  test('C5-2.11.3: a members-only post shared in a DM shows in full to a non-member, with the public Verse\'s join prompt', async () => {
    const [card] = await refreshSharedPostMessages([shared(3452)], STRANGER);
    expect(card.meta.sharedContent).toMatchObject({ contentId: '3452', contentType: 'verse_post', source: 'verse', access: 'joinable', readable: true,
      text: 'MEMBERS ONLY WORK', recipeKey: 'reader',
      verse: { verseId: 303, slug: 'my-liblary', name: 'My Library', templateKey: 'aesthetic_club', recipeKey: 'reader', isPredefined: false, heroImageUrl: '/media/hero-303.jpg' },
      join: { verseType: 'aesthetic_club', verseId: 303 }, canSelfJoin: true, previewPath: '/main/my-liblary/preview' });
    expect(JSON.stringify(card)).not.toMatch(/STORED SNAPSHOT/);
    // Outside a DM (the packet by id) the same post stays members-only.
    expect((await sharedVersePostAccess([3452], STRANGER)).get('3452')).toMatchObject({ access: 'joinable', row: null });
  });

  test('joinable, public post: the post itself plus the join prompt data', async () => {
    const [card] = await refreshSharedPostMessages([shared(3460)], STRANGER);
    expect(card.meta.sharedContent).toMatchObject({ access: 'joinable', readable: true, contentId: '3460', text: 'PUBLIC WORK',
      join: { verseType: 'aesthetic_club', verseId: 303 }, previewPath: '/main/my-liblary/preview' });
  });

  test('C5-2.11.3 (supersedes the locked card): an invite-only Verse post shared in a DM shows in full; Join is not offered', async () => {
    const [card] = await refreshSharedPostMessages([shared(1400)], STRANGER);
    expect(card.meta.sharedContent).toMatchObject({ contentId: '1400', access: 'joinable', readable: true, text: 'INVITE ONLY BODY',
      verse: { verseId: 140, slug: 'hidden-circle', name: 'Hidden Circle', heroImageUrl: null }, canSelfJoin: false,
      previewPath: '/main/hidden-circle/preview' });
    expect(card.body).toBe('Shared a post with you.');
    expect(JSON.stringify(card)).not.toMatch(/STORED/);
    // Held for everyone, the non-member included.
    h.held.add('1400');
    expect((await refreshSharedPostMessages([shared(1400)], STRANGER))[0].meta.sharedContent).toMatchObject({ unavailable: true, access: 'unavailable' });
    h.held.clear();
    // The same post is a normal card for a member of that Verse.
    expect((await refreshSharedPostMessages([shared(1400)], MEMBER))[0].meta.sharedContent).toMatchObject({ access: 'member', contentId: '1400' });
  });

  test('unavailable: deleted, held for a member, or a contained Verse; never content', async () => {
    expect((await refreshSharedPostMessages([shared(9999)], MEMBER))[0].meta.sharedContent).toMatchObject({ unavailable: true, access: 'unavailable' });
    h.held.add('3452');
    const held = (await refreshSharedPostMessages([shared(3452)], MEMBER))[0];
    expect(held.meta.sharedContent).toMatchObject({ unavailable: true, access: 'unavailable' }); expect(JSON.stringify(held)).not.toContain('MEMBERS ONLY');
    h.held.clear(); h.contained.add('303');
    expect((await refreshSharedPostMessages([shared(3460)], STRANGER))[0].meta.sharedContent.access).toBe('unavailable');
  });

  test('a member\'s card costs no extra Verse read beyond the ordinary one', async () => {
    const before = h.store.writes.length;
    const reads = vi.spyOn(h.store.client, 'from');
    await sharedVersePostAccess([3452], MEMBER);
    const tables = reads.mock.calls.map(([table]) => table);
    expect(tables.filter((table) => table === 'rora_posts')).toHaveLength(1);
    expect(h.store.writes.length).toBe(before);
    reads.mockRestore();
  });
});

describe('C5-9.3 GET /feed/posts/:postId/packet', () => {
  const app = (viewer) => { const a = express(); a.use((req, _res, next) => { req.session = { user: { id: viewer } }; next(); });
    a.get('/feed/posts/:postId/packet', getVersePostPacket); return a; };

  test('member gets the Joined-feed packet with the feed\'s actions and route', async () => {
    const response = await request(app(MEMBER)).get('/feed/posts/3452/packet');
    expect(response.status).toBe(200);
    expect(response.body.access).toBe('member');
    // 2.2.19k S1.2: a Reader work offers no like; its interaction route is still the feed's.
    expect(JSON.stringify(response.body.packet)).not.toContain('/rora/main/feed/posts/3452/like');
    expect(JSON.stringify(response.body.packet)).toContain('/rora/main/feed/posts/3452/interaction');
    expect(response.body.packet.payload.engagement).toMatchObject({ kind: 'reader' });
    expect(response.body.packet.payload.engagement.likes).toBeUndefined();
    expect(JSON.stringify(response.body.packet)).toContain('MEMBERS ONLY WORK');
    expect(response.headers['cache-control']).toBe('private, no-store');
  });

  test('joinable stranger: identity and join; packet only for the public post', async () => {
    const hidden = await request(app(STRANGER)).get('/feed/posts/3452/packet');
    expect(hidden.body).toMatchObject({ access: 'joinable', readable: false, packet: null, join: { verseId: 303 }, previewPath: '/main/my-liblary/preview' });
    expect(JSON.stringify(hidden.body)).not.toContain('MEMBERS ONLY');
    const open = await request(app(STRANGER)).get('/feed/posts/3460/packet');
    expect(open.body).toMatchObject({ access: 'joinable', readable: true });
    expect(JSON.stringify(open.body.packet)).toContain('PUBLIC WORK');
  });

  test('an invite-only post by id (no DM): the Verse and Preview only, never the post; unavailable carries nothing; bad ids are refused', async () => {
    const inviteOnly = (await request(app(STRANGER)).get('/feed/posts/1400/packet')).body;
    expect(inviteOnly).toMatchObject({ access: 'joinable', readable: false, packet: null, canSelfJoin: false, previewPath: '/main/hidden-circle/preview' });
    expect(JSON.stringify(inviteOnly)).not.toMatch(/INVITE_ONLY|INVITE ONLY/);
    const gone = await request(app(MEMBER)).get('/feed/posts/9999/packet');
    expect(gone.status).toBe(404); expect(gone.body).toMatchObject({ code: 'post_unavailable', access: 'unavailable' });
    expect((await request(app(MEMBER)).get('/feed/posts/12abc/packet')).status).toBe(400);
  });
});

describe('C5-2.11.3 GET /messages/threads/:threadId/messages/:messageId/shared-post', () => {
  const app = (viewer) => { const a = express(); a.use((req, _res, next) => { req.session = { user: { id: viewer } }; next(); });
    a.get('/messages/threads/:threadId/messages/:messageId/shared-post', getSharedMessagePostPacket); return a; };
  const put = (messageId, postId, participants = [MEMBER, STRANGER]) => h.messages.set(messageId, { threadId: 77, participants,
    message: { ...shared(postId), id: messageId, thread_id: 77, visibleAt: '2026-10-19T00:00:00Z' } });
  beforeEach(() => { h.messages = new Map(); h.dmHidden = new Set(); });

  test('a participant who never joined gets the invite-only post in full, read-only, without Join', async () => {
    put(801, 1400);
    const response = await request(app(STRANGER)).get('/messages/threads/77/messages/801/shared-post');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ access: 'joinable', readable: true, readOnly: true, canSelfJoin: false, previewPath: '/main/hidden-circle/preview' });
    expect(JSON.stringify(response.body.packet)).toContain('INVITE ONLY BODY');
    expect(response.headers['cache-control']).toBe('private, no-store');
    // A member gets the live packet.
    expect((await request(app(MEMBER)).get('/messages/threads/77/messages/801/shared-post')).body.access).toBe('member');
  });

  test('bound to the message: not a participant, a hidden message, or a wrong thread is not found', async () => {
    put(802, 1400, [MEMBER]);
    expect((await request(app(STRANGER)).get('/messages/threads/77/messages/802/shared-post')).status).toBe(404);
    put(803, 1400); h.dmHidden.add(803);
    const hidden = await request(app(STRANGER)).get('/messages/threads/77/messages/803/shared-post');
    expect(hidden.status).toBe(404); expect(JSON.stringify(hidden.body)).not.toContain('INVITE ONLY');
    put(804, 1400);
    expect((await request(app(STRANGER)).get('/messages/threads/78/messages/804/shared-post')).status).toBe(404);
    expect((await request(app(STRANGER)).get('/messages/threads/77/messages/8x/shared-post')).status).toBe(400);
  });

  test('C5-2.11.3 Showcase cover: a non-member reads it through the message only; the card and packet point there', async () => {
    put(806, 1600);
    const [card] = await refreshSharedPostMessages([{ ...shared(1600), id: 806, thread_id: 77 }], STRANGER);
    expect(card.meta.sharedContent.media).toEqual([{ url: '/rora/main/messages/threads/77/messages/806/shared-post/cover', type: 'image' }]);
    // A member keeps the Verse's own work-image route.
    const [own] = await refreshSharedPostMessages([{ ...shared(1600), id: 806, thread_id: 77 }], OWNER);
    // List 03 part 2: the member path names its cover (?v=<coverResourceId>), so the device may keep it.
    expect(own.meta.sharedContent.media).toEqual([{ url: '/verses/160/showcase/works/1600/image?v=aaaaaaaa-0000-4000-8000-000000000160', type: 'image' }]);
    const packet = await request(app(STRANGER)).get('/messages/threads/77/messages/806/shared-post');
    expect(JSON.stringify(packet.body.packet)).toContain('/rora/main/messages/threads/77/messages/806/shared-post/cover');
    expect(JSON.stringify(packet.body.packet)).not.toContain('/showcase/works/1600/image');
    const cover = express(); cover.use((req, _res, next) => { req.session = { user: { id: STRANGER } }; next(); });
    cover.get('/messages/threads/:threadId/messages/:messageId/shared-post/cover', getSharedMessagePostCover);
    h.streamed = null;
    const ok = await request(cover).get('/messages/threads/77/messages/806/shared-post/cover');
    expect(ok.status).toBe(200);
    expect(h.streamed).toBe('verse-resources/cover.jpg');
    expect(h.resolved).toEqual({ verseId: 160, resourceId: 'aaaaaaaa-0000-4000-8000-000000000160', authority: 'gallery_showcase.work' });
    // Not a participant, another thread, or a held work: nothing streams.
    h.streamed = null;
    put(807, 1600, [MEMBER]);
    expect((await request(cover).get('/messages/threads/77/messages/807/shared-post/cover')).status).toBe(404);
    expect((await request(cover).get('/messages/threads/78/messages/806/shared-post/cover')).status).toBe(404);
    h.held.add('1600');
    expect((await request(cover).get('/messages/threads/77/messages/806/shared-post/cover')).status).toBe(404);
    expect(h.streamed).toBeNull();
    h.held.clear();
    // #428 R6: read, then the reader closes the conversation: the packet and the cover end.
    expect((await request(cover).get('/messages/threads/77/messages/806/shared-post/cover')).status).toBe(200);
    h.messages.get(806).closed = [STRANGER];
    h.streamed = null;
    expect((await request(cover).get('/messages/threads/77/messages/806/shared-post/cover')).status).toBe(404);
    expect((await request(app(STRANGER)).get('/messages/threads/77/messages/806/shared-post')).status).toBe(404);
    expect(h.streamed).toBeNull();
  });

  test('held and contained posts stay unavailable through the DM too', async () => {
    put(805, 1400); h.held.add('1400');
    expect((await request(app(STRANGER)).get('/messages/threads/77/messages/805/shared-post')).status).toBe(404);
    h.held.clear(); h.contained.add('140');
    expect((await request(app(STRANGER)).get('/messages/threads/77/messages/805/shared-post')).status).toBe(404);
  });
});

describe('R4 (iMac review of bf9bbc79): outreach drafts are hidden on every share surface', () => {
  const app = (viewer) => { const a = express(); a.use((req, _res, next) => { req.session = { user: { id: viewer } }; next(); });
    a.get('/feed/posts/:postId/packet', getVersePostPacket); return a; };
  const excluding = (coordinates) => makeOutreachDraftGuard({ loadCoordinates: async () => coordinates, findDraft: async () => null,
    enabled: () => true, operatorIds: () => new Set([OWNER]), logger: quietLogger });

  test('an excluded Verse: no packet, no DM content, for members and non-members alike', async () => {
    h.guard = excluding([{ verse_id: 303 }]);
    for (const [viewer, id] of [[MEMBER, 3460], [MEMBER, 3452], [STRANGER, 3460], [STRANGER, 3452]]) {
      const response = await request(app(viewer)).get(`/feed/posts/${id}/packet`);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: 'post_unavailable', access: 'unavailable' });
      expect(JSON.stringify(response.body)).not.toMatch(/PUBLIC WORK|MEMBERS ONLY/);
      expect((await sharedVersePostAccess([id], viewer)).get(String(id))).toEqual({ access: 'unavailable', reason: 'outreach_draft' });
      const [card] = await refreshSharedPostMessages([shared(id)], viewer);
      expect(card.meta.sharedContent).toMatchObject({ unavailable: true, access: 'unavailable' });
      expect(JSON.stringify(card)).not.toMatch(/PUBLIC WORK|MEMBERS ONLY|my-liblary/);
    }
  });

  test('when the draft set cannot be read, the owner fallback hides the operator\'s Verse (owner_user_id is read)', async () => {
    h.guard = makeOutreachDraftGuard({ loadCoordinates: async () => { throw new Error('draft set unavailable'); }, findDraft: async () => null,
      enabled: () => true, operatorIds: () => new Set([OWNER]), logger: quietLogger });
    const member = await request(app(MEMBER)).get('/feed/posts/3460/packet');
    expect(member.status).toBe(404);
    const stranger = await request(app(STRANGER)).get('/feed/posts/3460/packet');
    expect(stranger.status).toBe(404);
    // A Verse not owned by an operator is unaffected by the fallback.
    h.guard = makeOutreachDraftGuard({ loadCoordinates: async () => { throw new Error('draft set unavailable'); }, findDraft: async () => null,
      enabled: () => true, operatorIds: () => new Set([999]), logger: quietLogger });
    expect((await request(app(MEMBER)).get('/feed/posts/3460/packet')).status).toBe(200);
  });

  test('a guard that excludes some other Verse changes nothing here', async () => {
    h.guard = excluding([{ verse_id: 140 }]);
    const response = await request(app(MEMBER)).get('/feed/posts/3460/packet');
    expect(response.status).toBe(200); expect(response.body.access).toBe('member');
    expect((await request(app(STRANGER)).get('/feed/posts/3460/packet')).body.access).toBe('joinable');
  });
});

// R4 follow-up (iMac review of c27eca4c): the anonymous share resolver and the
// crawler card went round the guard. Real resolver, controllers, read rule and
// guard factory over the same isolated rows.
describe('R4 follow-up: anonymous share links of an outreach-draft Verse', () => {
  const excluding = (coordinates) => makeOutreachDraftGuard({ loadCoordinates: async () => coordinates, findDraft: async () => null,
    enabled: () => true, operatorIds: () => new Set([OWNER]), logger: quietLogger });
  const failingOver = (operators) => makeOutreachDraftGuard({ loadCoordinates: async () => { throw new Error('draft set unavailable'); },
    findDraft: async () => null, enabled: () => true, operatorIds: () => new Set(operators), logger: quietLogger });
  async function publicApp() {
    process.env.FRONTEND_ORIGIN = 'https://rorasocial.com';
    const { publicEntryRouter, apiRouter } = await import('../shareArch/shareController.js');
    const a = express(); a.use('/s', publicEntryRouter); a.use('/api/share', apiRouter); return a;
  }
  async function expectHidden() {
    const { resolveShare } = await import('../shareArch/shareService.js');
    await expect(resolveShare({ type: 'verse-post', id: '3460' })).rejects.toMatchObject({ status: 404 });
    const a = await publicApp();
    const api = await request(a).get('/api/share/resolve/verse-post/3460');
    expect(api.status).toBe(404); expect(JSON.stringify(api.body)).not.toMatch(/PUBLIC WORK|Public title|my-liblary|My Library/);
    const card = await request(a).get('/s/verse-post/3460?card=1');
    expect(card.status).toBe(200); expect(card.text).not.toMatch(/PUBLIC WORK|Public title|my-liblary|My Library/);
    // C5-2.04.2: a person always goes to the website's share page (302), which
    // decides; the redirect itself carries nothing about the item.
    const human = await request(a).get('/s/verse-post/3460');
    expect(human.status).toBe(302); expect(human.headers.location).toMatch(/\/s\/verse-post\/3460\//);
    expect(human.text).not.toMatch(/PUBLIC WORK|Public title/);
  }

  test('an excluded Verse: the JSON resolver and the human entry answer 404, the crawler gets only the generic card', async () => {
    h.guard = excluding([{ verse_id: 303 }]);
    await expectHidden();
  });
  test('the draft set cannot be read: the operator-owner fallback hides it on every route too', async () => {
    h.guard = failingOver([OWNER]);
    await expectHidden();
  });
  test('control: the same public post resolves when the guard hides some other Verse or nothing', async () => {
    const { resolveShare } = await import('../shareArch/shareService.js');
    for (const guard of [excluding([{ verse_id: 140 }]), failingOver([999]), inertGuard()]) {
      h.guard = guard;
      expect(JSON.stringify(await resolveShare({ type: 'verse-post', id: '3460' }))).toContain('PUBLIC WORK');
      const card = await request(await publicApp()).get('/s/verse-post/3460?card=1');
      expect(card.status).toBe(200); expect(card.text).toContain('og:title');
    }
  });
});
