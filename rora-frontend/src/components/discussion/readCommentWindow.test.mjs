import test from 'node:test';
import assert from 'node:assert/strict';
import { readCommentWindow } from './readCommentWindow.js';

test('background reread preserves the opened root/reply window and current continuation', async () => {
  const calls = [];
  const get = async (path, config) => {
    calls.push([path, config.params?.cursor]);
    if (path.endsWith('/1/replies')) return { data: { ok: true, parentId: '1', replies: [{ id: '11', parentId: '1', text: 'edited' }], repliesComplete: true, repliesNextCursor: null } };
    if (config.params?.cursor === 'older') return { data: { threads: [{ id: '2', text: 'second page' }], nextCursor: 'more', capabilities: { canComment: true } } };
    return { data: { threads: [{ id: '1', text: 'new root', replies: [{ id: '10', parentId: '1' }], repliesComplete: false, repliesNextCursor: 'replies' }], nextCursor: 'older' } };
  };
  const result = await readCommentWindow({ resource: { native: true, readEndpoint: '/discussion' }, get, rootPages: 2, replyPages: new Map([['1', 1]]) });
  assert.deepEqual(result.rows.map(row => row.id), ['1', '10', '2', '11']);
  assert.equal(result.rows.find(row => row.id === '1').repliesComplete, true);
  assert.equal(result.cursor, 'more');
  assert.deepEqual(calls, [['/discussion', undefined], ['/discussion', 'older'], ['/discussion/1/replies', 'replies']]);
});

test('a closed/replaced resource retires reads before more pages and no partial data publishes', async () => {
  let live = true, calls = 0;
  const result = await readCommentWindow({ resource: { native: true, readEndpoint: '/d' }, rootPages: 3,
    current: () => live, get: async () => { calls += 1; live = false; return { data: { threads: [], nextCursor: 'next' } }; } });
  assert.equal(result, null); assert.equal(calls, 1);
});

test('denial in a reply continuation rejects the whole refresh, not a partial authorized cache', async () => {
  const denied = Object.assign(Error('Denied'), { response: { status: 403 } });
  await assert.rejects(readCommentWindow({ resource: { native: true, readEndpoint: '/d' }, replyPages: new Map([['1', 1]]),
    get: async path => { if (path.endsWith('/replies')) throw denied; return { data: { threads: [{ id: '1', repliesComplete: false, repliesNextCursor: 'r' }] } }; } }), denied);
});

test('generic/Profile reads keep their own normalizer and return a fresh collection for deletion reconciliation', async () => {
  const result = await readCommentWindow({ resource: { readEndpoint: '/profile', readRows: data => data.comments.map(row => ({ ...row, text: row.body })) },
    get: async () => ({ data: { comments: [{ id: '3', body: 'remaining' }] } }) });
  assert.deepEqual(result.rows, [{ id: '3', body: 'remaining', text: 'remaining' }]);
});
