import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createResponseOutcome } from './editOutcome.js';
const source = readFileSync(new URL('../composer/MainComposerOverlay.jsx', import.meta.url), 'utf8');
// Replaces the 8B held-review/Done assertions: owner #286 explicitly removed that journey.
test('all accepted Main holds are normal posts, with no review or Done branch', () => {
  for (const stage of ['automated', 'human', 'uncertain', undefined]) {
    assert.deepEqual(createResponseOutcome({ review: { status: 'in_review', stage } }), { outcome: 'visible', notice: null });
  }
  assert.doesNotMatch(source, /heldPost|finishHeld|publishedDoneRef|composer-review-done|composer-published-done/);
  const publish = source.slice(source.indexOf('const handlePublish'), source.indexOf('const onAddFiles'));
  assert.match(publish, /onPublished\?\.\(response\)/);
  assert.match(publish, /onClose\?\.\(\)/);
});
