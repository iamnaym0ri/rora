import test from 'node:test';
import assert from 'node:assert/strict';
import { isAutomaticPostCheck, isAutomaticPostHold, postMediaView } from './postAdmission.js';
import { createResponseOutcome, editResponseOutcome } from './editOutcome.js';
import { showcaseSaveOutcome } from '../../blocks/features/showcase/showcaseOperations.js';
import { sourceFunction } from '../../../tests/contracts/cpSourceHarness.mjs';

// Pinned source: 42359007, modMediaSafetyReadFilter.test.mjs (post gate) and
// cs6-send.3. These are post projections, not the message awaiting-review rule.
const automatic = { status: 'in_review', stage: 'automated', admission: { state: 'checking' } };
const human = { status: 'in_review', stage: 'human', admission: { state: 'awaiting_review' } };
for (const [name, review, held] of [
  ['machine', automatic, false], ['human', human, false],
  ['legacy', { status: 'in_review' }, false],
  ['missing stage', { ...automatic, stage: null }, false],
  ['conflicting stage', { ...automatic, stage: 'human' }, false],
  ['conflicting admission', { ...automatic, admission: { state: 'awaiting_review' } }, false],
  ['visible', null, false],
]) test(`post create/edit and native Showcase: ${name}`, () => {
  for (const result of [createResponseOutcome({ review }), editResponseOutcome({ review }), showcaseSaveOutcome({ review }), showcaseSaveOutcome({ review }, true)]) {
    assert.equal(result.outcome, held ? 'held' : 'visible');
    if (!held) assert.doesNotMatch(result.notice || '', /review|check|pending/i);
    else assert.match(result.notice, /in review/);
  }
  assert.equal(isAutomaticPostCheck(review), review?.status === 'in_review');
});

test('unknown review remains unknown after a status-first Showcase recovery', () => {
  assert.equal(showcaseSaveOutcome({ review: { status: 'unknown' } }).outcome, 'visible');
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
    const result = select({ ...packet, moderation: { ...moderation, ...delta } }, 999);
    if (delta.moderationState === 'removed' || delta.viewerVisibility === 'removed_notice') assert.ok(result);
    else assert.equal(result, null);
    assert.equal(select({ ...packet, moderation: { ...moderation, ...delta } }, 998), null);
  }
});

const checkingPost = { moderationState: 'soft_hidden', viewerVisibility: 'under_review_notice', review: { stage: 'automated' }, admission: { state: 'checking' } };
test('post byte fallback only follows the server machine hold; packet and row projections agree', () => {
  for (const key of ['moderation', '_moderation']) {
    assert.deepEqual(postMediaView({ [key]: checkingPost }), { removed: false, unavailable: false, loadingOnError: true, guidelines: false });
    for (const override of [{ review: null }, { review: { stage: 'human' } }, { moderationState: 'quarantined' }, { admission: { state: 'awaiting_review' } }]) {
      const result = postMediaView({ [key]: { ...checkingPost, ...override } });
      assert.equal(result.loadingOnError, true);
      assert.equal(result.unavailable, false);
    }
  }
  assert.equal(postMediaView({ meta: { authorUserId: 999 } }).loadingOnError, false);
  assert.equal(postMediaView({ moderation: { ...checkingPost, viewerVisibility: 'full' } }).loadingOnError, true);
});

test('removal takes precedence over stale machine media; only public adult policy adds a link', () => {
  for (const override of [{ moderationState: 'removed' }, { viewerVisibility: 'removed_notice' }, { viewerVisibility: 'stripped' }, { admission: { state: 'refused' } }]) {
    for (const reason of [null, 'child_safety_match', 'csam', 'child_grooming', 'internal_failure', 'adult_policy_violation']) {
      const result = postMediaView({ moderation: { ...checkingPost, ...override, removalReasonCode: reason } });
      assert.equal(result.removed, true);
      assert.equal(result.loadingOnError, false);
      assert.equal(result.unavailable, true);
      assert.equal(result.guidelines, reason === 'adult_policy_violation');
    }
  }
});


test('actual ProtectedImage: post fallback respects known native denial and legacy boolean callers', () => {
  let status = 404, failedSource = null;
  const render = sourceFunction('components/media/ProtectedImage.jsx', 'ProtectedImage', {
    React: { createElement: (type, props) => ({ type, props }) },
    useProtectedMedia: () => ({ state: status ? 'error' : 'ready', status, url: status ? '' : '/fixture.png' }),
    useState: () => [failedSource, value => { failedSource = value; }],
    isProfilePictureMedia: () => false, UNAVAILABLE_SRC: '/media-unavailable.svg', DEFAULT_PFP_URL: '/default-avatar.png',
  });
  const props = { src: '/fixture.png', alt: 'Fixture image', loadingOnError: 'not-found' };
  assert.equal(render(props).props['data-media-state'], 'loading');
  for (status of [401, 403, 429, 500]) {
    assert.equal(render(props).props.src, '/media-unavailable.svg');
    assert.equal(render(props).props['data-media-state'], 'error');
    assert.equal(render({ ...props, loadingOnError: true }).props['data-media-state'], 'loading');
  }
  status = 0;
  render(props).props.onError({});
  assert.equal(render(props).props.src, undefined);
  assert.equal(render(props).props['data-media-state'], 'loading');
  failedSource = null;
  assert.equal(render({ ...props, loadingOnError: false }).props.src, '/fixture.png');
});
