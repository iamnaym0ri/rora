import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VERSE_RECHECK_LIMIT_MS, isWorkProcessing, notifyVerseWorkPosted, notifyVerseWorkScreened, processingWorkIds,
  subscribeVerseWorks, verseRecheckDelay, workAdmissionState,
} from './verseRefresh.js';

// Run: node --test src/platform/verseRefresh.test.mjs

test('a screening event reaches the open lists of that Verse only, and an unsubscribed list hears nothing', () => {
  const heard = [];
  const stopA = subscribeVerseWorks(41, event => heard.push(['a', event]));
  const stopB = subscribeVerseWorks('42', event => heard.push(['b', event]));
  assert.equal(notifyVerseWorkScreened('41', 900), 1);
  assert.deepEqual(heard, [['a', { verseId: '41', postId: '900', reason: 'screened' }]]);
  assert.equal(notifyVerseWorkPosted(42), 1);
  assert.deepEqual(heard[1], ['b', { verseId: '42', postId: null, reason: 'posted' }]);
  stopA(); stopB();
  assert.equal(notifyVerseWorkScreened(41, 900), 0);
  assert.equal(heard.length, 2);
});

test('one failing listener never keeps the event from the others; bad input subscribes nothing', () => {
  let reached = 0;
  const stops = [subscribeVerseWorks(7, () => { throw Error('fixture'); }), subscribeVerseWorks(7, () => { reached += 1; })];
  assert.equal(notifyVerseWorkScreened(7), 1);
  assert.equal(reached, 1);
  stops.forEach(stop => stop());
  assert.equal(typeof subscribeVerseWorks('', () => {}), 'function');
  assert.equal(typeof subscribeVerseWorks(7, null), 'function');
  assert.equal(notifyVerseWorkScreened(''), 0);
});

test('the quiet re-reads back off 3, 5, 8, 13, 21, 34, then 55 s, and stop after about three minutes', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 20].map(attempt => verseRecheckDelay(attempt, 0)), [3000, 5000, 8000, 13000, 21000, 34000, 55000, 55000, 55000]);
  assert.equal(verseRecheckDelay(6, VERSE_RECHECK_LIMIT_MS - 55000), 55000);
  assert.equal(verseRecheckDelay(6, VERSE_RECHECK_LIMIT_MS - 54999), null);
  assert.equal(verseRecheckDelay(0, VERSE_RECHECK_LIMIT_MS), null);
  assert.equal(verseRecheckDelay(-3, -10), 3000);
});

const held = state => ({ id: '5', image: { kind: 'unavailable', reason: 'media_held', _moderation: { admission: { state }, review: { stage: 'automated' } } } });

test('a Showcase work whose picture is checked, or a work whose post is checked, is processing', () => {
  assert.equal(isWorkProcessing(held('checking')), true);
  assert.equal(isWorkProcessing(held('awaiting_review')), true);
  for (const state of ['refused', 'failed', 'released']) assert.equal(isWorkProcessing(held(state)), false, state);
  assert.equal(isWorkProcessing({ id: '6', raw: { _moderation: { admission: { state: 'checking' } } } }), true);
  assert.equal(isWorkProcessing({ id: '7', rawPost: { _moderation: { admission: { state: 'awaiting_review' } } } }), true);
  // A ready picture is not held, whatever an older row-level view says.
  assert.equal(workAdmissionState({ image: { kind: 'resource', _moderation: { admission: { state: 'checking' } } }, raw: { _moderation: { admission: { state: 'released' } } } }), 'released');
  for (const work of [null, {}, { image: { kind: 'unavailable', reason: 'no_media' } }, { raw: { _moderation: {} } }]) assert.equal(isWorkProcessing(work), false);
});

test('processingWorkIds lists each processing work once, sorted', () => {
  assert.deepEqual(processingWorkIds([held('checking'), { ...held('checking'), id: 3 }, held('checking'), held('released'), { id: '9' }, null]), ['3', '5']);
  assert.deepEqual(processingWorkIds(undefined), []);
});
