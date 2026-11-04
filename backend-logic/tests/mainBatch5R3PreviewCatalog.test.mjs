// MAIN-B5 round 3, android contract request #513 (B5-3.04.2, B5-3.04.1, E1):
// every Verse can be previewed by a signed-in viewer. Through the REAL
// GET /verses/preview/:slug handler, the real access contract, the real Verse
// card (C5-2.05) and join-state (C5-3.04) code over isolated rows.
// Diagnosis (production, read-only, 2026-10-20): /verses/preview/anime
// resolved Verse 3 (invite_only, first generation, Rora's own) and the access
// contract denied the non-member, so the handler answered 404.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../verseArch/designStudio/designStudioService.js', () => ({ designStudioService: {} }));
vi.mock('../verseArch/controlPlane/supportPolicyStore.js', () => ({ loadSupportPolicy: async () => ({}) }));
vi.mock('../verseSupportArch/verseContainmentGate.js', async (importOriginal) => ({ ...(await importOriginal()),
  refuseIfContained: async () => false, containmentFor: async () => ({ state: 'normal', contained: false }), containedVerseIds: async () => new Set() }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: {
  hidesVerse: async () => false, filterRows: async (rows) => rows, exclusion: async () => ({ ids: new Set(), slugs: new Set() }) } }));
const META = {
  aesthetics: { verseKey: 'aesthetics', displayName: 'Aesthetic Verse', description: 'Visual aesthetics', status: 'beta', fontClass: 'verse-font-aesthetics', heroImageUrl: '/media/rora/aesthetics-hero.jpg' },
  tech: { verseKey: 'tech', displayName: 'Tech Verse', description: 'Technology discussions, projects, and knowledge sharing', status: 'coming_soon', fontClass: 'verse-font-tech', heroImageUrl: '/media/rora/tech-hero.jpg' },
  anime: { verseKey: 'anime', displayName: 'Anime Verse', description: 'Anime community, watchlists, and fan content', status: 'coming_soon', fontClass: 'verse-font-anime', heroImageUrl: '/media/rora/anime-hero.jpg' },
  car: { verseKey: 'car', displayName: 'Car Verse', description: 'Automotive culture, builds, and community', status: 'coming_soon', fontClass: 'verse-font-car', heroImageUrl: '/media/rora/car-hero.jpg' },
};
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', async (importOriginal) => ({ ...(await importOriginal()),
  getVerseMetadata: async (key) => META[key] || null,
  getAllVerseMetadata: async () => new Map(Object.entries(META)),
  getVerseMetadataBatch: async (keys) => keys.map((key) => META[key]).filter(Boolean) }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { getVersePreview } = await import('../verseArch/verseService.js');
const { getMyJoinRequest } = await import('../roraArch/services/verseJoinRequestService.js');

const OWNER = 28, TECH_MEMBER = 30, STRANGER = 52, BLOCKED = 63;
const predefined = (verse_id, slug, visibility) => ({ verse_id, slug, template_key: slug, visibility, status: 'active', is_predefined: true, owner_user_id: null,
  compiled_payload: { name: `${slug} verse` }, builder_config: {} });
function seed() {
  h.store = createMemoryTables({
    rora: [OWNER, TECH_MEMBER, STRANGER, BLOCKED].map((id) => ({ id, username: `fixture_${id}`, name: `Fixture ${id}` })),
    user_profiles: [], rora_main_settings: [], friends: [], profile_verse_publications: [], verse_engagement_settings: [],
    verses: [
      predefined(1, 'aesthetics', 'public'), predefined(2, 'tech', 'invite_only'), predefined(3, 'anime', 'invite_only'), predefined(4, 'car', 'invite_only'),
      { verse_id: 404, slug: 'my-liblary', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, owner_user_id: OWNER,
        compiled_payload: { name: 'MY LIBLARY', manifest: { recipe: { key: 'reader' }, configAuthority: 'canonical',
          builderSurface: { name: 'MY LIBLARY', description: 'An empty archive', tagline: 'A still room', showcase: { description: 'An empty archive for papers' } } } } },
      { verse_id: 11, slug: 'phase8-intimate-1775434347968', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active', is_predefined: false, owner_user_id: OWNER,
        compiled_payload: { name: 'Phase 8 Intimate' }, builder_config: { name: 'Phase 8 Intimate' } },
    ],
    verse_recipe_instances: [{ verse_id: 404, recipe_key: 'reader', status: 'active' }],
    verse_memberships: [],
    // Account 28's case: a legacy Tech persona (no membership row needed).
    verse_sub_accounts: [{ id: 501, user_id: TECH_MEMBER, verse_id: 2, versetype: 'tech', deactivated_at: null, purged_at: null, acc_settings: {}, profiledata: {} }],
    user_blocks: [{ id: 1, user_id: OWNER, blocked_user_id: BLOCKED, kind: 'block' }],
    verse_join_requests: [], verse_invites: [], verse_platform_containment: [],
  }, { rpc: {
    // The SQL aggregate returns a row (including real zeroes) for each existing
    // requested Verse. An empty snapshot means unavailable, not zero counts.
    get_profile_verse_engagement_counts: async ({ p_verse_ids: ids }, tables) =>
      tables.verses.filter((verse) => ids.includes(verse.verse_id)).map(({ verse_id }) => ({
        verse_id, like_count: 0, comment_count: 0, share_count: 0, viewer_liked: false,
        member_count: tables.verse_memberships.filter((row) => row.verse_id === verse_id && row.status === 'active').length,
      })),
    account_content_hidden_v1: async () => false,
  } });
}
beforeEach(seed);

const app = express();
app.use((req, _res, next) => {
  const id = Number(req.get('x-user'));
  if (id > 0) { req.user = { id, username: `fixture_${id}` }; req.session = { user: req.user }; }
  next();
});
app.get('/verses/preview/:slug', getVersePreview);
app.get('/verses/:verseId/join-request', getMyJoinRequest);
const preview = (slug, viewer) => {
  const r = request(app).get(`/verses/preview/${slug}`);
  return viewer ? r.set('x-user', String(viewer)) : r;
};

describe('C5-3.04.2: Rora\'s unfinished Verses (Tech, Anime, Car) can be previewed', () => {
  test.each([['anime', 3, 'Anime Verse'], ['tech', 2, 'Tech Verse'], ['car', 4, 'Car Verse']])('%s for a non-member: its id, identity and "in_development", nothing more', async (slug, id, name) => {
    const response = await preview(slug, STRANGER);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ access: 'catalog',
      verse: { verse_id: id, slug, name, is_predefined: true, template_key: slug },
      identity: { name, fontClass: `verse-font-${slug}`, descriptionState: 'present' },
      showcase: { title: name, description: META[slug].description, stats: [] },
      viewer: { authenticated: true, isMember: false, joinState: 'in_development', inDevelopment: true, cta: 'invite_required' } });
    // No full-preview fields: no counts, rooms, activity or owner tools.
    expect(response.body.stats).toBeUndefined();
    expect(response.body.anonymousAuthor).toBeUndefined();
    expect(response.headers['cache-control']).toBe('private, no-store');
  });
  test('a Tech member (account 28\'s case) keeps the FULL preview, and the join state says member + in development (greyed Enter)', async () => {
    const response = await preview('tech', TECH_MEMBER);
    expect(response.status).toBe(200);
    expect(response.body.access).toBeUndefined();
    expect(response.body.viewer).toMatchObject({ isMember: true });
    const join = await request(app).get('/verses/2/join-request').set('x-user', String(TECH_MEMBER));
    expect(join.body).toMatchObject({ joinState: 'member', inDevelopment: true, request: null });
  });
  test('Aesthetic stays public and complete: the full preview, Join for a non-member', async () => {
    const response = await preview('aesthetics', STRANGER);
    expect(response.status).toBe(200);
    expect(response.body.access).toBeUndefined();
    const join = await request(app).get('/verses/1/join-request').set('x-user', String(STRANGER));
    expect(join.body).toMatchObject({ joinState: 'joinable', inDevelopment: false });
  });
});

describe('C5-3.04.2: invite-only and first-generation previews for non-members are the card only', () => {
  test('an invite-only Verse: its card and "requestable" (Request to join), never its contents', async () => {
    const response = await preview('my-liblary', STRANGER);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ access: 'catalog', verse: { verse_id: 404, name: 'MY LIBLARY', visibility: 'invite_only' },
      showcase: { description: 'An empty archive for papers', stats: [] }, viewer: { joinState: 'requestable', isMember: false } });
    expect(JSON.stringify(response.body)).not.toMatch(/routes|manifest|rooms|memberCount|roomCount/);
  });
  test('a first-generation Verse: its card and "locked"', async () => {
    const response = await preview('phase8-intimate-1775434347968', STRANGER);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ access: 'catalog', verse: { verse_id: 11 }, viewer: { joinState: 'locked' } });
  });
  test('boundaries unchanged: signed out, blocked by the owner, or unknown, the answer is still 404', async () => {
    expect((await preview('anime')).status).toBe(404);
    expect((await preview('my-liblary')).status).toBe(404);
    expect((await preview('my-liblary', BLOCKED)).status).toBe(404);
    expect((await preview('no-such-verse', STRANGER)).status).toBe(404);
  });
});
