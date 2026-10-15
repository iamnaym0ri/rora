import { beforeEach, expect, test, vi } from 'vitest';

const m = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), operation: vi.fn(), previous: vi.fn(), tombstoned: vi.fn(),
  blocked: vi.fn(), restricted: vi.fn(), post: vi.fn(), verse: vi.fn(), add: vi.fn(), thread: vi.fn(), membership: vi.fn(),
  message: vi.fn(), ownerView: vi.fn(), signal: vi.fn(), emit: vi.fn(), profileShare: vi.fn(), moderate: vi.fn() }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/shared/db.js', () => ({ supabase: { from: m.from, rpc: m.rpc } }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/shared/logger.js', () => ({ logger: { warn() {}, error() {} } }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: m.post, versePostParticipation: vi.fn(), verseMembershipRequired: vi.fn() }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: vi.fn() }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: vi.fn() }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/mainContentService.js', () => ({}));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/models/blockModel.js', () => ({ isBlocked: m.blocked, filterRestrictorsOf: m.restricted }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/reliability/operationIdentity.js', () => ({ requestOperation: m.operation, readOperationResult: m.previous,
  operationTombstoned: m.tombstoned, insertOperationRow: vi.fn(), operationError: error => error.status ? { status: error.status, body: { code: error.code } } : null }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/models/messagingModel.js', () => ({ findOrCreateDirectThread: m.thread, addMessage: m.add,
  getThreadForUser: m.membership, findMessageForParticipant: m.message }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/messagingService.js', () => ({ ownerMainMessageView: m.ownerView }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/models/messageSignalModel.js', () => ({ SIGNAL_SOURCES: { DIRECT: 'direct' }, signalUnread: m.signal, directRecipients: async () => [9] }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/moderationArch/moderationHooks.js', () => ({ moderateMainDm: m.moderate, moderateComment: vi.fn(), filterComments: vi.fn() }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/inboxService.js', () => ({ emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(),
  emitContentShared: m.emit, emitVersePostShared: m.emit }));
vi.mock('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/profileVerseLibraryService.js', () => ({ getAccessibleVerseForShare: m.verse, recordShare: m.profileShare }));
const { shareContent } = await import('/Users/josh/Projects/rora-ios-feed3-server-79b5/backend-logic/roraArch/services/feedInteractionService.js');

const operation = { id: '12345678-1234-4234-8234-123456789abc', userId: 8, kind: 'main_message' };
let post, recipe, friendship, inserts, lookupErrors;
const req = () => ({ session: { user: { id: 8, username: 'sender' } }, body: { friendId: 9, contentId: '100', contentType: 'verse_post' }, headers: { 'idempotency-key': operation.id } });
const response = () => ({ statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
  set(key, value) { this.headers[key] = value; return this; }, json(body) { this.body = body; return this; } });
const invoke = async (request = req()) => { const res = response(); await shareContent(request, res); await new Promise(resolve => setTimeout(resolve, 0)); return res; };
beforeEach(() => {
  vi.clearAllMocks(); friendship = true; recipe = 'reader'; inserts = []; lookupErrors = {};
  post = { id: 100, user_id: 7, verse_type: 'self_verse', verse_id: 41, text_content: 'Authorized body', metadata: { reader: { kind: 'work', title: 'Work' } } };
  m.operation.mockResolvedValue(operation); m.previous.mockResolvedValue(null); m.tombstoned.mockResolvedValue(false);
  m.blocked.mockResolvedValue(false); m.restricted.mockResolvedValue([]); m.post.mockImplementation(async () => post);
  m.verse.mockResolvedValue({ verse_id: 41 }); m.thread.mockResolvedValue({ id: 90 });
  m.membership.mockResolvedValue({ thread: { id: 90, kind: 'dm' } }); m.message.mockResolvedValue({ id: 55 }); m.ownerView.mockResolvedValue({ id: 55 });
  m.add.mockResolvedValue({ id: 55, thread_id: 90, sender_id: 8 }); m.signal.mockResolvedValue(null); m.emit.mockResolvedValue(null);
  m.profileShare.mockResolvedValue(null); m.moderate.mockResolvedValue(null); m.rpc.mockResolvedValue({ error: null });
  m.from.mockImplementation(table => ({
    select() { return this; }, eq() { return this; }, in() { return this; }, is() { return this; },
    maybeSingle: async () => ({ data: table === 'friends' ? (friendship ? { friend_id: 9 } : null)
      : table === 'rora_posts' ? post : table === 'verses' ? { verse_id: 41, status: 'active', slug: 'native-verse',
        compiled_payload: { manifest: { recipe: { key: recipe }, runtime: { defaultSurface: 'feed' } } } } : null, error: lookupErrors[table] || null }),
    insert(value) { inserts.push({ table, value }); return Promise.resolve({ error: null }); },
  }));
});

test('keyed share commits one existing reliable main_message and returns authoritative IDs', async () => {
  const res = await invoke();
  expect(m.operation).toHaveBeenCalledWith(expect.anything(), 8, 'main_message');
  expect(m.add).toHaveBeenCalledWith(expect.objectContaining({ operation, threadId: 90, senderUserId: 8 }));
  expect(m.add.mock.calls[0][0].meta.feedShare).toEqual({ recipientUserId: 9 });
  expect(res.body).toMatchObject({ shared: true, committed: true, messageId: 55, threadId: 90, deliveredToUserId: 9, operationId: operation.id });
  expect(m.moderate).toHaveBeenCalledTimes(1);
});
test('same operation receipt is resolved before mutable friendship/source reads and never creates another thread or effect', async () => {
  m.previous.mockResolvedValue({ id: 55, thread_id: 90 });
  const res = await invoke();
  expect(res.body).toMatchObject({ shared: true, committed: true, messageId: 55 });
  expect(m.previous.mock.invocationCallOrder[0]).toBeLessThan(m.from.mock.invocationCallOrder[0]);
  expect(m.add).not.toHaveBeenCalled(); expect(m.thread).not.toHaveBeenCalled(); expect(m.signal).not.toHaveBeenCalled(); expect(m.emit).not.toHaveBeenCalled(); expect(inserts).toEqual([]);
});
test.each(['friendship', 'block', 'source', 'thread', 'message'])('committed retry after %s access loss reports committed/unavailable without snapshot disclosure or resend', async cause => {
  m.previous.mockResolvedValue({ id: 55, thread_id: 90 });
  if (cause === 'friendship') friendship = false;
  if (cause === 'block') m.blocked.mockResolvedValue(true);
  if (cause === 'source') m.post.mockResolvedValue(null);
  if (cause === 'thread') m.membership.mockResolvedValue(null);
  if (cause === 'message') m.ownerView.mockResolvedValue(null);
  const res = await invoke();
  expect(res.statusCode).toBe(410); expect(res.body).toMatchObject({ committed: true, code: 'operation_committed_unavailable' });
  expect(JSON.stringify(res.body)).not.toContain('Authorized body'); expect(m.add).not.toHaveBeenCalled();
});
test('insert-race replay suppresses duplicate count, signal, moderation and generic inbox effects', async () => {
  m.add.mockResolvedValue({ id: 55, thread_id: 90, operationReplayed: true });
  expect((await invoke()).body.shared).toBe(true);
  expect(m.signal).not.toHaveBeenCalled(); expect(m.moderate).not.toHaveBeenCalled(); expect(inserts).toEqual([]); expect(m.rpc).not.toHaveBeenCalled(); expect(m.emit).not.toHaveBeenCalled();
});
test('cancelled operation cannot create a message', async () => {
  m.tombstoned.mockResolvedValue(true);
  expect((await invoke()).body).toMatchObject({ code: 'operation_cancelled' }); expect(m.add).not.toHaveBeenCalled();
});
test.each(['blocked_user', 'share_recipient_not_friend'])('commit-time %s maps to an explicit access refusal', async code => {
  m.add.mockRejectedValueOnce(Object.assign(new Error(code === 'blocked_user' ? 'blocked_contact' : code), { code: '42501' }));
  const res = await invoke(); expect(res.statusCode).toBe(403); expect(res.body.code).toBe(code); expect(m.signal).not.toHaveBeenCalled();
});
test('uncertain insert requires status recovery and does not issue another insertion', async () => {
  m.add.mockRejectedValueOnce(new Error('socket closed after dispatch'));
  const res = await invoke(); expect(res.statusCode).toBe(503); expect(res.body.code).toBe('outcome_unknown'); expect(m.add).toHaveBeenCalledTimes(1);
});
test('receipt lookup failure never permits an unkeyed fallback', async () => {
  m.previous.mockRejectedValueOnce(new Error('database network unavailable'));
  const res = await invoke(); expect(res.statusCode).toBe(503); expect(m.add).not.toHaveBeenCalled();
});
test('invalid or changed operation payload propagates the existing conflict', async () => {
  m.previous.mockRejectedValueOnce(Object.assign(new Error('idempotency_conflict'), { code: 'idempotency_conflict', status: 409 }));
  expect((await invoke()).body.code).toBe('idempotency_conflict'); expect(m.add).not.toHaveBeenCalled();
});
test.each(['reader', 'showcase_wall', 'aesthetic_club'])('%s uses native canonical post/Verse/deep link independent of client labels', async key => {
  recipe = key; post.metadata = key === 'showcase_wall' ? { showcase: { kind: 'work', title: 'Work' } } : post.metadata;
  const request = req(); request.body.navTarget = { verseKey: 'forged', params: { postId: 999, verseId: 999, recipeKey: 'forged' } };
  await invoke(request);
  const content = m.add.mock.calls[0][0].meta.sharedContent;
  expect(content.navTarget.params).toMatchObject({ postId: 100, verseId: 41, recipeKey: key });
  expect(content.enterVerseUrl).toBe(`/verse/native-verse/feed?${key === 'reader' || key === 'showcase_wall' ? 'work' : 'focusPostId'}=100`);
});
test('new Verse shared messages and their realtime input contain only canonical references, never copied private preview/media', async () => {
  post.text_content='PRIVATE WORK BODY'; post.media=[{url:'https://private.invalid/PRIVATE_MEDIA.jpg'}];
  post.metadata={reader:{kind:'work',title:'PRIVATE TITLE'}};
  const request=req(); request.body.contentPreview='PRIVATE CLIENT PREVIEW';
  request.body.navTarget={privateExtra:'PRIVATE NAV',params:{privateNote:'PRIVATE PARAM'}};
  const res=await invoke(request); expect(res.body.shared).toBe(true);
  const inserted=m.add.mock.calls[0][0];
  expect(inserted.body).toBe('Shared a post with you.');
  expect(inserted.meta.sharedContent).toMatchObject({contentId:'100',contentType:'verse_post',source:'verse',recipeKey:'reader',enterVerseUrl:'/verse/native-verse/feed?work=100'});
  expect(JSON.stringify({body:inserted.body,meta:inserted.meta})).not.toContain('PRIVATE');
  expect(inserted.meta.sharedContent).not.toHaveProperty('media'); expect(inserted.meta.sharedContent).not.toHaveProperty('text');
});
test('recipient resource denial and block checks precede any conversation or send mutation', async () => {
  m.post.mockImplementation(async (_id, viewer) => viewer === 9 ? null : post);
  expect((await invoke()).statusCode).toBe(404); expect(m.thread).not.toHaveBeenCalled(); expect(m.add).not.toHaveBeenCalled();
  m.post.mockResolvedValue(post); m.blocked.mockResolvedValue(true);
  expect((await invoke()).statusCode).toBe(403); expect(m.thread).not.toHaveBeenCalled();
});
test('restriction suppresses badge fanout without rejecting confirmed share and Verse activity is not copied into Main inbox', async () => {
  m.restricted.mockResolvedValue([9]);
  expect((await invoke()).body.shared).toBe(true);
  expect(m.signal).toHaveBeenCalledWith(expect.objectContaining({ recipientUserIds: [] })); expect(m.emit).not.toHaveBeenCalled();
});
test('Joined Verse group destinations cannot bypass the current-friend picker', async () => {
  m.membership.mockResolvedValue({ thread: { id: 90, kind: 'group' } });
  const request=req(); delete request.body.friendId; request.body.threadId=90;
  expect((await invoke(request)).body.code).toBe('share_friend_required'); expect(m.add).not.toHaveBeenCalled();
});
test('old unkeyed client body remains accepted and gets the server-owned authority marker', async () => {
  m.operation.mockResolvedValue(null); const request=req(); request.headers={};
  expect((await invoke(request)).body.shared).toBe(true);
  expect(m.add.mock.calls[0][0].meta.feedShare.recipientUserId).toBe(9);
});
test('a lost committed response recovers the one message without repeating any side effects', async () => {
  m.add.mockImplementationOnce(async () => { m.previous.mockResolvedValue({id:55,thread_id:90}); throw new Error('socket lost after commit'); });
  expect((await invoke()).body.code).toBe('outcome_unknown');
  expect((await invoke()).body).toMatchObject({shared:true,messageId:55,committed:true});
  expect(m.add).toHaveBeenCalledTimes(1); expect(m.signal).not.toHaveBeenCalled(); expect(inserts).toEqual([]);
});
test('response failure after a committed insert reports uncertainty and replay adds no counters or notifications', async () => {
  const r=response(); const json=r.json;
  r.json=function(body) { if(body.shared) throw new Error('response transport failed'); return json.call(this,body); };
  await shareContent(req(),r); await new Promise(resolve=>setTimeout(resolve,0));
  expect(r.body.code).toBe('outcome_unknown');
  const priorEffects={signals:m.signal.mock.calls.length,moderation:m.moderate.mock.calls.length,counters:m.rpc.mock.calls.length,shares:inserts.length};
  m.previous.mockResolvedValue({id:55,thread_id:90}); expect((await invoke()).body.shared).toBe(true);
  expect(m.add).toHaveBeenCalledTimes(1);
  expect({signals:m.signal.mock.calls.length,moderation:m.moderate.mock.calls.length,counters:m.rpc.mock.calls.length,shares:inserts.length}).toEqual(priorEffects);
});
test.each(['Work title','native-verse','100.2','1e2',' 100 ','9007199254740993'])('display label or noncanonical resource ID %s cannot choose another resource', async id => {
  const request=req(); request.body.contentId=id;
  expect((await invoke(request)).body.code).toBe('invalid_share_content_id'); expect(m.add).not.toHaveBeenCalled();
});
test.each(['friends','rora_posts','verse_boards','verse_sub_accounts'])('%s read failure is unavailable, never a guessed missing-resource or bad-access answer', async table => {
  lookupErrors[table]=new Error('database fetch failed');
  const request=req(); if(table==='verse_boards') request.body.contentType='board'; if(table==='verse_sub_accounts') request.body.contentType='tracker';
  const before=await invoke(request); expect(before.statusCode).toBe(503); expect(before.body.code).toBe('temporarily_unavailable');
  m.previous.mockResolvedValue({id:55,thread_id:90});
  const replay=await invoke(request); expect(replay.statusCode).toBe(503); expect(replay.body.code).toBe('outcome_unknown');
  expect(m.add).not.toHaveBeenCalled();
});

// iMac-authored boundaries; source mocks stay isolated, implementation imports exact S.
test('IR independent: transient current-post projection failure before dispatch never creates a thread or message', async () => {
 m.post.mockRejectedValue(new Error('database timeout'));
 const r=await invoke(); expect(r.statusCode).toBe(503);expect(r.body.code).toBe('temporarily_unavailable');expect(m.add).not.toHaveBeenCalled();expect(m.thread).not.toHaveBeenCalled();
});
test('IR independent: failing current projection after known receipt reports uncertainty, never not-sent', async () => {
 m.previous.mockResolvedValue({id:55,thread_id:90});m.ownerView.mockRejectedValue(new Error('database timeout'));
 const r=await invoke();expect(r.statusCode).toBe(503);expect(r.body.code).toBe('outcome_unknown');expect(m.add).not.toHaveBeenCalled();
});
test('IR independent: current native route loss keeps committed identity but returns no private snapshot', async () => {
 m.previous.mockResolvedValue({id:55,thread_id:90});
 m.from.mockImplementation(table=>({select(){return this},eq(){return this},in(){return this},is(){return this},maybeSingle:async()=>({data:table==='friends'?{friend_id:9}:table==='rora_posts'?post:table==='verses'?{verse_id:41,status:'active'}:null,error:null})}));
 const r=await invoke();expect(r.statusCode).toBe(410);expect(r.body).toEqual({code:'operation_committed_unavailable',committed:true});expect(m.add).not.toHaveBeenCalled();
});
test('IR independent: session and reply payload share acknowledgment match real frontend contract', async () => {
 const {acknowledgedShare}=await import('/Users/josh/Projects/rora-ios-feed3-client-7383/rora-frontend/src/main/feed/shareDelivery.js');
 const r=await invoke();const pending={id:operation.id,snapshot:{fields:req().body}};
 expect(acknowledgedShare({data:r.body},pending)).toEqual({messageId:'55',threadId:'90'});
 expect(acknowledgedShare({data:r.body},{...pending,snapshot:{fields:{...req().body,friendId:10}}})).toBeNull();
 expect(acknowledgedShare({data:{threadId:90,payload:{id:55,meta:{sharedContent:{unavailable:true}}}},reconciled:true},pending)).toEqual({messageId:'55',threadId:'90'});
});
