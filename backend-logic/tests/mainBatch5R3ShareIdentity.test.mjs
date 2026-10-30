// MAIN-B5 round 3, server side of B5-3.06.2 / 06.3 (profile share to anyone
// whose own message settings allow it; at most 10 recipients per send) and of
// B5-3.01.5 / 03.1 (each card's own description, display name and native font).
// Real search, messaging-policy, schema and card-identity code over isolated
// rows; nothing real is read or sent.
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { searchProfileShareRecipients } = await import('../roraArch/services/profileShareRecipientsService.js');
const { shareContentSchema } = await import('../roraArch/schemas/shareContentSchema.js');
const { cardIdentity } = await import('../roraArch/services/verseEngagementService.js');
const { normalizeSelfVerseCandidate } = await import('../roraArch/contracts/recommendationCandidateV2.js');

const VIEWER = 30;
// Recipients by their own message setting and whether they are the viewer's friend.
const OPEN_STRANGER = 51, FRIENDS_ONLY_STRANGER = 52, FRIENDS_ONLY_FRIEND = 53, NOBODY_FRIEND = 54, UNSET_STRANGER = 55;
// PS-SAFE-API-014: adult accounts (an account without a birthday is in minor mode).
const ADULT = '1990-01-01';
function seed() {
  h.store = createMemoryTables({
    rora: [{ id: VIEWER, birth_date: ADULT, username: 'fixture_viewer' },
      { id: OPEN_STRANGER, birth_date: ADULT, username: 'fixture_r3_open' }, { id: FRIENDS_ONLY_STRANGER, birth_date: ADULT, username: 'fixture_r3_friendsonly' },
      { id: FRIENDS_ONLY_FRIEND, birth_date: ADULT, username: 'fixture_r3_friend' }, { id: NOBODY_FRIEND, birth_date: ADULT, username: 'fixture_r3_nobody' },
      { id: UNSET_STRANGER, birth_date: ADULT, username: 'fixture_r3_unset' }],
    user_profiles: [],
    rora_main_settings: [
      { user_id: OPEN_STRANGER, settings: { privacy: { directMessagePolicy: 'everyone' } } },
      { user_id: FRIENDS_ONLY_STRANGER, settings: { privacy: { directMessagePolicy: 'friends' } } },
      { user_id: FRIENDS_ONLY_FRIEND, settings: { privacy: { directMessagePolicy: 'friends' } } },
      { user_id: NOBODY_FRIEND, settings: { privacy: { directMessagePolicy: 'none' } } },
      { user_id: UNSET_STRANGER, settings: {} },
    ],
    friends: [FRIENDS_ONLY_FRIEND, NOBODY_FRIEND].flatMap((id) => [{ user_id: VIEWER, friend_id: id }, { user_id: id, friend_id: VIEWER }]),
    user_blocks: [], account_deactivation_requests: [],
  }, { rpc: { account_content_hidden_v1: async () => false } });
}
beforeEach(seed);

describe('B5-3.06.2 profile share reaches anyone whose own settings allow it', () => {
  const app = express(); app.use((req, _res, next) => { req.session = { user: { id: VIEWER } }; next(); });
  app.get('/share/profile/recipients', searchProfileShareRecipients);

  test('a non-friend who accepts everyone can be selected; a refusing setting greys the row with its reason', async () => {
    const response = await request(app).get('/share/profile/recipients?q=fixture_r3');
    expect(response.status).toBe(200);
    const by = Object.fromEntries(response.body.users.map((user) => [user.userId, user]));
    expect(by[OPEN_STRANGER]).toMatchObject({ canSend: true, isFriend: false });
    expect(by[OPEN_STRANGER].unavailableReason).toBeUndefined();
    expect(by[FRIENDS_ONLY_FRIEND]).toMatchObject({ canSend: true, isFriend: true });
    expect(by[FRIENDS_ONLY_STRANGER]).toMatchObject({ canSend: false, isFriend: false, unavailableReason: 'messaging_policy' });
    expect(by[NOBODY_FRIEND]).toMatchObject({ canSend: false, isFriend: true, unavailableReason: 'messaging_policy' });
    // No stored setting is not an adult default (privacy repair A01-A10): friends only.
    expect(by[UNSET_STRANGER]).toMatchObject({ canSend: false, unavailableReason: 'messaging_policy' });
  });
});

describe('B5-3.06.3 at most 10 recipients per send: no send path takes several at once', () => {
  const base = { contentId: '28', contentType: 'profile' };
  test('a share names exactly one person or one conversation', () => {
    expect(shareContentSchema.safeParse({ ...base, friendId: 51 }).success).toBe(true);
    expect(shareContentSchema.safeParse({ ...base, threadId: '90' }).success).toBe(true);
    expect(shareContentSchema.safeParse({ ...base, friendId: 51, threadId: '90' }).success).toBe(false);
    expect(shareContentSchema.safeParse(base).success).toBe(false);
  });
  test('a list of recipients is refused outright (strict schema), so 11 can never go in one request', () => {
    const eleven = Array.from({ length: 11 }, (_, i) => 100 + i);
    expect(shareContentSchema.safeParse({ ...base, friendIds: eleven }).success).toBe(false);
    expect(shareContentSchema.safeParse({ ...base, friendId: eleven }).success).toBe(false);
    expect(shareContentSchema.safeParse({ ...base, recipients: eleven.slice(0, 2) }).success).toBe(false);
  });
});

describe('B5-3.01.5 / 03.1 card identity: own description, display name, native font', () => {
  const metadata = new Map([
    ['aesthetics', { displayName: 'Aesthetic Verse', description: 'Visual aesthetics, style curation, and creative expression', fontClass: 'verse-font-aesthetics' }],
    ['tech', { displayName: 'Tech Verse', description: 'Technology discussions, projects, and knowledge sharing', fontClass: 'default' }],
  ]);
  const canonical = (surface, extra = {}) => ({ verse_id: 303, slug: 'my-liblary', visibility: 'public', is_predefined: false,
    compiled_payload: { name: 'MY LIBLARY', manifest: { configAuthority: 'canonical', builderSurface: surface } },
    builder_config: { description: 'stale frozen copy' }, ...extra });
  const card = (verse, viewer = {}) => ({ verse, isRora: verse.is_predefined === true && verse.owner_user_id == null, isOwner: false, activeMember: false, ...viewer });

  test('a Verse\'s own description, exactly, from its authoritative surface; display name, never the slug', () => {
    const id = cardIdentity(card(canonical({ description: '  An empty archive for gathering papers  ', tagline: 'A still room' })), metadata);
    expect(id).toEqual({ name: 'MY LIBLARY', description: 'An empty archive for gathering papers', descriptionState: 'present', fontClass: null, nativeFontFamily: null });
  });
  test('the same rule as the preview\'s verse info: the showcase description first, then the surface one (#485 audit)', () => {
    const id = cardIdentity(card(canonical({ description: 'Still-life photographs made over four years',
      showcase: { description: 'Photographs of ordinary objects' } })), metadata);
    expect(id).toMatchObject({ description: 'Photographs of ordinary objects', descriptionState: 'present' });
  });
  test('no description is null with state "none" (the client shows "No description yet"), never a placeholder', () => {
    const id = cardIdentity(card(canonical({ tagline: 'Yesss' })), metadata);
    expect(id).toMatchObject({ description: null, descriptionState: 'none' });
  });
  test('the native title font is the Verse\'s compiled display font', () => {
    const verse = canonical({ description: 'x' }, { designFontDisplay: '"Source Serif Pro", Georgia, serif' });
    expect(cardIdentity(card(verse), metadata).nativeFontFamily).toBe('"Source Serif Pro", Georgia, serif');
  });
  test('Rora\'s own Verses carry their built-in description, registry name and font class', () => {
    const aesthetic = { verse_id: 1, slug: 'aesthetics', template_key: 'aesthetics', visibility: 'public', is_predefined: true, owner_user_id: null, compiled_payload: { name: 'Aesthetics Verse' } };
    expect(cardIdentity(card(aesthetic), metadata)).toEqual({ name: 'Aesthetic Verse', description: 'Visual aesthetics, style curation, and creative expression',
      descriptionState: 'present', fontClass: 'verse-font-aesthetics', nativeFontFamily: null });
    const tech = { verse_id: 2, slug: 'tech', template_key: 'tech', visibility: 'invite_only', is_predefined: true, owner_user_id: null, compiled_payload: { name: 'Tech Verse' } };
    expect(cardIdentity(card(tech), metadata)).toMatchObject({ name: 'Tech Verse', fontClass: null, descriptionState: 'present' });
  });
  test('a catalog-only listing withholds its description from non-members (2026-10-17), not from members', () => {
    const unlisted = canonical({ description: 'Essays and working notes' }, { verse_id: 219, visibility: 'unlisted' });
    expect(cardIdentity(card(unlisted), metadata)).toMatchObject({ description: null, descriptionState: 'withheld' });
    expect(cardIdentity(card(unlisted, { activeMember: true }), metadata)).toMatchObject({ description: 'Essays and working notes', descriptionState: 'present' });
  });
  test('recommended cards read the same authoritative description, with no server placeholder', () => {
    const row = { verse_id: 183, slug: 'myarchive', template_key: 'aesthetic_club', visibility: 'invite_only', status: 'active',
      builder_config: { description: 'archival' }, compiled_payload: { name: 'MyArchive', manifest: { configAuthority: 'canonical',
        recipe: { key: 'reader' }, runtime: {}, builderSurface: { description: 'archival', tagline: 'Super Archive' } } } };
    expect(normalizeSelfVerseCandidate(row)).toMatchObject({ title: 'MyArchive', description: 'archival', tagline: 'Super Archive' });
    const bare = { ...row, builder_config: {}, compiled_payload: { ...row.compiled_payload, manifest: { ...row.compiled_payload.manifest, builderSurface: {} } } };
    expect(normalizeSelfVerseCandidate(bare).description).toBe('');
  });
});

describe('U11 in notifications: verse_identity on every Verse event the reader can see as a card', async () => {
  const { projectVerseNotifications } = await import('../roraArch/services/inboxVerseAccess.js');
  const card = { verseId: 404, isRora: false, anonymous: false, commentAccess: 'read_write', ownerUserId: 28,
    identity: { name: 'MY LIBLARY', description: 'not for notifications', descriptionState: 'present', fontClass: null, nativeFontFamily: 'Fraunces, serif' } };
  const load = async (ids) => new Map(ids.filter((id) => id === 404).map((id) => [id, card]));
  test('verse and verse_post events gain the name and font; an unseen Verse event passes unchanged; nothing is withheld that was not before', async () => {
    const events = [
      { id: 1, event_type: 'verse_join_accepted', target_type: 'verse', target_id: '404', actor_id: null, message: 'MY LIBLARY invitation request accepted' },
      { id: 2, event_type: 'verse_post_liked', target_type: 'verse_post', target_id: '404', actor_id: 9 },
      { id: 3, event_type: 'verse_removed', target_type: 'verse', target_id: '777', actor_id: null },
      { id: 4, event_type: 'friend_request_received', target_type: 'user', target_id: '9', actor_id: 9 },
    ];
    const out = await projectVerseNotifications(events, 30, { load });
    expect(out.map((e) => e.id)).toEqual([1, 2, 3, 4]);
    const identity = { verseId: 404, name: 'MY LIBLARY', fontClass: null, nativeFontFamily: 'Fraunces, serif' };
    expect(out[0].verse_identity).toEqual(identity);
    expect(out[1].verse_identity).toEqual(identity);
    expect(out[2]).toEqual(events[2]);
    expect(out[3]).toEqual(events[3]);
  });
});

describe('D12 persona parity: an accepted request makes the same persona as every other self-Verse join', async () => {
  const { createSelfVerseIdentity } = await import('../verseArch/selfVerse/selfVerseIdentity.js');
  const { selfVerseJoinerProfile } = await import('../roraArch/contracts/selfVerseJoinerProfile.js');
  test.each([['aesthetic_club', 303], ['channel_hub', 512], ['reader', 404]])('%s: the profile sent to ensure_self_verse_identity_v1 is the one D12 is given', async (template, verseId) => {
    const sent = [];
    h.store = createMemoryTables({}, { rpc: { ensure_self_verse_identity_v1: async (args) => { sent.push(args); return { id: 1, user_id: 41, verse_id: verseId }; } } });
    const user = { id: 41, username: 'fixture_requester', name: 'Requester', pfp: '/media/p.jpg', banner: null, bio: 'hi' };
    await createSelfVerseIdentity(user, { verse_id: verseId, template_key: template }, 'member');
    expect(sent).toHaveLength(1);
    expect(selfVerseJoinerProfile(user, template, verseId)).toEqual(sent[0].p_profiledata);
  });
});
