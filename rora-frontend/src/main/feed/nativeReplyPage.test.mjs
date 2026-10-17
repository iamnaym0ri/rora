import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeReplyCursor, nativeReplyPage, mergeNativeReplyPage } from './nativeReplyPage.js';
import { flattenComments, commentThreads } from './commentModel.js';

const reply = (id, parentId = '90') => ({ id, parentId, text: `Reply ${id}`, editedAt: '2026-10-16T00:00:00Z', author: { subaccountId: 40 }, canManage: true });
const response = (replies, cursor = null) => ({ ok: true, parentId: '90', replies, repliesComplete: cursor === null, repliesNextCursor: cursor });

test('native root preview metadata survives flattening/threading, including zero rows and unknown old-server completeness', () => {
  const roots = commentThreads(flattenComments({ threads: [{ id: '90', replies: [], repliesComplete: false, repliesNextCursor: 'start' }, { id: '91', replies: [] }] }, true), true);
  assert.equal(nativeReplyCursor(roots.find(r => r.id === '90')), 'start');
  assert.equal(nativeReplyCursor(roots.find(r => r.id === '91')), null);
  assert.equal(roots.find(r => r.id === '91').repliesComplete, undefined);
  assert.equal(nativeReplyCursor({ repliesComplete: true, repliesNextCursor: 'bad' }), null);
});
test('empty filtered page progresses without fabricating a count; completion stays explicit', () => {
  assert.deepEqual(nativeReplyPage(response([], 'next'), '90', 'start'), { replies: [], repliesComplete: false, repliesNextCursor: 'next' });
  assert.equal(nativeReplyPage(response([]), '90', 'next').repliesComplete, true);
});
test('reject wrong root, foreign/nested children, malformed completeness and non-progress cursors', () => {
  for (const data of [
    { ...response([]), parentId: '91' }, response([reply('92', '91')]), response([reply('90')]), response([reply('x')]),
    { ...response([]), repliesComplete: undefined }, { ...response([]), repliesComplete: false },
    response([], 'start'), { ...response([]), repliesNextCursor: 'invalid-complete' },
  ]) assert.throws(() => nativeReplyPage(data, '90', 'start'));
});
test('merge only matching root, deduplicate canonical IDs, preserve projection/edited tag and another root cursor', () => {
  const rows = [{ id: '90', repliesNextCursor: 'a', repliesComplete: false }, { id: '91', repliesNextCursor: 'b', repliesComplete: false }, reply('92')];
  const merged = mergeNativeReplyPage(rows, '90', nativeReplyPage(response([reply('92'), reply('93')]), '90', 'a'));
  assert.equal(merged.filter(row => row.id === '92').length, 1);
  assert.equal(merged.find(row => row.id === '91').repliesNextCursor, 'b');
  assert.equal(merged.find(row => row.id === '90').repliesComplete, true);
  assert.equal(merged.find(row => row.id === '93').author.subaccountId, 40);
  assert.equal(merged.find(row => row.id === '93').editedAt, reply('93').editedAt);
});
test('a late page cannot resurrect deleted roots/replies or overwrite an acknowledged edit', () => {
  const rows = [{ id: '90' }, reply('92')], page = nativeReplyPage(response([reply('92'), reply('93')]), '90', 'a');
  const edit = { ...reply('92'), text: 'New canonical text' };
  const merged = mergeNativeReplyPage(rows, '90', page, [{ row: edit }, { id: '93', deleted: true }]);
  assert.equal(merged.find(row => row.id === '92').text, edit.text);
  assert.equal(merged.some(row => row.id === '93'), false);
  assert.equal(mergeNativeReplyPage(rows, '90', page, [{ id: '90', deleted: true }]), rows);
  assert.deepEqual(mergeNativeReplyPage([], '90', page), []);
  assert.equal(mergeNativeReplyPage([{ id: '90' }, reply('92', '91')], '90', page).length, 2);
});
