import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ verse: null, rows: new Map(), calls: [], readError: false, writeError: false, miss: false, pause: null, revision: 0 }));
const { EVENTS_FROM, UNIT_EMB } = vi.hoisted(() => ({ EVENTS_FROM: Date.now() - 3_600_000, UNIT_EMB: `[${Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)).join(',')}]` }));
vi.mock('../shared/db.js', () => ({ supabase: { from: () => { throw new Error('unexpected database IO'); } } }));
vi.mock('../verseArch/verseModel.js', async original => ({ ...(await original()),
  fetchVerseById: async () => h.verse,
  fetchActiveMembership: async (_verse, user) => user === 8 ? { status: 'active' } : null,
  insertVerseRoom: async args => { h.calls.push(['room', args]); return { id: 900, verse_id: args.verseId, name: args.name }; },
  listVerseRooms: async () => [{ id: 901, verse_id: 41, name: 'Existing', status: 'active' }],
  getActiveCanonicalAesthetics: async () => [],
  fetchSubAccountUser: async (userId, type, verseId) => h.miss ? null : ({ id: verseId ? Number(verseId) + 1000 : Number(userId) + 100, user_id: userId, versetype: type,
    acc_settings: { untouched: 'kept', aesthetic_tracker: { status: 'forming', marker: 'legacy', computedAt: new Date().toISOString(), timelines: { timezone: 'UTC' } } } }),
  getVerseSettingsForSubAccId: async () => h.prefs,
  getRoomMessages: async args => { h.calls.push(["chatRead", args]); return []; },
  readTrackerSnapshot: async args => { h.calls.push(['read', args]); if (h.readError) throw new Error('isolated read failure'); if(h.pause) await h.pause; return h.rows.get(args.subaccountId) || null; },
  writeTrackerSnapshot: async args => { h.calls.push(['write', structuredClone(args)]); if (h.writeError) throw new Error('isolated write failure');
    if (h.supersede) { const winner = h.supersede; h.supersede = null; h.rows.set(args.subaccountId, winner); return null; }
    const old = h.rows.get(args.subaccountId); if ((old?.revision ?? null) !== args.expectedRevision) return null;
    const revision = ++h.revision; h.rows.set(args.subaccountId, { revision, payload: structuredClone(args.payload) }); return { out_revision: revision }; },
  getFeedUserProfile: async () => ({ taste_vec: {} }), countFeedEventsForSubAcc: async () => h.events,
  // Release 2.2.18a: the core counts the interactions behind its long-term state (trackerCoreLongTerm.js), read
  // from the interaction rows and their posts' embeddings; h.events interactions at fixed times, each with one.
  listFeedUserProfilesByVerse: async () => [],
  listRecentFeedEventsForSubAcc: async () => Array.from({ length: h.events }, (_, i) => ({ id: i + 1, post_id: i + 1, event_type: 'view',
    created_at: new Date(EVENTS_FROM + i * 60_000).toISOString() })).reverse(),
  getFeedPostFeatures: async (ids) => ids.map((id) => ({ post_id: id, img_emb: UNIT_EMB })),
  insertTrackerTripwire: async () => {},
}));
vi.mock('../verseArch/services/auditService.js', () => ({ recordVerseAuditEvent: async () => { h.calls.push(['audit']); } }));
const service = await import('../verseArch/verseService.js');
const call = async (name, { user = 7, body = {}, query = {}, params = { id: '41' } } = {}) => {
  const res = { statusCode: 200, body: null, status(n){ this.statusCode=n; return this; }, json(x){ this.body=x; return this; }, setHeader(){} };
  await service[name]({ user: user ? { id:user } : null, params, query, body, headers: {} }, res); return res;
};
const snapshot = marker => ({ status: 'forming', marker, computedAt: new Date().toISOString(), timelines: { timezone: 'UTC' } });
beforeEach(() => {
  Object.assign(h, { verse: { verse_id: 41, owner_user_id: 7, is_predefined: true, template_key: 'aesthetics', slug: 'aesthetics', status: 'active' },
    rows: new Map(), calls: [], readError: false, writeError: false, miss: false, pause: null, revision: 5, supersede: null, events: 3, prefs: {} });
});
test('W26 generic Aesthetic create refuses after authority and before room/audit writes', async () => {
  const res = await call('createVerseRoomHandler', { body: { name: 'New room' } });
  expect(res.statusCode).toBe(409); expect(res.body.code).toBe('aesthetic_room_creation_disabled');
  expect(h.calls).toEqual([]);
});
test('nonowner remains forbidden before the recipe refusal', async () => {
  expect((await call('createVerseRoomHandler', { user:8, body:{ name:'Room' } })).statusCode).toBe(403);
  expect(h.calls).toEqual([]);
});
test('shared aesthetic_club template is not Aesthetic identity; Hub creation remains usable', async () => {
  h.verse = { ...h.verse, is_predefined: false, template_key: 'aesthetic_club', slug: 'aesthetics', compiled_payload: { manifest: { recipe: { key:'channel_hub' } } } };
  expect((await call('createVerseRoomHandler', { body:{ name:'Hub room' } })).statusCode).toBe(201);
  expect(h.calls.filter(([kind])=>kind==='room')).toHaveLength(1);
});
test('existing Aesthetic rooms remain readable and creation capability is false', async () => {
  const res=await call('listVerseRoomsHandler'); expect(res.statusCode).toBe(200);
  expect(res.body.rooms[0].name).toBe('Existing'); expect(res.body.capabilities.canCreateRooms).toBe(false);
  expect(h.calls).toEqual([]);
});
test.each(['addAestheticChatroom','setAestheticChatrooms'])('%s refuses without changing legacy data',async name => {
  const res=await call(name,{body:{rooms:['new']}});expect(res.statusCode).toBe(409);expect(res.body.code).toBe('aesthetic_room_creation_disabled');expect(h.calls).toEqual([]);
});
test('tracker GET reads latest persisted table revision, not stale legacy settings',async()=>{
  h.rows.set(107,{revision:5,payload:snapshot('persisted')});
  const res=await call('getAestheticTracker');expect(res.statusCode).toBe(200);expect(res.body.tracker.snapshot.marker).toBe('persisted');
  expect(res.body.tracker.snapshot.revision).toBe(5);expect(h.calls.filter(([k])=>k==='write')).toHaveLength(0);
});
test('manual refresh writes a scoped snapshot and next GET returns it without recomputing',async()=>{
  const fresh=await call('refreshAestheticTracker');expect(fresh.statusCode).toBe(200);
  expect(fresh.body.tracker.snapshot.revision).toBe(6);
  const got=await call('getAestheticTracker');expect(got.statusCode).toBe(200);expect(got.body.tracker.snapshot).toEqual(fresh.body.tracker.snapshot);
  expect(h.calls.filter(([k])=>k==='write')).toHaveLength(1);
});
test('tracker refresh cannot claim success without a subaccount',async()=>{
  h.miss=true;const res=await call('refreshAestheticTracker');expect(res.statusCode).toBe(404);expect(h.calls).toEqual([]);
});
test('overlapping refreshes for distinct Verse instances cannot join by the same Main user ID',async()=>{
  let release;h.pause=new Promise(r=>{release=r;});
  const a=call('refreshAestheticTracker',{body:{verseType:'aesthetic_club',verseId:41}});
  const b=call('refreshAestheticTracker',{body:{verseType:'aesthetic_club',verseId:42}});
  await new Promise(r=>setImmediate(r)); release();h.pause=null;
  const [ra,rb]=await Promise.all([a,b]);expect(ra.body.subAcc.id).toBe(1041);expect(rb.body.subAcc.id).toBe(1042);
  expect(h.rows.has(1041)).toBe(true);expect(h.rows.has(1042)).toBe(true);
});
test('failed tracker persistence does not report a fresh successful refresh',async()=>{
  h.writeError=true;const res=await call('refreshAestheticTracker');expect(res.statusCode).toBe(500);expect(res.body.ok).not.toBe(true);
});
test('failed table read does not bootstrap/write over unknown persisted state',async()=>{
  h.readError=true;const res=await call('getAestheticTracker');expect(res.statusCode).toBe(200);expect(res.body.stale).toBe(true);expect(h.calls.filter(([k])=>k==='write')).toHaveLength(0);
});

test('same resolved persona coalesces overlapping explicit refreshes into one write', async () => {
  let release; h.pause = new Promise(r => { release = r; });
  const a = call('refreshAestheticTracker');
  const b = call('refreshAestheticTracker');
  await new Promise(r => setImmediate(r)); release(); h.pause = null;
  const [ra, rb] = await Promise.all([a, b]);
  expect(ra.statusCode).toBe(200); expect(rb.body.tracker.snapshot).toEqual(ra.body.tracker.snapshot);
  expect(h.calls.filter(([k]) => k === 'write')).toHaveLength(1);
});
test('successive explicit refreshes record changed inputs without changing unrelated settings', async () => {
  const first = await call('refreshAestheticTracker'); h.events = 19;
  const second = await call('refreshAestheticTracker');
  expect(second.body.tracker.snapshot.stats.interactionCount).toBe(19);
  expect(second.body.tracker.snapshot.revision).toBe(first.body.tracker.snapshot.revision + 1);
  expect(second.body.subAcc.acc_settings.untouched).toBe('kept');
  expect(second.body.subAcc.acc_settings.aesthetic_tracker).toEqual(second.body.tracker.snapshot);
  expect((await call('getAestheticTracker')).body.tracker.snapshot).toEqual(second.body.tracker.snapshot);
});
test('CAS loss returns the committed winner and never retries the write', async () => {
  h.supersede = { revision: 9, payload: snapshot('concurrent winner') };
  const res = await call('refreshAestheticTracker');
  expect(res.statusCode).toBe(200); expect(res.body.source).toBe('superseded');
  expect(res.body.tracker.snapshot).toMatchObject({ marker: 'concurrent winner', revision: 9 });
  expect(h.calls.filter(([k]) => k === 'write')).toHaveLength(1);
});
test('failed initial read refuses explicit refresh without a speculative write', async () => {
  h.readError = true;
  expect((await call('refreshAestheticTracker')).statusCode).toBe(500);
  expect(h.calls.filter(([k]) => k === 'write')).toHaveLength(0);
});
test('forced GET keeps the last persisted snapshot and labels it stale when refresh fails', async () => {
  h.rows.set(107, { revision: 5, payload: snapshot('persisted') }); h.writeError = true;
  const res = await call('getAestheticTracker', { query: { forceRefresh: '1' } });
  expect(res.body.stale).toBe(true); expect(res.body.tracker.snapshot).toMatchObject({ marker: 'persisted', revision: 5 });
});
// Release 2.2.19 (U1): restated. A persona with only the legacy copy no longer serves it as stale while a background
// refresh may never land: it recomputes at once into the dedicated table (the legacy copy stays readable as the
// bootstrap source the compute starts from).
test('a persona with only the legacy snapshot recomputes into the dedicated table on read', async () => {
  const res = await call('getAestheticTracker');
  expect(res.statusCode).toBe(200);
  expect(res.body.stale).toBe(false);
  expect(res.body.tracker.snapshot.marker).toBeUndefined();
  expect(h.calls.filter(([k]) => k === 'write')).toHaveLength(1);
});
test.each(['getAestheticTracker', 'refreshAestheticTracker', 'createVerseRoomHandler', 'addAestheticChatroom', 'setAestheticChatrooms'])('%s requires authentication without mutations', async name => {
  expect((await call(name, { user: null })).statusCode).toBe(401);
  expect(h.calls.filter(([k]) => ['read', 'write', 'room', 'audit'].includes(k))).toHaveLength(0);
});
test('active member may read existing rooms but cannot create them', async () => {
  const res = await call('listVerseRoomsHandler', { user: 8 });
  expect(res.statusCode).toBe(200); expect(res.body.capabilities.canCreateRooms).toBe(false);
  expect(res.body.rooms[0].id).toBe(901);
});
test('unrelated recipe owner retains room creation capability', async () => {
  h.verse = { ...h.verse, is_predefined: false, template_key: 'aesthetic_club' };
  expect((await call('listVerseRoomsHandler')).body.capabilities.canCreateRooms).toBe(true);
});

test('existing Aesthetic chat routing reads persisted tracker even when legacy copy is recent', async () => {
  h.rows.set(107, { revision: 5, payload: { ...snapshot('persisted'), status: 'ready',
    identity: { primaryAestheticId: 'fixture-shapes', confidence: 1, clarity: 1 }, stats: { interactionCount: 500 } } });
  const res = await call('getChatMessages', { query: { verseType: 'aesthetics', channelKey: 'global' } });
  expect(res.statusCode).toBe(200);
  expect(h.calls.filter(([k]) => k === 'read')).toHaveLength(1);
  expect(h.calls.find(([k]) => k === 'chatRead')[1].channelKey).toContain('fixture-shapes');
});
test('failed timezone refresh is stale even if the stored timestamp is fresh', async () => {
  h.rows.set(107, { revision: 5, payload: snapshot('persisted') }); h.writeError = true;
  const res = await call('getAestheticTracker', { query: { timezone: 'Pacific/Auckland' } });
  expect(res.body.stale).toBe(true); expect(res.body.source).toBe('refresh_failed_fallback');
  expect(res.body.tracker.snapshot.marker).toBe('persisted');
});
