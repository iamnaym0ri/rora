import { mainPostCountId } from '../../src/main/profileLibrary/profilePostCounts.js';
import { postImageVerseId } from '../../src/components/media/postImageScope.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { EDIT_OUTCOME, createResponseOutcome, editResponseOutcome } from '../../src/main/contracts/editOutcome.js';
import { showcaseSaveOutcome } from '../../src/blocks/features/showcase/showcaseOperations.js';
import { normalizeRuntimeWork } from '../../src/blocks/features/showcase/showcaseRuntimeModel.js';
import * as packet from '../../src/main/contracts/contentPacket.js';
import { responseMetadata } from '../../../docs/reports/platform-sweep-2026-10/android/evidence/release222/responseMetadata.mjs';

// cs6-send-2026-11-01.5 author-display contract (069bd899). These cases exercise the
// real client callbacks; the additive 065 server release is a separate input.
const machine = { status: 'in_review', stage: 'automated', admission: { state: 'checking' } };
const cases = [
  ['automated', machine, false],
  ['human', { ...machine, stage: 'human', admission: { state: 'awaiting_review' } }, false],
  ['uncertain', { ...machine, stage: 'uncertain', admission: { state: 'checking' } }, false],
  ['legacy', { status: 'in_review' }, false],
  ['missing admission', { status: 'in_review', stage: 'automated' }, false],
  ['conflicting admission', { ...machine, admission: { state: 'awaiting_review' } }, false],
];

for (const [label, review, held] of cases) for (const mode of ['create', 'edit']) {
  test(`real Aesthetic ${mode} callback: ${label} ${held ? 'keeps the review step' : 'returns directly to the feed'}`, async () => {
    const changes = {}, intents = [], requests = [];
    const capture = key => value => { changes[key] = value; };
    const submit = sourceFunction('verses/aestheticPhone/AestheticPhoneComposer.jsx', 'submit', {
      canPost: true, nativeSessionBoundary: { capture: () => 1, current: () => true },
      scopeRef: { current: 'fixture' }, draftScope: 'fixture',
      setUploading: capture('uploading'), setUploadError: capture('error'),
      setRefusedFingerprint: capture('refused'), setUploadProgress: capture('progress'),
      media: [], verseId: 998, verseType: 'aesthetics', caption: '[sweep-test] fixture',
      runtime: { userId: 999, subaccountId: 996 }, userSubAccount: { id: 996 }, visibleMedia: [],
      authoredPosts: { remember: (scope, post) => { changes.authored = { scope, post }; } },
      primaryAesthetic: null, vibeTags: [], derivedHashtags: [], visibility: 'only_me', contentWarning: '',
      mode, postId: mode === 'edit' ? 997 : null,
      UPDATE_ENDPOINT: '/verses/aesthetic/posts/update', CREATE_ENDPOINT: '/verses/aesthetic/posts/create',
      postStages: { post: async (url, form) => { requests.push({ url, meta: JSON.parse(form.get('meta')) }); return { data: { postId: 997, review: structuredClone(review) } }; } },
      discardSavedDraft: () => { changes.discarded = true; },
      createResponseOutcome, editResponseOutcome, EDIT_OUTCOME,
      setInReview: capture('review'), emitIntent: intent => intents.push(intent),
      unusableFileError: error => { throw error; },
    });
    await submit();
    assert.equal(requests.length, 1);
    assert.equal(changes.discarded, true, 'server accepted the save');
    assert.equal(changes.uploading, false);
    assert.equal(changes.error, '');
    assert.equal(changes.authored?.post.id, mode === 'create' ? 997 : undefined);
    if (mode === 'create') assert.deepEqual(changes.authored.scope, { account: 999, verseId: 998, persona: 996 });
    assert.equal(intents.length, held ? 0 : 1);
    if (held) assert.match(changes.review.notice, /in review/);
    else {
      assert.equal(changes.review, undefined, 'no notice or Done state');
      assert.deepEqual(intents[0].payload, { postId: 997, mode });
      assert.equal(intents[0].type, 'POST_CREATED');
    }
  });
}

test('Showcase create and edit retain the exact response review through normalization', async () => {
  const normalize = normalizeRuntimeWork;
  for (const [, review, held] of cases) for (const action of ['createWork', 'editWork']) {
    const body = { work: { id: '997', updatedAt: 'fixture-version', image: { kind: 'unavailable', reason: 'media_held' } }, review };
    const call = sourceFunction('blocks/features/showcase/useShowcaseRuntime.js', action, {
      base: '/fixture/showcase', LOCAL_OUTCOME: {},
      axios: { post: async () => ({ data: body }), patch: async () => ({ data: body }) },
      normalizeRuntimeWork: normalize, setWorks: () => {}, patchLocalWork: () => {},
    });
    const result = await call({ showcase: {}, visibility: 'members', idempotencyKey: 'fixture', workId: '997', expectedUpdatedAt: 'fixture-version' });
    assert.equal(result.review, review);
    assert.equal(result.work.image, body.work.image, 'never promote an unavailable image');
    assert.equal(showcaseSaveOutcome(result, action === 'editWork').outcome, held ? 'held' : 'visible');
  }
});

test('Main profile normalization retains the server review and visibility without promoting a withheld row', () => {
  const file = 'main/sections/ProfileSection.jsx';
  const normalize = sourceFunction(file, 'normalizeContentTimelineItems', { mainPostCountId, postImageVerseId,
    resolveMediaUrls: () => [], resolveMediaCaption: () => '', resolveFirstMediaUrl: () => '',
    formatShortDate: () => '', normalizeVideoMeta: () => null,
  });
  for (const [, review] of cases) {
    const row = { id: 997, postType: 'post', review, publication: { status: 'in_review' }, unavailable: true };
    const before = structuredClone(row), result = normalize([row], { userId: 999 })[0];
    assert.equal(result.review, row.review);
    assert.equal(result.publication, row.publication);
    assert.equal(result.unavailable, true);
    assert.deepEqual(row, before);
  }
  assert.equal(normalize([{ id: 997 }])[0].review, null, 'no invented owner state for a recipient');
});

test('Aesthetic profile rows retain the same owner moderation as feed and focus', () => {
  const file = 'verses/aestheticPhone/aestheticPhoneUtils.js';
  const normalize = sourceFunction(file, 'normalizePost', {
    ...packet, getPostId: row => row.id, extractMediaList: () => [], asText: value => String(value || ''),
  });
  for (const key of ['moderation', '_moderation']) {
    const moderation = { review: { stage: 'automated' }, admission: { state: 'checking' } };
    assert.equal(normalize({ id: 997, [key]: moderation }).moderation, moderation);
  }
  assert.equal(normalize({ id: 997 }).moderation, undefined);
});

test('diagnostic sanitizer preserves the review discriminator while excluding prose and private fields', () => {
  for (const [, review, held] of cases) {
    const clean = responseMetadata({ review: { ...review, reason: 'private fixture detail', provider: 'fixture provider' }, caption: 'private prose', url: '/private', token: 'fixture credential' });
    assert.equal(createResponseOutcome(clean).outcome, held ? 'held' : 'visible');
    assert.doesNotMatch(JSON.stringify(clean), /private|provider|credential|caption|url|token/);
  }
  assert.deepEqual(responseMetadata({ review: { stage: 'private fixture detail' } }), { review: {} });
});
