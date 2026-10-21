import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showcaseSaveOutcome, showcaseDefiniteFailure, showcaseWorkMatches, reconcileShowcaseSave, checkShowcaseMutation } from '../src/blocks/features/showcase/showcaseOperations.js';

test('held and unreadable review never become plain saved/live', () => {
  assert.equal(showcaseSaveOutcome({ review: { status: 'in_review' } }).outcome, 'held');
  assert.equal(showcaseSaveOutcome({ review: { status: 'unknown' } }).outcome, 'review_unknown');
  assert.equal(showcaseSaveOutcome({}).outcome, 'visible');
});
test('definite refusals allow a new request; mismatch, expiry and ambiguity preserve the original', () => {
  for (const code of ['SHOWCASE_IDEMPOTENCY_MISMATCH', 'SHOWCASE_CREATE_COMMITTED_UNAVAILABLE', 'SHOWCASE_CREATE_KEY_EXPIRED']) {
    assert.equal(showcaseDefiniteFailure({ response: { status: 409, data: { code } } }), false);
  }
  for (const status of [400, 403, 413, 415, 422]) assert.equal(showcaseDefiniteFailure({ response: { status } }), true);
  for (const status of [0, 500, 503]) assert.equal(showcaseDefiniteFailure({ response: { status } }), false);
});
test('create recovery reads, never republishes or infers a receipt from a title', async () => {
  let reads = 0;
  const result = await reconcileShowcaseSave({ checkWorks: async () => { reads++; return { works: [{ title: 'Same title' }] }; }, createWork: () => assert.fail('resend') }, { kind: 'create', request: { showcase: { title: 'Same title' } } });
  assert.equal(reads, 1); assert.equal(result.confirmed, false);
});
test('edit recovery matches canonical id, every field, visibility and resource identities', async () => {
  const request = { workId: '1', visibility: 'members', showcase: { title: 'Changed', coverResourceId: '42', resourceIds: ['9', '7'] } };
  const work = { id: '1', visibility: 'members', title: 'Changed', coverResourceId: '42', resourceIds: ['7', '9'] };
  assert.equal(showcaseWorkMatches(work, request), true);
  for (const patch of [{ id: '2' }, { visibility: 'public' }, { title: 'Old' }, { coverResourceId: '43' }, { resourceIds: ['7'] }]) assert.equal(showcaseWorkMatches({ ...work, ...patch }, request), false);
  const result = await reconcileShowcaseSave({ readWork: async () => work }, { kind: 'edit', request });
  assert.equal(result.confirmed, true); assert.equal(result.result.review.status, 'unknown');
});
test('feature and delete recover by resource state; denied reads do not claim deletion', async () => {
  assert.equal((await checkShowcaseMutation(async () => ({ featured: true }), { kind: 'feature', workId: '1', request: { featured: true } })).confirmed, true);
  assert.equal((await checkShowcaseMutation(async () => ({ featured: false }), { kind: 'feature', request: { featured: true } })).confirmed, false);
  const readError = status => async () => { throw { response: { status } }; };
  assert.equal((await checkShowcaseMutation(readError(404), { kind: 'delete' })).confirmed, true);
  for (const status of [403, 503]) await assert.rejects(checkShowcaseMutation(readError(status), { kind: 'delete' }));
});


test('local outcome ownership is opt-in and cannot suppress Main notices', async () => {
  const { ownsShowcaseOutcome } = await import('../src/platform/verseRequestOutcome.js');
  for (const path of ['/verses/13/showcase/works', '/verses/13/showcase/works/7/feature', '/verses/13/admin/config', '/verses/showcase/public/atelier/wall']) {
    assert.equal(ownsShowcaseOutcome({}, path), false);
    assert.equal(ownsShowcaseOutcome({ roraLocalShowcaseOutcome: true }, path), true);
  }
  for (const path of ['/rora/main/content/create', '/rora/main/actions/main_post/7', '/verses/13/reader/works', '/verses/13/showcase/works/7/discussion']) assert.equal(ownsShowcaseOutcome({ roraLocalShowcaseOutcome: true }, path), false);
});

test('registered Showcase V2 launches only for its exact server descriptor; V1 stays the default', async () => {
  const authority = await import('../src/main/utils/channelHubDesignAuthority.js');
  const { makeShowcaseContractV2Snapshot } = await import('../src/designStudio/core/recipes/showcase/showcaseShapeContractV2.mjs');
  const binding = authority.SHOWCASE_DESIGN_STUDIO_BINDING_V2;
  assert.equal(binding.contractHash, makeShowcaseContractV2Snapshot().identity.contractHash);
  const descriptor = { status: 'available', owner: 'design_studio', intent: { type: 'OPEN_DESIGN_STUDIO', verseId: 13 }, binding };
  assert.equal(authority.isExactDesignStudioDescriptor(descriptor, 13), true);
  assert.equal(authority.isExactDesignStudioDescriptor(descriptor, 14), false);
  assert.equal(authority.isExactDesignStudioDescriptor({ ...descriptor, binding: { ...binding, contractHash: 'sha256:wrong' } }, 13), false);
  assert.equal(authority.designStudioBindingForRecipe('showcase_wall'), authority.SHOWCASE_DESIGN_STUDIO_BINDING);
});
