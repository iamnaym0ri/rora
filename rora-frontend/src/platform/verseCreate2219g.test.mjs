// Release 2.2.19g (owner, 16 Nov): pictures checked against the server's limits before anything is sent (a Verse
// banner GIF the server refused made creation fail as "connection dropped"), and the completion page's explanations.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { VERSE_IMAGE_LIMITS, gifInfo, imageProblem, pngInfo } from '../pages/verseAssembly/verseImageCheck.js';
import { resultDecisions, resultSections } from '../pages/verseAssembly/assemblyExplanations.js';

function gif(frames, width = 10, height = 10) {
  const bytes = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, width & 255, width >> 8, height & 255, height >> 8, 0x00, 0, 0];
  for (let index = 0; index < frames; index += 1) {
    bytes.push(0x21, 0xf9, 4, 0, 0, 0, 0, 0); // graphic control extension
    bytes.push(0x2c, 0, 0, 0, 0, width & 255, width >> 8, height & 255, height >> 8, 0x00);
    bytes.push(2, 2, 0x4c, 0x01, 0); // LZW min size, one data sub-block, terminator
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

function png({ width = 20, height = 10, animated = false } = {}) {
  const chunk = (type, data = []) => [0, 0, 0, data.length, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
  const ihdr = [0, 0, (width >> 8) & 255, width & 255, 0, 0, (height >> 8) & 255, height & 255, 8, 6, 0, 0, 0];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', ihdr),
    ...(animated ? chunk('acTL', [0, 0, 0, 2, 0, 0, 0, 0]) : []), ...chunk('IDAT', [0]), ...chunk('IEND')]);
}

test('a GIF frames and size are read from its bytes', () => {
  assert.deepEqual(gifInfo(gif(3, 300, 200)), { width: 300, height: 200, frames: 3 });
  assert.equal(gifInfo(gif(150)).frames, 150);
  assert.equal(gifInfo(new Uint8Array([1, 2, 3])), null);
});

test('an animated PNG is recognised', () => {
  assert.deepEqual(pngInfo(png({ width: 640, height: 480 })), { width: 640, height: 480, animated: false });
  assert.equal(pngInfo(png({ animated: true })).animated, true);
});

test('pictures the server would refuse get one plain sentence naming the picture and the limit', () => {
  assert.equal(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 1000, info: { width: 480, height: 270, frames: 40 } }), null);
  // Release 2.2.19i: up to 256 frames within a 48 Mi pixel cap (every frame counted), measured on the server.
  assert.equal(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 1000, info: { width: 320, height: 180, frames: 256 } }), null);
  assert.equal(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 1000, info: { width: 736, height: 414, frames: 165 } }), null);
  assert.match(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 1000, info: { width: 736, height: 414, frames: 166 } }), /too large to process: 166 frames/);
  assert.match(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 1000, info: { width: 480, height: 270, frames: 257 } }), /^The Verse banner has 257 frames\. Rora takes GIFs with up to 256 frames/);
  assert.match(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 1000, info: { width: 320, height: 180, frames: 350 } }),
    /^The Verse banner has 350 frames\. Rora takes GIFs with up to 256 frames/);
  assert.match(imageProblem({ label: 'The hero image', type: 'image/jpeg', size: VERSE_IMAGE_LIMITS.maxBytes + 1, info: null }), /^The hero image is 12\.0 MB/);
  assert.match(imageProblem({ label: 'The background image', type: 'image/png', size: 10, info: { width: 9000, height: 100, frames: 1 } }), /9,000 × 100 pixels/);
  assert.match(imageProblem({ label: 'The Verse banner', type: 'image/gif', size: 10, info: { width: 1000, height: 1000, frames: 80 } }), /too large to process: 80 frames/);
  assert.match(imageProblem({ label: 'The background image', type: 'image/png', size: 10, info: { width: 10, height: 10, frames: 1, animatedPng: true } }), /animated PNG/);
  assert.match(imageProblem({ label: 'The hero image', type: 'image/heic', size: 10, info: null }), /file type/);
});

test('the completion page explains from the server sentences, else from its choices', () => {
  const explained = { explanations: {
    decisions: [{ key: 'kind', title: 'Kind of Verse', choice: 'Reader', why: 'You described long essays people sit down to read.' }],
    sections: [{ label: 'Field notes', purpose: 'Short dispatches from the coast.', why: 'You mentioned survey trips.' }],
  } };
  assert.deepEqual(resultDecisions(explained), [{ key: 'kind', title: 'Kind of Verse', choice: 'Reader', why: 'You described long essays people sit down to read.' }]);
  assert.deepEqual(resultSections(explained), [{ label: 'Field notes', purpose: 'Short dispatches from the coast.', why: 'You mentioned survey trips.' }]);
  const plain = {
    choices: { recipe: { label: 'Reader', reason: 'Writing first.' }, layout: { label: 'Reading Room', summary: 'Calm.' }, preset: { label: 'Quiet Ledger', description: 'Soft.' } },
    summary: { scaffold: [{ label: 'Front page' }, { label: 'Essays' }] },
  };
  assert.deepEqual(resultDecisions(plain).map((entry) => entry.title), ['Kind of Verse', 'Layout', 'Look and feel']);
  assert.deepEqual(resultSections(plain).map((entry) => entry.label), ['Front page', 'Essays']);
});
