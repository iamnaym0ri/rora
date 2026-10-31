// MAIN-B5 C5-10.3 and C5-5.2 over isolated rows, with the real projection,
// search, messaging-policy and saved-content code:
//   • a shared profile card is built per reader (open/closed profile, hidden,
//     blocked);
//   • "Share profile within Rora" search finds any user by username and says
//     who can receive (their messaging policy);
//   • saving a Verse post by its Joined-feed identity (`<verse_type>_post`)
//     proves access, and a saved list filters what the reader cannot read.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../moderationArch/moderationHooks.js', async () => ({
  ...(await vi.importActual('../moderationArch/moderationHooks.js')),
  filterPosts: async (rows) => rows.map((row) => ({ ...row, _moderation: { moderationState: 'visible' } })),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set() }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { refreshSharedPostMessages } = await import('../roraArch/services/mainPostAccess.js');
const { searchProfileShareRecipients } = await import('../roraArch/services/profileShareRecipientsService.js');
const saved = await import('../roraArch/services/savedContentService.js');

const VIEWER = 30, OPEN = 28, CLOSED = 41, HIDDEN = 42, BLOCKER = 43;
const hidden = new Set([HIDDEN]);
// PS-SAFE-API-014: adult accounts (an account without a birthday is in minor mode).
const ADULT = '1990-01-01';
function seed() {
  h.store = createMemoryTables({
    rora: [{ id: VIEWER, birth_date: ADULT, username: 'fixture_viewer' }, { id: OPEN, birth_date: ADULT, username: 'fixture_open', name: 'Open Person' },
      { id: CLOSED, birth_date: ADULT, username: 'fixture_closed', name: 'Closed Person' }, { id: HIDDEN, birth_date: ADULT, username: 'fixture_hidden' }, { id: BLOCKER, birth_date: ADULT, username: 'fixture_blocker' }],
    user_profiles: [{ user_id: OPEN, profile_picture: '/media/o/open-pfp', banner_picture: '/media/o/open-banner', privacy_settings: {} },
      { user_id: CLOSED, profile_picture: '/media/o/closed-pfp', banner_picture: '/media/o/closed-banner', privacy_settings: {} }],
    rora_main_settings: [
      { user_id: CLOSED, settings: { privacy: { profileVisibility: 'private', directMessagePolicy: 'everyone' } } },
      { user_id: OPEN, settings: { privacy: { directMessagePolicy: 'friends' } } },
    ],
    friends: [], user_blocks: [{ user_id: BLOCKER, blocked_user_id: VIEWER, kind: 'block' }], account_deactivation_requests: [],
    verses: [{ verse_id: 303, owner_user_id: OPEN, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, compiled_payload: {} }],
    verse_sub_accounts: [{ id: 90, user_id: OPEN, verse_id: 303, versetype: 'aesthetic_club', deactivated_at: null, purged_at: null, acc_settings: {} }],
    verse_memberships: [{ verse_id: 303, user_id: OPEN, subaccount_id: 90, role: 'owner', status: 'active' }],
    verse_user_settings: [], moderation_subject_state: [], media_legacy_context_aliases: [],
    rora_posts: [{ id: 3452, user_id: OPEN, verse_id: '303', verse_type: 'self_verse', verse_subaccount_id: 90, visibility: 'followers', post_type: 'post', metadata: {}, media: [] }],
    saved_content: [],
  }, { rpc: { account_content_hidden_v1: async ({ p_user_id: id }) => hidden.has(Number(id)), account_is_hidden: async () => false } });
}
beforeEach(seed);
const card = (profileUserId) => ({ id: 900 + profileUserId, body: 'Shared a profile with you.', attachments: [],
  meta: { type: 'shared_content', sharedContent: { contentId: String(profileUserId), contentType: 'profile', profileUserId } } });

describe('C5-10.3 shared profile cards', () => {
  test('an open profile: name, picture, banner and a profile path', async () => {
    const [result] = await refreshSharedPostMessages([card(OPEN)], VIEWER);
    expect(result.meta.sharedContent).toEqual({ contentId: '28', contentType: 'profile', profileUserId: 28, username: 'fixture_open',
      displayName: 'Open Person', profilePicture: '/media/o/open-pfp', bannerPicture: '/media/o/open-banner', canOpenProfile: true,
      profilePath: '/profile/fixture_open' });
  });
  test('a private profile the reader may not open: no banner, canOpenProfile false', async () => {
    const [result] = await refreshSharedPostMessages([card(CLOSED)], VIEWER);
    expect(result.meta.sharedContent).toMatchObject({ canOpenProfile: false, bannerPicture: null, username: 'fixture_closed' });
  });
  test('hidden, blocked or missing accounts are unavailable and carry nothing else', async () => {
    for (const id of [HIDDEN, BLOCKER, 999]) {
      const [result] = await refreshSharedPostMessages([card(id)], VIEWER);
      expect(result.meta.sharedContent).toEqual({ contentId: String(id), contentType: 'profile', unavailable: true, access: 'unavailable' });
      expect(result.body).toBe('Shared content is unavailable.');
    }
  });
});

describe('C5-10.3 recipient search', () => {
  const app = express(); app.use((req, _res, next) => { req.session = { user: { id: VIEWER } }; next(); });
  app.get('/share/profile/recipients', searchProfileShareRecipients);

  test('finds people by username, never the viewer, hidden or blocking accounts, and says who can receive', async () => {
    const response = await request(app).get('/share/profile/recipients?q=fixture');
    expect(response.status).toBe(200);
    const byName = Object.fromEntries(response.body.users.map((user) => [user.username, user]));
    expect(Object.keys(byName).sort()).toEqual(['fixture_closed', 'fixture_open']);
    expect(byName.fixture_closed).toMatchObject({ userId: CLOSED, canSend: true, isFriend: false });
    expect(byName.fixture_open).toMatchObject({ userId: OPEN, canSend: false, unavailableReason: 'messaging_policy' });
    expect(response.headers['cache-control']).toBe('private, no-store');
  });
  test('an empty or invalid query returns nobody', async () => {
    expect((await request(app).get('/share/profile/recipients?q=%25%25')).body).toEqual({ query: '', users: [] });
  });
});

describe('C5-5.2 saving a Verse post by its Joined-feed identity', () => {
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.session = { user: { id: Number(req.get('x-user') || VIEWER) } }; next(); });
  app.post('/saved/toggle', saved.toggleSave);

  test('a viewer who cannot read the post cannot save it as self_verse_post; its author can', async () => {
    const refused = await request(app).post('/saved/toggle').send({ contentId: '3452', contentType: 'self_verse_post', titleSnapshot: 'FORGED' });
    expect(refused.status).toBe(404);
    expect(h.store.tables.saved_content).toHaveLength(0);
    const ok = await request(app).post('/saved/toggle').set('x-user', String(OPEN)).send({ contentId: '3452', contentType: 'self_verse_post' });
    expect(ok.body).toEqual({ saved: true });
  });
  test('a saved row the reader can no longer read is not listed', async () => {
    h.store.tables.saved_content.push({ id: 1, user_id: VIEWER, content_id: '3452', content_type: 'aesthetics_post', title_snapshot: 'FORGED',
      saved_at: '2026-10-18T00:00:00Z' });
    const page = await saved.getSavedContentForProfile(VIEWER, { viewerUserId: VIEWER });
    expect(page.items).toHaveLength(0);
  });
});
