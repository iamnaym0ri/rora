import { beforeEach, expect, test, vi } from 'vitest';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../shared/db.js', () => ({ supabase: { rpc,
  from: () => ({ select() { return this; }, in: async () => ({ data: [], error: null }) }),
} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {} } }));
const { getFeedShareRecipients, parseShareRecipientQuery } = await import('../roraArch/services/feedShareRecipientsService.js');
const response = () => ({ statusCode: 200, headers: {}, status(n) { this.statusCode = n; return this; },
  set(k,v) { this.headers[k] = v; return this; }, json(body) { this.body = body; return this; } });
const invoke = async (query = {}, userId = 8) => { const res = response(); await getFeedShareRecipients({ query, session: { user: { id: userId } } }, res); return res; };
beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: [], error: null }); });
test('bounded RPC searches the full eligible relation; literal wildcard query is preserved', async () => {
  const res = await invoke({ q: '  @A_%  ', limit: '4' });
  expect(rpc).toHaveBeenCalledWith('feed_share_recipients_v1', expect.objectContaining({ p_user: 8, p_query: 'a_%', p_limit: 5 }));
  expect(res.body).toMatchObject({ friends: [], hasMore: false, nextCursor: null, query: 'a_%', order: 'username_id' });
  expect(res.headers['Cache-Control']).toBe('private, no-store');
});
test('frequency page cursor binds account, query, anchor and exact stable tuple', async () => {
  rpc.mockResolvedValue({ data: [1,2,3].map(id => ({ user_id: id, username: `name${id}`, sort_username: `name${id}`, share_count: 5-id, sort_count: 5-id })) });
  const first = await invoke({ limit: 2 });
  expect(first.body.friends).toHaveLength(2); expect(first.body.hasMore).toBe(true);
  expect(first.body.friends[0]).toEqual({ userId: 1, username: 'name1', displayName: 'name1', profilePicture: null, shareCount: 4 });
  await invoke({ cursor: first.body.nextCursor, limit: 2 });
  expect(rpc).toHaveBeenLastCalledWith('feed_share_recipients_v1', expect.objectContaining({ p_as_of: first.body.asOf,
    p_after_count: 3, p_after_username: 'name2', p_after_id: 2 }));
  const before = rpc.mock.calls.length;
  expect((await invoke({ cursor: first.body.nextCursor, q: 'name' })).statusCode).toBe(400);
  expect((await invoke({ cursor: first.body.nextCursor }, 9)).statusCode).toBe(400);
  expect(rpc.mock.calls.length).toBe(before);
});
test.each([{limit:0},{limit:51},{limit:2.5},{q:'x'.repeat(31)},{cursor:'malformed'}])('invalid query %j never reaches database', async query => {
  expect((await invoke(query)).statusCode).toBe(400); expect(rpc).not.toHaveBeenCalled();
});
test('expired cursor is not silently interpreted as first page', () => {
  const old = Buffer.from(JSON.stringify({ v:1,userId:8,q:'',asOf:'2001-01-01',id:1,count:1,username:'a' })).toString('base64url');
  expect(() => parseShareRecipientQuery({cursor:old},8)).toThrow('invalid_share_recipient_cursor');
});
test('missing dependency has explicit failure and no capped/local fallback', async () => {
  rpc.mockResolvedValue({ error: { code:'PGRST202',message:'private diagnostic' } });
  const res = await invoke(); expect(res.statusCode).toBe(503); expect(res.body.code).toBe('share_recipients_unavailable');
  expect(JSON.stringify(res.body)).not.toContain('private diagnostic'); expect(rpc).toHaveBeenCalledTimes(1);
});
