// MAIN-B5 §9 (C5-9.2, C5-9.3): a shared Verse post as each viewer may see it —
// member, joinable (public Verse, no seat), locked (invite-only / first
// generation, no seat) or unavailable — through the REAL Verse read rule
// (visiblePostReferences, verseFacts, decideVersePost) over isolated rows.
// Moderation filtering and containment are injected here; they have their own
// suites. Nothing real is read or written.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, held: new Set(), contained: new Set() }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  filterPosts: async (rows) => rows.map((row) => ({ ...row, _moderation: { moderationState: h.held.has(String(row.id)) ? 'quarantined' : 'visible' } })),
  annotatePacketsForFeed: async (packets) => packets,
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set(h.contained) }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getVerseMetadataBatch: async (keys) => keys.filter((key) => key === 'aesthetics').map(() => ({ verseKey: 'aesthetics', displayName: 'Aesthetic', fontClass: 'font-aesthetic' })),
}));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: { filterRows: async (rows) => rows } }));
vi.mock('../roraArch/services/savedContentService.js', () => ({ checkSavedBatch: async () => new Set() }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { refreshSharedPostMessages, sharedVersePostAccess } = await import('../roraArch/services/mainPostAccess.js');
const { getVersePostPacket } = await import('../roraArch/services/contentDeliveryService.js');

const OWNER = 28, MEMBER = 30, STRANGER = 41;
const reader = (recipeKey) => ({ name: recipeKey === 'reader' ? 'My Library' : 'Hidden Circle',
  manifest: { recipe: { key: recipeKey }, runtime: { defaultSurface: 'shelf' }, builderSurface: { showcase: { heroImageUrl: '/media/hero-303.jpg' } }, configAuthority: 'canonical' } });
function seed() {
  h.held = new Set(); h.contained = new Set();
  h.store = createMemoryTables({
    friends: [{ user_id: MEMBER, friend_id: STRANGER }, { user_id: STRANGER, friend_id: MEMBER }],
    rora: [{ id: OWNER, username: 'fixture_owner' }, { id: MEMBER, username: 'fixture_member' }, { id: STRANGER, username: 'fixture_stranger' }],
    user_profiles: [],
    rora_post_likes: [],
    verses: [
      { verse_id: 303, owner_user_id: OWNER, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, compiled_payload: reader('reader'), builder_config: {} },
      { verse_id: 140, owner_user_id: OWNER, slug: 'hidden-circle', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, compiled_payload: reader('channel_hub'), builder_config: {} },
    ],
    verse_sub_accounts: [
      { id: 90, user_id: OWNER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 91, user_id: MEMBER, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 92, user_id: OWNER, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
      { id: 93, user_id: MEMBER, verse_id: 140, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} },
    ],
    verse_memberships: [
      { verse_id: 303, user_id: OWNER, subaccount_id: 90, role: 'owner', status: 'active' },
      { verse_id: 303, user_id: MEMBER, subaccount_id: 91, role: 'member', status: 'active' },
      { verse_id: 140, user_id: OWNER, subaccount_id: 92, role: 'owner', status: 'active' },
      { verse_id: 140, user_id: MEMBER, subaccount_id: 93, role: 'member', status: 'active' },
    ],
    verse_user_settings: [],
    moderation_subject_state: [],
    media_legacy_context_aliases: [],
    rora_posts: [
      { id: 3452, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'followers', post_type: 'post',
        text_content: 'MEMBERS ONLY WORK', metadata: { reader: { kind: 'work', title: 'MEMBERS ONLY TITLE' } }, media: [], created_at: '2026-10-10T00:00:00Z', like_count: 2, comment_count: 1 },
      { id: 3460, user_id: OWNER, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'public', post_type: 'post',
        text_content: 'PUBLIC WORK', metadata: { reader: { kind: 'work', title: 'Public title' } }, media: [], created_at: '2026-10-11T00:00:00Z' },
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

  test('joinable, members-only post: public Verse identity and join/preview only, no post content', async () => {
    const [card] = await refreshSharedPostMessages([shared(3452)], STRANGER);
    expect(card.meta.sharedContent).toEqual({ contentId: '3452', contentType: 'verse_post', source: 'verse', access: 'joinable', readable: false,
      verse: { verseId: 303, slug: 'my-liblary', name: 'My Library', templateKey: 'aesthetic_club', recipeKey: 'reader', isPredefined: false, heroImageUrl: '/media/hero-303.jpg' },
      join: { verseType: 'aesthetic_club', verseId: 303 }, previewPath: '/main/my-liblary/preview' });
    expect(JSON.stringify(card)).not.toMatch(/MEMBERS ONLY|STORED SNAPSHOT/);
  });

  test('joinable, public post: the post itself plus the join prompt data', async () => {
    const [card] = await refreshSharedPostMessages([shared(3460)], STRANGER);
    expect(card.meta.sharedContent).toMatchObject({ access: 'joinable', readable: true, contentId: '3460', text: 'PUBLIC WORK',
      join: { verseType: 'aesthetic_club', verseId: 303 }, previewPath: '/main/my-liblary/preview' });
  });

  test('locked: an invite-only Verse post to a non-member carries nothing but the lock', async () => {
    const [card] = await refreshSharedPostMessages([shared(1400)], STRANGER);
    expect(card.meta).toEqual({ type: 'shared_content', sharedContent: { contentType: 'verse_post', source: 'verse', access: 'locked', lockReason: 'invite_only' } });
    expect(card.body).toBe('Shared a post with you.');
    expect(JSON.stringify(card)).not.toMatch(/1400|140\b|hidden-circle|Hidden Circle|INVITE_ONLY|INVITE ONLY|STORED/);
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
    expect(JSON.stringify(response.body.packet)).toContain('/rora/main/feed/posts/3452/like');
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

  test('locked and unavailable carry nothing else; bad ids are refused', async () => {
    expect((await request(app(STRANGER)).get('/feed/posts/1400/packet')).body).toEqual({ access: 'locked', lockReason: 'invite_only' });
    const gone = await request(app(MEMBER)).get('/feed/posts/9999/packet');
    expect(gone.status).toBe(404); expect(gone.body).toMatchObject({ code: 'post_unavailable', access: 'unavailable' });
    expect((await request(app(MEMBER)).get('/feed/posts/12abc/packet')).status).toBe(400);
  });
});
