import test from 'node:test';
import assert from 'node:assert/strict';
import { packReaderDraft, unpackReaderDraft } from './readerDraftRecovery.js';
import { createRecoveryStore } from '../../../platform/recoveryStore.js';

test('long publication retains exact draft/payload once and outlives draft expiry', async () => {
  let now = 1000000;
  const values = new Map();
  const store = createRecoveryStore({ now: () => now, storage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } });
  const body = `  ${'x'.repeat(249990)}  `;
  const draft = { title: 'Long work', body, publishAttempt: { meta: { idempotencyKey: '436ad612-5746-43bb-9957-4db1a71614ef', caption: body.trim(), reader: { title: 'Long work' } } } };
  const packed = packReaderDraft(draft);
  assert.ok(JSON.stringify(packed).length < 300 * 1024);
  assert.equal(store.put(30, 'draft:reader:1:21', { draft: packed }, 'mutation'), true);
  assert.equal(await store.flush(), true);
  now += 8 * 86400000;
  assert.deepEqual(unpackReaderDraft(store.get(30, 'draft:reader:1:21').draft), draft);
});

test('legacy drafts and nonmatching captions are retained without conversion', () => {
  for (const draft of [{ body: 'Unpublished draft' }, { body: 'Edited text', publishAttempt: { meta: { caption: 'Original request' } } }]) {
    assert.deepEqual(unpackReaderDraft(packReaderDraft(draft)), draft);
  }
});
