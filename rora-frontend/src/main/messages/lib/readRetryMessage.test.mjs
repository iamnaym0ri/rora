import test from 'node:test';
import assert from 'node:assert/strict';
import { readRetryMessage } from './readRetryMessage.js';

const row = (id, createdAt = '2026-10-31T10:00:00.123456Z', extra = {}) => ({ id: String(id), threadId: '991', createdAt, senderId: 999, ...extra });
const response = (messages, pagination = {}) => ({ data: { messages, pagination } });
const target = row(9901);
function setup(pages, options = {}) {
  const calls = [];
  const args = { threadId: '991', message: target, history: [], current: () => true,
    http: { get: async (url, config) => { calls.push({ url, ...config }); return pages(calls.length, config); } }, ...options };
  return { calls, read: () => readRetryMessage(args) };
}

test('newest-page retry requires a fresh matching thread row and preserves its changed verdict', async () => {
  const changed = { ...target, _moderation: { admission: { state: 'released' } } };
  const x = setup(() => response([changed]));
  assert.deepEqual(await x.read(), changed);
  assert.equal(x.calls.length, 1);
  assert.deepEqual(x.calls[0].params, { limit: 200 });
  assert.equal(x.calls[0].timeout, 15000);
  assert.equal(x.calls[0].headers['Cache-Control'], 'no-store');
  assert.equal(await setup(() => response([{ ...target, threadId: '992' }])).read(), null);
});

test('older-than-200 retry jumps from the nearest loaded newer history key without rounding microseconds or bigint ids', async () => {
  const message = row('9007199254740995');
  const nearest = row('9007199254740996');
  const history = [row(1, '2026-10-31T10:00:00.123457Z'), row('9007199254740997'), nearest,
    row('9007199254740994'), row('9007199254740996', target.createdAt, { threadId: '992' })];
  const x = setup(n => n === 1 ? response(Array.from({ length: 200 }, (_, i) => row(20000 + i, '2026-10-31T11:00:00Z')))
    : response([message]), { message, history });
  assert.deepEqual(await x.read(), message);
  assert.equal(x.calls.length, 2);
  assert.equal(x.calls[1].params.before, `${nearest.createdAt}|${nearest.id}`);
  assert(x.calls.every(c => !('since' in c.params)), 'never changes the delivery cursor');
});

test('paging from a loaded anchor tolerates removed anchors and consumes nextBefore verbatim', async () => {
  const cursor = '2026-10-31T10:00:00.123457+00:00|9902';
  const x = setup(n => n === 3 ? response([target]) : response([], { hasMore: true, nextBefore: cursor }),
    { history: [row(1, '2026-10-31T10:00:01Z')] });
  assert.deepEqual(await x.read(), target);
  assert.equal(x.calls[1].params.before, '2026-10-31T10:00:01Z|1');
  assert.equal(x.calls[2].params.before, cursor);
});

test('missing anchor uses server history; missing, malformed, repeated and exhausted pages never authorize stale retry', async () => {
  for (const page of [response([]), { data: {} }, response([], { hasMore: false, nextBefore: 'anything' }), response([], { hasMore: true, nextBefore: 1 })]) {
    const x = setup(() => page); assert.equal(await x.read(), null); assert.equal(x.calls.length, 1);
  }
  const loop = setup(() => response([], { hasMore: true, nextBefore: 'unchanged' }));
  assert.equal(await loop.read(), null); assert.equal(loop.calls.length, 2);
  const bounded = setup(n => response([], { hasMore: true, nextBefore: `server-page-${n}` }));
  assert.equal(await bounded.read(), null); assert.equal(bounded.calls.length, 4);
});

test('account or conversation retirement and read failures stop without fallback to cached data', async () => {
  let current = true;
  const x = setup(() => { current = false; return response([target]); }, { current: () => current });
  assert.equal(await x.read(), null); assert.equal(x.calls.length, 1);
  current = false;
  assert.equal(await x.read(), null); assert.equal(x.calls.length, 1);
  for (const status of [403, 404, 503]) {
    const error = Object.assign(Error('read failed'), { response: { status } });
    const failed = setup(() => { throw error; });
    await assert.rejects(failed.read(), e => e === error); assert.equal(failed.calls.length, 1);
  }
  for (const message of [row('tmp_9901'), row(9901, 'bad date'), { ...target, id: Number.MAX_SAFE_INTEGER + 1 }, {}]) {
    const invalid = setup(() => { throw Error('must not read'); }, { message });
    assert.equal(await invalid.read(), null); assert.equal(invalid.calls.length, 0);
  }
});
