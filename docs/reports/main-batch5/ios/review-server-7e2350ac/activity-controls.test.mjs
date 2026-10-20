// MAIN-B5 round 2, C5-2.09 (B5-2.09.2): an anonymous Verse is never tied to
// its owner in Friends Activity or Verse Activity, for any viewer outside the
// owner's profile Verse post audience. The real services over in-memory rows;
// the activity feed rows, presence, blocks and the draft guard are injected.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, events: [] }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../roraArch/contracts/presenceContract.js', () => ({ getPresenceBatch: async () => new Map(), getPresence: async () => null }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({
  outreachDraftGuard: { filterRows: async (rows) => rows, isDraftVerse: async () => false, hidesVerse: async () => false },
}));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ filterPostReferences: async (items) => items }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { getFriendActivityStream, emitEnteredVerse, emitJoinedVerse } = await import('../roraArch/services/friendActivityService.js');
const { getActivityAccessContext, recordProfileActivity, getUserVerseActivitySummary } = await import('../roraArch/services/verseActivityService.js');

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


describe('independent real emitters, repositories, blocks and recipient projections',()=>{
  test.each(['enter','join'])('hidden-owner %s stored events are suppressed by recipient read', async(kind)=>{
    const emit = kind==='enter' ? emitEnteredVerse : emitJoinedVerse;
    await emit(OWNER,'aesthetic_club',{verseId:305,slug:'v305',verseName:'Hidden Verse',isPredefined:false});
    expect(h.store.tables.friend_activity_events.length).toBeGreaterThan(0);
    for(const viewer of [FRIEND,MEMBER,STRANGER]) {
      expect((await getFriendActivityStream(PROFILE,{viewerUserId:viewer})).recentActivity).toEqual([]);
    }
  });
  test('inside-audience friend gets actual emitted activity; later audience narrowing revokes it',async()=>{
    await emitEnteredVerse(OWNER,'aesthetic_club',{verseId:304,slug:'v304',isPredefined:false});
    expect((await getFriendActivityStream(PROFILE,{viewerUserId:FRIEND})).recentActivity).toHaveLength(1);
    h.store.tables.verses[1].publication[0].audience='self';
    expect((await getFriendActivityStream(PROFILE,{viewerUserId:FRIEND})).recentActivity).toEqual([]);
  });
  test('block prevents new fanout and revokes previously emitted activity',async()=>{
    await emitJoinedVerse(OWNER,'aesthetic_club',{verseId:303,slug:'v303',isPredefined:false});
    expect((await getFriendActivityStream(PROFILE,{viewerUserId:FRIEND})).recentActivity).toHaveLength(1);
    h.store.tables.user_blocks.push({user_id:OWNER,blocked_user_id:FRIEND,kind:'block'});
    const before=h.store.tables.friend_activity_events.filter(x=>x.friend_user_id===FRIEND).length;
    await emitEnteredVerse(OWNER,'aesthetic_club',{verseId:303,slug:'v303',isPredefined:false});
    expect(h.store.tables.friend_activity_events.filter(x=>x.friend_user_id===FRIEND)).toHaveLength(before);
    expect((await getFriendActivityStream(PROFILE,{viewerUserId:FRIEND})).recentActivity).toEqual([]);
  });
  test('real Verse event record/summary drops owner-hidden instance; owner control sees it',async()=>{
    await recordProfileActivity(OWNER,'aesthetic_club','enter',null,{verseInstance:{verseId:305,slug:'v305',templateKey:'aesthetic_club',isPredefined:false}});
    expect(h.store.tables.user_verse_activity_events).toHaveLength(1);
    for(const viewer of [FRIEND,MEMBER,STRANGER]){
      const result=await getUserVerseActivitySummary(OWNER,24,{viewerUserId:viewer});
      expect(result.todayTimeline).toEqual([]);
      expect(result.countsByInstance).toEqual([]);
    }
    expect((await getUserVerseActivitySummary(OWNER,24,{viewerUserId:OWNER})).countsByInstance).toHaveLength(1);
  });
});
