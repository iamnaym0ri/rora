import test from 'node:test';
import assert from 'node:assert/strict';
import { isAutomaticPostCheck, isAutomaticPostHold } from './postAdmission.js';
import { createResponseOutcome, editResponseOutcome } from './editOutcome.js';
import { showcaseSaveOutcome } from '../../blocks/features/showcase/showcaseOperations.js';
import { sourceFunction } from '../../../tests/contracts/cpSourceHarness.mjs';

// Pinned source: 42359007, modMediaSafetyReadFilter.test.mjs (post gate) and
// cs6-send.3. These are post projections, not the message awaiting-review rule.
const automatic = { status: 'in_review', stage: 'automated', admission: { state: 'checking' } };
const human = { status: 'in_review', stage: 'human', admission: { state: 'awaiting_review' } };
for (const [name, review, held] of [
  ['machine', automatic, false], ['human', human, true],
  ['legacy', { status: 'in_review' }, true],
  ['missing stage', { ...automatic, stage: null }, true],
  ['conflicting stage', { ...automatic, stage: 'human' }, true],
  ['conflicting admission', { ...automatic, admission: { state: 'awaiting_review' } }, true],
  ['visible', null, false],
]) test(`post create/edit and native Showcase: ${name}`, () => {
  for (const result of [createResponseOutcome({ review }), editResponseOutcome({ review }), showcaseSaveOutcome({ review }), showcaseSaveOutcome({ review }, true)]) {
    assert.equal(result.outcome, held ? 'held' : 'visible');
    if (!held) assert.doesNotMatch(result.notice || '', /review|check|pending/i);
    else assert.match(result.notice, /in review/);
  }
  assert.equal(isAutomaticPostCheck(review), name === 'machine');
});

test('unknown review remains unknown after a status-first Showcase recovery', () => {
  assert.equal(showcaseSaveOutcome({ review: { status: 'unknown' } }).outcome, 'review_unknown');
});

test('the real feed appeal selector is quiet only for an explicit machine post hold', () => {
  const select = sourceFunction('main/sections/FeedSection.jsx', 'resolveAppealMeta', {
    isAutomaticPostHold, APPEALABLE_MODERATION_STATES: new Set(['soft_hidden', 'quarantined', 'removed']),
  });
  const moderation = { moderationState: 'soft_hidden', viewerVisibility: 'under_review_notice',
    review: { stage: 'automated' }, admission: { state: 'checking' } };
  const packet = { moderation, meta: { authorUserId: 999 }, content: { contentType: 'post', contentId: 99 } };
  assert.equal(select(packet, 999), null);
  for (const delta of [
    { review: { stage: 'human' } }, { admission: { state: 'awaiting_review' } },
    { moderationState: 'quarantined' }, { moderationState: 'removed' },
    { review: null }, { viewerVisibility: 'removed_notice' },
  ]) {
    assert.ok(select({ ...packet, moderation: { ...moderation, ...delta } }, 999));
    assert.equal(select({ ...packet, moderation: { ...moderation, ...delta } }, 998), null);
  }
});
