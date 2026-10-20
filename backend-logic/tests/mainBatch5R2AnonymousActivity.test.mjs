// MAIN-B5 round 2, C5-2.09 (B5-2.09.2): an anonymous Verse is never tied to
// its owner in Friends Activity or Verse Activity, for any viewer outside the
// owner's profile Verse post audience. The real services over in-memory rows;
// the activity feed rows, presence, blocks and the draft guard are injected.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, events: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/models/friendActivityModel.js', () => ({ getRecentForViewer: async () => h.events, insertFanout: async () => {} }));
vi.mock('../roraArch/models/blockModel.js', () => ({ getBidirectionalBlockedIds: async () => [], isBlocked: async () => false }));
vi.mock('../roraArch/contracts/presenceContract.js', () => ({ getPresenceBatch: async () => new Map(), getPresence: async () => null }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, isDraftVerse: async () => false, hidesVerse: async () => false },
}));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ filterPostReferences: async (items) => items }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { getFriendActivityStream } = await import('../roraArch/services/friendActivityService.js');
const { getActivityAccessContext } = await import('../roraArch/services/verseActivityService.js');

// OWNER owns 304 (invite-only, post friends-only by default) and 303 (public,
// post public). FRIEND is the owner's friend; STRANGER is not; MEMBER is not a
// friend but is a member of 304. PROFILE is whose Friends Activity we read.
const OWNER = 30, FRIEND = 42, STRANGER = 43, MEMBER = 44, PROFILE = 50;
const verse = (verse_id, visibility, audience) => ({ verse_id, owner_user_id: OWNER, slug: `v${verse_id}`, template_key: 'aesthetic_club',
  visibility, status: 'active', is_predefined: false, builder_config: {}, publication: [{ audience, status: 'published' }] });
function seed() {
  h.store = createMemoryTables({
    verses: [verse(303, 'public', 'public'), verse(304, 'invite_only', 'friends'), verse(305, 'public', 'self')],
    verse_memberships: [
      { verse_id: 304, user_id: OWNER, status: 'active' }, { verse_id: 303, user_id: OWNER, status: 'active' }, { verse_id: 305, user_id: OWNER, status: 'active' },
      { verse_id: 304, user_id: MEMBER, status: 'active' },
    ],
    verse_sub_accounts: [],
    friends: [
      { user_id: OWNER, friend_id: FRIEND }, { user_id: FRIEND, friend_id: OWNER },
      { user_id: OWNER, friend_id: PROFILE }, { user_id: PROFILE, friend_id: OWNER },
    ],
    rora_main_settings: [], user_profiles: [], rora: [],
  });
  const event = (id, actor, type, verseId) => ({ id, actor_user_id: actor, event_type: type, created_at: `2026-10-19T0${id}:00:00Z`,
    payload: { verseId, verseKey: 'aesthetic_club', verseName: `Verse ${verseId}`, actor: { username: `user_${actor}`, displayName: `User ${actor}` } } });
  h.events = [event(1, OWNER, 'friend_entered_verse', 304), event(2, OWNER, 'friend_joined_verse', 303), event(3, OWNER, 'friend_entered_verse', 305),
    event(4, FRIEND, 'friend_entered_verse', 304)];
}
beforeEach(seed);
const shown = async (viewerUserId) => (await getFriendActivityStream(PROFILE, { viewerUserId, limit: 20 })).recentActivity
  .map((row) => `${row.actorUserId}:${row.payload.verseId}`);

describe('Friends Activity', () => {
  test('a viewer inside the post audience (the owner\'s friend) sees the owner entering their friends-only Verse', async () => {
    expect(await shown(FRIEND)).toEqual(expect.arrayContaining([`${OWNER}:304`, `${OWNER}:303`]));
  });
  test('an owner whose Verse activity is public: a non-friend member does not see them entering their friends-only Verse', async () => {
    h.store.tables.rora_main_settings.push(
      { user_id: OWNER, settings: { privacy: { verseActivityVisibility: 'public', profileVisibility: 'public' } } },
      { user_id: FRIEND, settings: { privacy: { verseActivityVisibility: 'public', profileVisibility: 'public' } } });
    const rows = await shown(MEMBER);
    expect(rows).not.toContain(`${OWNER}:304`);
    expect(rows).toContain(`${OWNER}:303`);
    expect(rows).toContain(`${FRIEND}:304`); // another member's activity is not about the owner
  });
  test('without public activity, a non-friend sees none of the owner\'s activity at all (unchanged rule)', async () => {
    expect((await shown(MEMBER)).filter((row) => row.startsWith(`${OWNER}:`))).toEqual([]);
  });
  test('a Verse whose post is off ties to its owner for no one else', async () => {
    for (const viewer of [FRIEND, MEMBER, STRANGER]) expect(await shown(viewer)).not.toContain(`${OWNER}:305`);
  });
});

describe('Verse Activity on the owner\'s profile', () => {
  const visible = async (viewer) => [...(await getActivityAccessContext(OWNER, viewer)).visibleVerseIds].sort();
  test('the owner sees all their Verses', async () => expect(await visible(OWNER)).toEqual([303, 304, 305]));
  test('a friend sees the public-post and friends-post Verses, never the one whose post is off', async () => {
    expect(await visible(FRIEND)).toEqual([303, 304]);
  });
  test('a non-friend member: the invite-only Verse is anonymous to them, so it is not on the owner\'s profile', async () => {
    expect(await visible(MEMBER)).toEqual([303]);
  });
  test('a stranger: only the Verse whose post is public, even though 305 is a public Verse', async () => {
    expect(await visible(STRANGER)).toEqual([303]);
  });
});
