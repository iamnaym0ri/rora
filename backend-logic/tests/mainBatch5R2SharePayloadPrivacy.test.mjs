// MAIN-B5 round 2 (C5-2.09 G2; iMac review #423 R4): an untitled, image-only
// public post in a Verse that is anonymous to a visitor, written by the Verse's
// owner, never names the owner anywhere: not in the creator, the slug, the
// canonical URL, og:url, the App Links URLs, or the web link. The real share
// service, card rule and crawler card; the post read and the creator lookup
// are injected (they have their own suites), over in-memory rows.
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, test, vi } from 'vitest';

const MARKER = 'hidden-owner-marker';
const h = vi.hoisted(() => ({ store: null, audience: 'self' }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const post = (id, verseId) => ({ id, user_id: 30, verse_id: String(verseId), verse_type: 'self_verse', verse_subaccount_id: 900, visibility: 'public',
  text_content: null, media: ['https://api.rorasocial.com/media/v1/o/photo'], metadata: {}, post_type: 'post' });
// 2.2.19k S7: the rendered preview's model (persona-only author) is tested in release2219kLinkPreviews; allowed here.
vi.mock('../shareArch/previewModel.js', async () => ({
  ...(await vi.importActual('../shareArch/previewModel.js')),
  previewModelFor: async (type) => ({ type, model: {}, version: 'v1' }),
}));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({
  accessiblePostReference: async (id) => ({ 5001: post(5001, 305), 5002: post(5002, 303) })[Number(id)] || null,
  outreachHiddenVerseIds: async () => new Set(),
  sharedVersePostAccess: async () => new Map(),
  SHARED_POST_ACCESS: { MEMBER: 'member', JOINABLE: 'joinable', LOCKED: 'locked', UNAVAILABLE: 'unavailable' },
}));
vi.mock('../shareArch/shareModel.js', async (importOriginal) => ({ ...(await importOriginal()),
  getVersePostForShare: async (id) => ({ 5001: post(5001, 305), 5002: post(5002, 303) })[Number(id)] || null,
  getCreatorForSubaccount: async () => ({ userId: 30, username: MARKER, displayName: 'Hidden Owner Marker', profilePicture: null,
    verseRouting: { verseId: null, verseSlug: null } }),
  incrementPostShareOpen: async () => {},
}));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => [], isBlocked: async () => false }));
vi.mock('../roraArch/contracts/profileVisibility.js', async (importOriginal) => ({ ...(await importOriginal()),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), 'public'])) }));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set(), containmentFor: async () => ({ contained: false }) }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, hidesVerse: async () => false, exclusion: async () => null },
  verseIdInList: (ids) => `(${ids.join(',')})`,
}));

process.env.FRONTEND_ORIGIN = 'https://rorasocial.com';
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { resolveShare } = await import('../shareArch/shareService.js');
const { publicEntryRouter } = await import('../shareArch/shareController.js');
const app = express(); app.use('/s', publicEntryRouter);
const DISCORD = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';

beforeEach(() => {
  h.store = createMemoryTables({
    verses: [
      { verse_id: 305, owner_user_id: 30, slug: 'wall', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, builder_config: {} },
      { verse_id: 303, owner_user_id: 30, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'public', status: 'active', is_predefined: false, builder_config: {} },
    ],
    profile_verse_publications: [{ verse_id: 305, owner_user_id: 30, audience: 'self', status: 'published' },
      { verse_id: 303, owner_user_id: 30, audience: 'public', status: 'published' }],
    moderation_subject_state: [], verse_recipe_instances: [], verse_engagement_settings: [], friends: [], rora: [{ id: 30, username: 'owner_account', name: 'Owner Account' }], user_profiles: [],
  }, { rpc: { account_content_hidden_v1: async () => false } });
});

test('#423 R4: the anonymous owner is absent from the whole payload, the canonical URL and the crawler card', async () => {
  const payload = await resolveShare({ type: 'verse-post', id: '5001' });
  expect(payload.creator).toMatchObject({ userId: null, username: 'username', anonymous: true });
  expect(payload.canonicalUrl).toBe('https://rorasocial.com/s/verse-post/5001/self-verse-post-5001');
  expect(JSON.stringify(payload)).not.toMatch(/hidden-owner-marker|Hidden Owner Marker|"userId":30/);
  const card = await request(app).get('/s/verse-post/5001/x').set('User-Agent', DISCORD);
  expect(card.status).toBe(200);
  expect(card.text).not.toMatch(/hidden-owner-marker|Hidden Owner Marker/);
  expect(card.text).toContain('<meta property="og:url" content="https://rorasocial.com/s/verse-post/5001/self-verse-post-5001" />');
});

test('the slug never comes from the creator, even where the owner is visible (a link copied inside the audience)', async () => {
  const payload = await resolveShare({ type: 'verse-post', id: '5002' });
  expect(payload.creator).toMatchObject({ userId: 30, username: MARKER }); // the public post's real author, shown
  expect(payload.canonicalUrl).toBe('https://rorasocial.com/s/verse-post/5002/self-verse-post-5002');
  expect(payload.canonicalUrl).not.toContain(MARKER);
});
