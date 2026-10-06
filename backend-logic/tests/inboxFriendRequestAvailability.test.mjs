import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({ tables: {}, failTable: null, event: null, reads: [] }));
const writes = vi.hoisted(() => ({ friendship: vi.fn(), tag: vi.fn(), notify: vi.fn(), resolve: vi.fn() }));
vi.mock('../shared/db.js', () => ({ supabase: {
  from(table) {
    state.reads.push(table);
    let rows = [...(state.tables[table] || [])], single = false;
    const q = {
      select() { return q; }, eq(k,v) { rows = rows.filter(r => String(r[k]) === String(v)); return q; },
      in(k,v) { rows = rows.filter(r => v.map(String).includes(String(r[k]))); return q; },
      // Every block fixture is the exact subject pair. Production owns the predicate.
      or() { return q; }, order() { return q; }, limit(n) { rows = rows.slice(0,n); return q; },
      maybeSingle() { single = true; return q; },
      then(resolve,reject) { return Promise.resolve(table === state.failTable
        ? { error: { code: '08006' } } : { data: single ? rows[0] || null : rows, error: null }).then(resolve,reject); },
    };
    return q;
  },
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock('../roraArch/models/inboxModel.js', () => ({
  getEventById: vi.fn(async (id,userId) => Number(state.event?.id) === id && state.event?.user_id === userId ? state.event : null),
  resolveEvent: writes.resolve,
}));
vi.mock('../roraArch/models/socialModel.js', () => ({
  createFriendship: writes.friendship, updateTag: writes.tag, notification: writes.notify,
}));
let authority, service, api;
beforeAll(async () => {
  Object.assign(process.env, { SUPABASE_URL: 'http://127.0.0.1:1/stub', SUPABASE_SERVICE_ROLE_KEY: 'stub', SESSION_SECRET: 'synthetic-inbox-authority-test' });
  authority = await import('../roraArch/services/inboxFriendRequestAvailability.js');
  service = await import('../roraArch/services/inboxConversationService.js');
  api = await import('../roraArch/services/inboxService.js');
});
beforeEach(() => {
  vi.clearAllMocks(); state.failTable = null; state.reads = [];
  state.tables = { rora: [{ id: 74, birth_date: '1990-01-01' }], user_blocks: [], account_deletion_requests: [], moderation_subject_state: [],
    notifications: [{ user_id: 30, sender_id: 74, type: 'friend_request', friend_status: null }] };
  state.event = { id: 36, user_id: 30, actor_id: 74, event_type: 'friend_request_received', status: 'actionable',
    bucket: 'requests', created_at: '2026-10-05T00:00:00.000001Z', message: '@historical sent you a friend request.',
    action_payload: { senderId: 74, actions: ['accept','reject'] }, nav_target: { route:'profile',userId:74 }, focus_target: { entityId:74 } };
});
const deps = () => ({
  ...service.inboxConversationDeps,
  snapshot: async () => ({ events: [state.event], conversations: [], maxEventId:'36', observedEventIds:['36'] }),
  users: async () => state.tables.rora.map(r => ({id:r.id,username:'current-author',name:'Current Author'})),
  avatar: async () => null,
});
async function act(action) {
  let status;
  const res = { status(code) { status = code; return res; }, json(body) { return { status,body }; } };
  return api.handleInboxAction({ user: { id:30,username:'recipient' }, body:{eventId:36,action} }, res);
}
const noWrites = () => Object.values(writes).forEach(fn => expect(fn).not.toHaveBeenCalled());

describe('historical friend-request current authority', () => {
  test('event36 shape: missing age makes existing request non-actionable without resolving or deleting it', async () => {
    delete state.tables.rora[0].birth_date;
    const original = structuredClone(state.event);
    const all = await service.listInboxV2(30, {}, deps());
    expect(all.events).toHaveLength(1);
    expect(all.events[0]).toMatchObject({ id:'event:36',eventId:36,status:'unavailable',actionAvailability:'unavailable',
      message:'This friend request is currently unavailable.',identityState:'unavailable',actor_id:null,
      action_payload:{actions:[]},nav_target:{},focus_target:{},target_type:null,target_id:null,resolved_message:null });
    expect(all.counts).toEqual({ activity:0,messages:0,count:0 });
    expect(await service.unreadInboxV2(30,deps())).toEqual({version:2,account:30,activity:0,messages:0,count:0});
    expect((await service.listInboxV2(30,{filter:'requests'},deps())).events).toHaveLength(1);
    expect((await service.listInboxV2(30,{filter:'unread'},deps())).events).toHaveLength(0);
    expect(state.event).toEqual(original); expect(state.tables.notifications).toHaveLength(1); noWrites();
  });
  test('eligibility restoration recovers the same actionable event and exact counts without rewriting history', async () => {
    delete state.tables.rora[0].birth_date;
    expect((await service.listInboxV2(30,{},deps())).events[0].status).toBe('unavailable');
    state.tables.rora[0].birth_date='1990-01-01';
    const page=await service.listInboxV2(30,{filter:'unread'},deps());
    expect(page.events[0]).toMatchObject({id:'event:36',status:'actionable',identityState:'available',action_payload:{actions:['accept','reject']}});
    expect(page.events[0].actionAvailability).toBeUndefined();
    expect(page.counts).toEqual({activity:1,messages:0,count:1});
    expect(await service.unreadInboxV2(30,deps())).toMatchObject(page.counts); noWrites();
  });
  test.each(['accept','reject'])('a stale %s is rejected before any writer when actor is currently unavailable', async action => {
    delete state.tables.rora[0].birth_date;
    expect(await act(action)).toEqual({status:409,body:{code:'friend_request_unavailable',message:'This friend request is currently unavailable.'}});
    expect(state.event.status).toBe('actionable'); noWrites();
  });
  test.each(['accepted','rejected','removed','absent','other-recipient','other-sender'])('an eligible actor cannot revive a %s request from a stale event', async condition => {
    if(condition==='absent') state.tables.notifications=[];
    else if(condition==='other-recipient') state.tables.notifications[0].user_id=28;
    else if(condition==='other-sender') state.tables.notifications[0].sender_id=75;
    else state.tables.notifications[0].friend_status=condition;
    expect((await service.listInboxV2(30,{},deps())).events[0].status).toBe('unavailable');
    expect((await act('accept')).status).toBe(409); expect((await act('reject')).status).toBe(409); noWrites();
  });
  test.each(['missing','blocked','deleting','review','moderated'])('%s actor is rejected by existing availability authority', async condition => {
    if(condition==='missing') state.tables.rora=[];
    if(condition==='blocked') state.tables.user_blocks=[{user_id:30,blocked_user_id:74,kind:'block'}];
    if(condition==='deleting') state.tables.account_deletion_requests=[{id:4,cleanup_user_id:74,status:'pending'}];
    if(condition==='review') state.tables.rora[0].eligibility_review_required=true;
    if(condition==='moderated') state.tables.moderation_subject_state=[{subject_type:'user_profile',subject_id:'74',visibility_state:'hidden'}];
    expect(await authority.friendRequestAvailable(state.event,30)).toBe(false);
    expect((await act('accept')).status).toBe(409); noWrites();
  });
  test('an ordinary current request remains actionable and a chosen rejection follows the existing resolution route', async () => {
    expect(await authority.friendRequestAvailable(state.event,30)).toBe(true);
    expect((await service.listInboxV2(30,{},deps())).events[0].status).toBe('actionable');
    expect(await act('reject')).toEqual({status:200,body:{resolved:true,action:'reject'}});
    expect(writes.tag).toHaveBeenCalledExactlyOnceWith(74,'reject');
    expect(writes.resolve).toHaveBeenCalledOnce(); expect(writes.friendship).not.toHaveBeenCalled();
  });
  test.each(['rora','notifications'])('failed %s read fails closed instead of offering or executing actions', async table => {
    state.failTable=table;
    await expect(service.listInboxV2(30,{},deps())).rejects.toMatchObject({code:'08006'});
    expect((await act('accept')).status).toBe(500); noWrites();
  });
  test('unrelated events and already resolved request outcomes remain unchanged', async () => {
    delete state.tables.rora[0].birth_date;
    const rows=[{...state.event,event_type:'verse_invite_received'}, {...state.event,status:'resolved',resolved_message:'Recorded outcome'}];
    expect(await authority.projectFriendRequestAvailability(rows,30)).toEqual(rows);
    expect(state.reads).toEqual([]); noWrites();
  });
});
