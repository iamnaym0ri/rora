// W-04: actual aggregate reader and response boundary; only authority/SQL IO are isolated.
import { expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
import { makePostCountsService } from '../roraArch/services/postCountsService.js';
import { withPostMutationCounts } from '../roraArch/services/postMutationCounts.js';
import { adjustPostCounterAfterCommit } from '../roraArch/models/postCounterCache.js';
const stamp = '2026-11-04T00:00:00.000Z';
const allowed = ids => new Map(ids.map(id => [id, {}]));
const counts = n => ({ postId: '5', likeCount: n, commentCount: 4, shareCount: 1, measuredAt: stamp });
test('fresh aggregate replaces every legacy like alias and stale receipt snapshot without mutating input', async () => {
  let total = 1;
  const read = makePostCountsService({ database: { rpc: async () => ({ data: [{ post_id: 5, like_count: total, comment_count: 4, share_count: 1 }] }) },
    visible: async ids => allowed(ids), now: () => new Date(stamp) }).read;
  const body = Object.freeze({ committed: true, replayed: true, likeCount: 999, like_count: 999,
    payload: Object.freeze({ liked: true, like_count: 999 }), counts: counts(999), countsUnavailable: true });
  expect(await withPostMutationCounts(body, 5, 30, null, read)).toEqual({ committed: true, replayed: true, likeCount: 1, like_count: 1,
    payload: { liked: true, like_count: 1 }, counts: counts(1) });
  total = 2;
  expect((await withPostMutationCounts(body, 5, 30, null, read)).counts).toEqual(counts(2));
  expect(body.payload.like_count).toBe(999);
});
test.each(['denied', 'revoked'])('current %s authority withholds counts and aliases without revealing why', async state => {
  let calls = 0;
  const rpc = vi.fn(async () => ({ data: [{ post_id: 5, like_count: 3, comment_count: 4, share_count: 1 }] }));
  const read = makePostCountsService({ database: { rpc }, visible: async ids => state === 'revoked' && ++calls === 1 ? allowed(ids) : new Map() }).read;
  expect(await withPostMutationCounts({ liked: true, likeCount: 99, payload: { like_count: 99 } }, 5, 30, null, read))
    .toEqual({ liked: true, likeCount: null, payload: { like_count: null }, counts: null });
  expect(rpc).toHaveBeenCalledTimes(state === 'denied' ? 0 : 1);
});
test.each(['sql', 'authority', 'missing-result'])('%s read failure preserves a committed receipt without manufacturing zero', async failure => {
  const actual = makePostCountsService({ database: { rpc: async () => ({ error: { code: 'XX000' } }) },
    visible: async ids => { if (failure === 'authority') throw new Error('authority unavailable'); return allowed(ids); } }).read;
  const read = failure === 'missing-result' ? async () => ({ items: [{ postId: '5' }] }) : actual;
  expect(await withPostMutationCounts({ committed: true, operationId: 'fixture-operation', likeCount: 999 }, 5, 30, null, read))
    .toEqual({ committed: true, operationId: 'fixture-operation', likeCount: null, counts: null, countsUnavailable: true });
});
test.each(['returned-error', 'rejected', 'ok'])('postcommit display-cache %s cannot turn a committed write into a retry', async mode => {
  const rpc = vi.fn(async () => { if (mode === 'rejected') throw new Error('isolated transport error'); return { error: mode === 'returned-error' ? { code: 'XX000' } : null }; });
  const args = { p_post_id: 5, p_column: 'like_count', p_delta: 1 };
  await expect(adjustPostCounterAfterCommit(args, { rpc })).resolves.toBeUndefined();
  expect(rpc).toHaveBeenCalledExactlyOnceWith('adjust_post_counter', args);
});
