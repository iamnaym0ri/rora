import { beforeEach, expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
import { makePostCountsService, parsePostCountIds } from '../roraArch/services/postCountsService.js';
const timestamp = '2026-11-04T00:00:00.000Z';
const allowed = ids => new Map(ids.map(id => [String(id), {}]));
let database, visible, service;
beforeEach(() => {
  database = { rpc: vi.fn(async (_name, { p_ids }) => ({ data: p_ids.map(post_id => ({ post_id, like_count: '2', comment_count: '3', share_count: 4 })), error: null })) };
  visible = vi.fn(async ids => allowed(ids));
  service = makePostCountsService({ database, visible, now: () => new Date(timestamp) });
});
const response = () => ({ code: 200, headers: {}, set(k,v) { this.headers[k]=v; return this; }, status(n) { this.code=n; return this; }, json(body) { this.body=body; return this; } });
const request = (postIds='1,2') => ({ query: { postIds }, session: { user: { id: 9 } }, viewerEligibility: { mayViewMature: false } });
test('parser accepts exactly 1–50 canonical distinct positive safe IDs', () => {
  expect(parsePostCountIds('1,9007199254740991')).toEqual(['1','9007199254740991']);
  expect(parsePostCountIds(Array.from({ length: 50 }, (_,i) => i+1).join(','))).toHaveLength(50);
  for (const value of ['', '0','01','-1','1,1','1,','1, 2','1e2','1.0','9007199254740992',[],{}, Array.from({length:51},(_,i)=>i+1).join(',')]) {
    expect(() => parsePostCountIds(value), String(value)).toThrow('Invalid post IDs');
  }
});
test('one aggregate only for authorized IDs, stable input order, opaque null for every denied reason', async () => {
  visible.mockImplementation(async ids => allowed(ids.filter(id => id === '2')));
  expect(await service.read(['4','2','1'], 9)).toEqual({ measuredAt: timestamp, items: [
    { postId:'4', counts:null }, { postId:'2', counts:{ postId:'2',likeCount:2,commentCount:3,shareCount:4,measuredAt:timestamp } }, { postId:'1', counts:null },
  ] });
  // 2.2.19k S1.1: the one engagement read (migration 60).
  // 2.2.19n (migration 66): the v2 engagement read is asked first.
  expect(database.rpc).toHaveBeenCalledExactlyOnceWith('post_engagement_v2', { p_viewer:9,p_ids:['2'] });
  expect(visible.mock.calls[0][2]).toMatchObject({ database, accessOnly:true });
});
test('2.2.19k: without migration 60 the read falls back to migration 36 and keeps the 2.2.19j shape', async () => {
  // 2.2.19n: v2 (migration 66) and v1 (migration 60) both missing.
  database.rpc.mockImplementationOnce(async () => ({ data: null, error: { code: '42883' } }));
  database.rpc.mockImplementationOnce(async () => ({ data: null, error: { code: '42883' } }));
  const out = await service.read(['2'], 9);
  expect(database.rpc.mock.calls.map(c => c[0])).toEqual(['post_engagement_v2', 'post_engagement_v1', 'post_counts_for_reader_v1']);
  expect(out.items[0].counts).toEqual({ postId:'2',likeCount:2,commentCount:3,shareCount:4,measuredAt:timestamp });
});
test('2.2.19k: migration 60 rows add views, saves, by-me flags and the engagement object', async () => {
  database.rpc.mockImplementationOnce(async (_n, { p_ids }) => ({ data: p_ids.map(post_id => ({ post_id, like_count:'5', liked_by_me:true,
    comment_count:'1', share_count:'2', view_count:'30', save_count:'0', saved_by_me:false })), error: null }));
  visible.mockImplementation(async ids => new Map(ids.map(id => [String(id), { metadata: { showcase: { kind: 'work' } } }])));
  const [item] = (await service.read(['2'], 9)).items;
  expect(item.counts).toMatchObject({ likeCount:5, viewCount:30, likedByMe:true, savedByMe:false,
    engagement: { kind:'showcase', stars:{ count:5, byMe:true }, views:{ count:30 }, shares:{ count:2 } } });
});
test('wholly denied batch does not query counts or reveal existence', async () => {
  visible.mockResolvedValue(new Map());
  expect((await service.read(['1','2'],9)).items).toEqual([{postId:'1',counts:null},{postId:'2',counts:null}]);
  expect(database.rpc).not.toHaveBeenCalled();
});
test('access revoked during aggregate yields null and no count payload', async () => {
  visible.mockResolvedValueOnce(allowed(['1','2'])).mockResolvedValueOnce(allowed(['2']));
  expect((await service.read(['1','2'],9)).items.map(x=>x.counts?.postId ?? null)).toEqual([null,'2']);
});
test('every call reads fresh data; missing parent differs from a real zero only by counts:null', async () => {
  database.rpc.mockResolvedValueOnce({ data:[{post_id:1,like_count:0,comment_count:0,share_count:0}] })
    .mockResolvedValueOnce({data:[{post_id:1,like_count:1,comment_count:2,share_count:3}]});
  expect((await service.read(['1','2'],9)).items).toMatchObject([{counts:{likeCount:0,commentCount:0}},{counts:null}]);
  expect((await service.read(['1'],9)).items[0].counts).toMatchObject({likeCount:1,commentCount:2});
  expect(database.rpc).toHaveBeenCalledTimes(2);
});
test.each([
  {error:{code:'XX000'},data:null}, {data:null}, {data:{}},
  {data:[{post_id:99,like_count:0,comment_count:0,share_count:0}]},
  {data:[{post_id:1,like_count:0,comment_count:0,share_count:0},{post_id:1,like_count:0,comment_count:0,share_count:0}]},
  ...[null,-1,'garbage',true,9007199254740992].map(like_count=>({data:[{post_id:1,like_count,comment_count:0,share_count:0}]})),
])('unavailable or malformed aggregate never fabricates zero: %j', async result => {
  database.rpc.mockResolvedValue(result);
  await expect(service.read(['1'],9)).rejects.toMatchObject({code:'post_counts_unavailable'});
});
test('authority failure before or after the count read fails the whole request', async () => {
  for (const after of [false,true]) {
    visible.mockReset();
    if (after) visible.mockResolvedValueOnce(allowed(['1']));
    visible.mockRejectedValueOnce(Object.assign(Error('offline'),{code:'moderation_state_unavailable'}));
    const res=response(); await service.get(request('1'),res);
    expect(res.code).toBe(503); expect(res.body).toEqual({code:'post_counts_unavailable'});
  }
});
test('HTTP handler validates query/session, disables shared caching, returns safe 503 only', async () => {
  for (const [req,status] of [[request('1,1'),400],[{...request(),session:{}},401],[request(),200]]) {
    const res=response(); await service.get(req,res); expect(res.code).toBe(status);
    expect(res.headers['Cache-Control']).toBe('private, no-store');
  }
  expect(visible.mock.calls[0][2].eligibility).toEqual({mayViewMature:false});
  database.rpc.mockRejectedValue(Error('fixture internal failure'));
  const res=response(); await service.get(request(),res);
  expect(res.code).toBe(503); expect(res.body).toEqual({code:'post_counts_unavailable'});
});
test('2.2.19n: without migration 66 the v1 read serves (no viewerViewed); with it, viewerViewed rides beside engagement', async () => {
  const row = (extra = {}) => async (_n, { p_ids }) => ({ data: p_ids.map(post_id => ({ post_id, like_count:'5', liked_by_me:true,
    comment_count:'1', share_count:'2', view_count:'30', save_count:'0', saved_by_me:false, ...extra })), error: null });
  database.rpc.mockImplementationOnce(async () => ({ data: null, error: { code: 'PGRST202' } }));
  database.rpc.mockImplementationOnce(row());
  const v1 = await service.read(['2'], 9);
  expect(database.rpc.mock.calls.map(c => c[0])).toEqual(['post_engagement_v2', 'post_engagement_v1']);
  expect(v1.items[0].counts).not.toHaveProperty('viewerViewed');
  database.rpc.mockClear();
  database.rpc.mockImplementationOnce(row({ viewed_by_me: true }));
  const v2 = await service.read(['2'], 9);
  expect(v2.items[0].counts).toMatchObject({ viewCount: 30, viewerViewed: true });
  expect(v2.items[0].counts.engagement.views).toEqual({ count: 30, viewerViewed: true });
});
