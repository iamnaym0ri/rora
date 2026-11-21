// REFINEMENT List 01 S3: the join overlay's Verse (the joinable answer of GET /feed/posts/:postId/packet and of a DM
// card) carries the Verse's hero for every recipe that has one, public self-joinable Verses only, and the identity
// NativeVerseTitle needs to set the name in the Verse's own font. The REAL read rule over isolated in-memory rows,
// as mainBatch5ShareAccess; nothing real is read or written.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, guard: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../moderationArch/moderationHooks.js', () => ({
  filterPosts: async (rows) => rows.map((row) => ({ ...row, _moderation: { moderationState: 'visible' } })),
  annotatePacketsForFeed: async (packets) => packets,
  filterMainMessages: async (messages) => messages.map((message) => ({ ...message, _moderation: { viewerVisibility: 'full' } })),
}));
vi.mock('../verseSupportArch/verseContainmentGate.js', () => ({ containedVerseIds: async () => new Set(), containmentFor: async () => ({ contained: false }) }));
// Rora's own Aesthetic Verse: its picture and title font come from the registry.
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({
  getVerseMetadataBatch: async (keys) => keys.filter((key) => key === 'aesthetics').map(() => ({ verseKey: 'aesthetics', displayName: 'Aesthetic',
    fontClass: 'font-aesthetic', heroImageUrl: '/verse-assets/aesthetics-hero.jpg', description: 'Rora fixture description' })),
}));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: {
  exclusion: (...a) => h.guard.exclusion(...a), filterRows: (...a) => h.guard.filterRows(...a), hidesVerse: (...a) => h.guard.hidesVerse(...a),
} }));
vi.mock('../roraArch/services/savedContentService.js', () => ({ checkSavedBatch: async () => new Set() }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { makeOutreachDraftGuard } = await import('../verseArch/outreach/outreachDraftGuard.js');
const quiet = { error() {}, warn() {}, info() {} };
const { refreshSharedPostMessages } = await import('../roraArch/services/mainPostAccess.js');
const { getVersePostPacket } = await import('../roraArch/services/contentDeliveryService.js');

const OWNER = 28, STRANGER = 41;
const FONT = '"Fixture Display", Georgia, serif';
// A canonical Reader Verse: builder_config is frozen, so its picture lives in the compiled hero UI only.
const readerPayload = { name: 'Fixture Reader', routes: { feed: { features: [{ props: { ui: { heroImageUrl: '/media/reader-hero.jpg' } } }] } },
  manifest: { recipe: { key: 'reader' }, runtime: { defaultSurface: 'shelf', designTokens: { fontDisplay: FONT } },
    builderSurface: { name: 'Fixture Reader', showcase: { tagline: 'no picture here' } }, configAuthority: 'canonical' } };
// A generated Aesthetic Verse keeps its picture as an image hero (aesthetic_club's required `hero`).
const aestheticPayload = { name: 'Fixture Aesthetic', manifest: { recipe: { key: 'aesthetics' }, runtime: { defaultSurface: 'feed' } } };
const plain = (name, recipe) => ({ name, manifest: { recipe: { key: recipe }, runtime: { defaultSurface: 'feed' },
  builderSurface: { showcase: { heroImageUrl: `/media/${recipe}-hero.jpg` } }, configAuthority: 'canonical' } });

function seed() {
  h.guard = makeOutreachDraftGuard({ loadCoordinates: async () => [], findDraft: async () => null, enabled: () => false, operatorIds: () => new Set(), logger: quiet });
  const verse = (verse_id, extra) => ({ verse_id, owner_user_id: OWNER, template_key: 'aesthetic_club', status: 'active', is_predefined: false, builder_config: {}, ...extra });
  const seat = (id, verse_id, versetype = 'aesthetic_club', user_id = OWNER) => ({ id, user_id, verse_id, versetype, deactivated_at: null, purged_at: null, acc_settings: {} });
  const post = (id, verse_id, subaccount, verse_type = 'self_verse') => ({ id, user_id: OWNER, verse_id: String(verse_id), verse_type, verse_subaccount_id: subaccount,
    visibility: 'public', post_type: 'post', text_content: `FIXTURE ${id}`, metadata: {}, media: [], created_at: '2026-11-21T00:00:00Z' });
  h.store = createMemoryTables({
    friends: [], user_profiles: [], rora_post_likes: [], verse_user_settings: [], moderation_subject_state: [], media_legacy_context_aliases: [],
    rora: [{ id: OWNER, username: 'fixture_owner' }, { id: STRANGER, username: 'fixture_stranger' }],
    verses: [
      verse(301, { slug: 'fixture-reader', visibility: 'public', compiled_payload: readerPayload }),
      verse(302, { slug: 'fixture-aesthetic', visibility: 'public', compiled_payload: aestheticPayload,
        builder_config: { name: 'Fixture Aesthetic', hero: { type: 'image', value: '/media/aesthetic-hero.jpg' } } }),
      verse(1, { slug: 'aesthetics', template_key: 'aesthetics', is_predefined: true, owner_user_id: null, visibility: 'public',
        compiled_payload: { manifest: { runtime: { defaultSurface: 'feed' } } } }),
      verse(140, { slug: 'fixture-invite', visibility: 'invite_only', compiled_payload: plain('Fixture Invite', 'showcase_wall') }),
      verse(150, { slug: 'fixture-private', visibility: 'private', compiled_payload: plain('Fixture Private', 'reader') }),
    ],
    verse_sub_accounts: [seat(90, 301), seat(91, 302), seat(92, 140), seat(93, 150), seat(94, 1, 'aesthetics')],
    verse_memberships: [
      { verse_id: 301, user_id: OWNER, subaccount_id: 90, role: 'owner', status: 'active' },
      { verse_id: 302, user_id: OWNER, subaccount_id: 91, role: 'owner', status: 'active' },
      { verse_id: 140, user_id: OWNER, subaccount_id: 92, role: 'owner', status: 'active' },
      { verse_id: 150, user_id: OWNER, subaccount_id: 93, role: 'owner', status: 'active' },
    ],
    rora_posts: [post(3010, 301, 90), post(3020, 302, 91), post(3001, 1, 94, 'aesthetics'), post(1400, 140, 92), post(1500, 150, 93)],
  }, { rpc: { account_content_hidden_v1: async () => false, account_is_hidden: async () => false } });
}
beforeEach(seed);

const app = (viewer) => { const a = express(); a.use((req, _res, next) => { req.session = { user: { id: viewer } }; next(); });
  a.get('/feed/posts/:postId/packet', getVersePostPacket); return a; };
const packet = async (postId) => (await request(app(STRANGER)).get(`/feed/posts/${postId}/packet`)).body;
const shared = (contentId) => ({ id: 700 + Number(contentId) % 100, body: 'Shared a post with you.', attachments: [],
  meta: { type: 'shared_content', sharedContent: { contentId: String(contentId), contentType: 'verse_post', source: 'verse' } } });

describe('List 01 S3: the join overlay Verse', () => {
  test('a public Reader post: the compiled hero, and the Verse\'s own display font', async () => {
    const body = await packet(3010);
    expect(body.access).toBe('joinable');
    expect(body.verse).toMatchObject({ verseId: 301, slug: 'fixture-reader', name: 'Fixture Reader', recipeKey: 'reader' });
    expect(body.verse.heroImageUrl).toBeTruthy();
    expect(body.verse.heroImageUrl).toContain('reader-hero.jpg');
    expect(body.verse.identity).toMatchObject({ name: 'Fixture Reader', fontClass: null, nativeFontFamily: FONT });
    expect(Object.hasOwn(body.verse.identity, 'descriptionState')).toBe(true);
  });

  test('a public Aesthetic post (a generated Aesthetic Verse): its image hero', async () => {
    const body = await packet(3020);
    expect(body.access).toBe('joinable');
    expect(body.verse.heroImageUrl).toContain('aesthetic-hero.jpg');
    expect(body.verse.identity).toMatchObject({ name: 'Fixture Aesthetic' });
  });

  test('a public post in Rora\'s own Aesthetic Verse: its art and its title font class', async () => {
    const body = await packet(3001);
    expect(body.access).toBe('joinable');
    expect(body.verse.heroImageUrl).toContain('aesthetics-hero.jpg');
    expect(body.verse.identity).toMatchObject({ name: 'Aesthetic', fontClass: 'font-aesthetic', nativeFontFamily: null });
  });

  test.each([[1400, 140, 'invite-only'], [1500, 150, 'private']])('post %s (%s Verse, %s): no picture and no description, the name\'s font still there', async (postId, verseId) => {
    const [card] = await refreshSharedPostMessages([shared(postId)], STRANGER);
    const content = card.meta.sharedContent;
    expect(content.access).toBe('joinable');
    expect(content.verse).toMatchObject({ verseId, heroImageUrl: null });
    expect(content.verse.identity).toMatchObject({ description: null, descriptionState: 'withheld' });
    expect(content.verse.identity.name).toBeTruthy();
    expect(JSON.stringify(content)).not.toMatch(/-hero\.jpg/);
  });

  test('the DM card carries the same Verse as the packet, and never the owner id', async () => {
    const [card] = await refreshSharedPostMessages([shared(3010)], STRANGER);
    expect(card.meta.sharedContent.verse.heroImageUrl).toContain('reader-hero.jpg');
    expect(card.meta.sharedContent.verse).not.toHaveProperty('ownerUserId');
    expect(JSON.stringify(card.meta.sharedContent.verse)).not.toContain('owner_user_id');
  });
});
