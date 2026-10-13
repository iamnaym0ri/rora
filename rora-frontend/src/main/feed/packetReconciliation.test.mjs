import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacketActionVersions, reconcilePacketAction } from './packetReconciliation.js';

const packet = () => ({ packetId: 'work:20:41', meta: { isSaved: true, saveUncertain: true, likeUncertain: true },
  payload: { stats: { likeCount: 2, commentCount: 8, shareCount: 6, saveCount: 4 },
    actions: [{ key: 'like', active: false }, { key: 'comment' }, { key: 'save', active: true }] } });

test('delayed like read settles only like state/count, preserving acknowledged save and comment/share counts', () => {
  const oldRead = packet(); oldRead.meta.isSaved = false;
  oldRead.payload.actions[0].active = true; oldRead.payload.stats.likeCount = 3;
  oldRead.payload.stats.commentCount = 1; oldRead.payload.stats.shareCount = 0;
  const current = packet(); current.meta.saveUncertain = false;
  const settled = reconcilePacketAction(current, oldRead, 'like');
  assert.equal(settled.meta.isSaved, true);
  assert.equal(settled.meta.saveUncertain, false);
  assert.equal(settled.meta.likeUncertain, false);
  assert.deepEqual(settled.payload.stats, { likeCount: 3, commentCount: 8, shareCount: 6, saveCount: 4 });
  assert.equal(settled.payload.actions[0].active, true);
});

test('save and comment reads cannot settle another uncertain toggle or reset its counts', () => {
  const current = packet(), fresh = packet();
  fresh.meta.isSaved = false; fresh.payload.stats.commentCount = 9;
  const saved = reconcilePacketAction(current, fresh, 'save');
  assert.equal(saved.meta.likeUncertain, true);
  assert.equal(saved.meta.saveUncertain, false);
  assert.equal(saved.meta.isSaved, false);
  assert.equal(saved.payload.stats, current.payload.stats);
  assert.equal(saved.payload.actions[0], current.payload.actions[0]);
  assert.deepEqual(saved.payload.actions[2], { key: 'save', active: false, label: 'Save' });
  const comments = reconcilePacketAction(current, fresh, 'comments');
  assert.equal(comments.meta, current.meta);
  assert.equal(comments.payload.actions, current.payload.actions);
  assert.deepEqual(comments.payload.stats, { ...current.payload.stats, commentCount: 9 });
});

test('acknowledgments and newer reads retire old same-action reads without blocking unrelated reconciliation', () => {
  const versions = createPacketActionVersions(), p = packet();
  versions.advance(p, 'like'); versions.advance(p, 'save'); // starts
  const likeRead = versions.advance(p, 'like');
  const saveRead = versions.advance(p, 'save');
  versions.advance(p, 'save'); // newer save acknowledgment
  assert.equal(versions.current(p, 'like', likeRead), true);
  assert.equal(versions.current(p, 'save', saveRead), false);
  const commentRead = versions.advance(p, 'comments');
  versions.advance(p, 'comments'); // newly acknowledged root
  assert.equal(versions.current(p, 'comments', commentRead), false);
  const newerLikeRead = versions.advance(p, 'like');
  assert.equal(versions.current(p, 'like', likeRead), false);
  assert.equal(versions.current(p, 'like', newerLikeRead), true);
});

test('missing/malformed or wrong-work projections cannot clear uncertainty or fabricate false/zero', () => {
  const p = packet();
  for (const action of ['like', 'save', 'comments']) {
    assert.equal(reconcilePacketAction(p, { packetId: p.packetId }, action), null);
    assert.equal(reconcilePacketAction(p, { ...packet(), packetId: 'other' }, action), null);
  }
  const malformed = packet(); malformed.meta.isSaved = null;
  malformed.payload.stats = { likeCount: null, commentCount: -1 };
  for (const action of ['like', 'save', 'comments']) assert.equal(reconcilePacketAction(p, malformed, action), null);
});
