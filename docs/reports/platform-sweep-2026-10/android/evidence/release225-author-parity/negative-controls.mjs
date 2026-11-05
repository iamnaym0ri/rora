import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
const moduleAt = path => import(pathToFileURL(resolve(path)));
const { sourceFunction } = await moduleAt('rora-frontend/tests/contracts/cpSourceHarness.mjs');
const { sameTextPostTarget, TEXT_POST_RECEIPT_VERSION } = await moduleAt('rora-frontend/src/platform/textPostReceipt.js');
const { boundedStageTask } = await moduleAt('rora-frontend/src/platform/stageTransport.js');
const base = '5d5127165aa171777ca312deecc40ab9542c054c';
const checks = [];
for (const ref of [base, null]) {
  if (ref) process.env.CP_TEST_SOURCE_REF = ref;
  else delete process.env.CP_TEST_SOURCE_REF;
  const parser = sourceFunction('platform/textPostReceipt.js', 'textPostReceipt', {
    positiveId: value => /^[1-9]\d*$/.test(String(value ?? '')), verseType: value => value,
    verseId: value => value == null ? null : String(value), sameTextPostTarget, TEXT_POST_RECEIPT_VERSION,
  });
  const row = { id: '00000000-0000-4000-8000-000000000001', target: { kind: 'verse_post', verseType: 'aesthetics', verseId: 1 } };
  const legacy = parser({ status: 200, data: { ok: true, postId: 5, post: { id: 5 } } }, row, 7, { creation: true });
  assert.equal(legacy.state, ref ? 'unknown' : 'published');
  const read = sourceFunction('platform/textPostReceipt.js', 'readTextPostReceipt', { boundedStageTask, textPostReceipt: parser });
  const unsupported = await read({ get: async () => { throw Object.assign(Error('missing'), { response: { status: 404, data: {} } }); } }, row, 7);
  assert.equal(unsupported.state, ref ? 'unknown' : 'unsupported');
  let finish, navigations = 0;
  const noop = () => {};
  const submit = sourceFunction('verses/aestheticPhone/AestheticPhoneComposer.jsx', 'submit', {
    canPost: true, nativeSessionBoundary: { capture: () => 1, current: () => true },
    scopeRef: { current: 'draft' }, draftScope: 'draft', setUploading: noop, setUploadError: noop, setRefusedFingerprint: noop,
    media: [], verseId: 1, verseType: 'aesthetics', caption: 'benign fixture', runtime: { userId: 7, subaccountId: 10 }, userSubAccount: { id: 10 },
    primaryAesthetic: null, vibeTags: [], derivedHashtags: [], visibility: 'private', contentWarning: false, mode: 'create', postId: null,
    CREATE_ENDPOINT: '/fixture/create', UPDATE_ENDPOINT: '/fixture/update', discardSavedDraft: noop,
    authoredPosts: { remember: noop }, emitIntent: () => { navigations++; }, unusableFileError: () => false,
    postStages: { post: async (_, __, ___, presentation) => {
      presentation?.onPosted({ postId: `local:${row.id}` });
      return new Promise(resolve => { finish = resolve; });
    } },
  });
  const pending = submit();
  assert.equal(navigations, ref ? 0 : 1);
  finish({ data: { ok: true, postId: 5, post: { id: 5 } } }); await pending;
  assert.equal(navigations, 1);
  checks.push({ source: ref || 'working-client', legacy: legacy.state, missingStatus: unsupported.state,
    beforeAcknowledgement: ref ? 0 : 1, totalNavigations: navigations });
}
writeFileSync(resolve('docs/reports/platform-sweep-2026-10/android/evidence/release225-author-parity/negative-controls.json'), JSON.stringify({ checks, passed: true }, null, 2) + '\n');
