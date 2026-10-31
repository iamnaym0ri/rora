import test from 'node:test';
import assert from 'node:assert/strict';
import { externalHttp, externalHttps } from '../platform/urlPolicy.js';
import { resourceOpenTarget } from './channelResourceShelf.js';
import { buildCreateResourcePayload, createVerseResourcesClient } from './verseResourcesCore.js';
import { openResourceUrl } from './resourceNavigation.js';

const refused = [
  'javascript:void(0)', 'JaVaScRiPt:void(0)', 'java\nscript:void(0)',
  'data:text/plain,fixture', 'file:///fixture', 'blob:https://example.invalid/fixture',
  'intent://fixture', 'mailto:test@example.invalid', '//example.invalid/file', '/file',
  'https://user:pass@example.invalid/file', 'http://user@example.invalid/file',
  'https://example.invalid/with space', 'https://example.invalid/\u007f',
  'https://example.invalid\\other', 'https://', '', null,
];

for (const [index, url] of refused.entries()) {
  test(`resource policy refuses unsafe URL case ${index + 1} at projection and navigation`, () => {
    assert.equal(externalHttp(url), null);
    assert.deepEqual(resourceOpenTarget({ resourceType: 'link', url }), { kind: 'none' });
    assert.equal(openResourceUrl(url), false);
  });
}

test('new links fail before transport; HTTP(S) retains exact cleaned request identity', async () => {
  const calls = [];
  const client = createVerseResourcesClient({ post: async (...args) => { calls.push(args); return { data: { ok: true } }; } });
  for (const url of refused) {
    await assert.rejects(client.createResource(1, { resource_type: 'link', title: 'Fixture', url }, 'operation-fixture'));
  }
  assert.equal(calls.length, 0);
  for (const url of ['https://example.invalid/file?sig=fixture%2Bvalue&n=1#part', 'http://example.invalid/file']) {
    await client.createResource(1, { resource_type: 'link', title: 'Fixture', url: ` ${url} ` }, 'operation-fixture');
    assert.equal(calls.at(-1)[1].url, url);
    assert.equal(calls.at(-1)[2].headers['Idempotency-Key'], 'operation-fixture');
    assert.equal(resourceOpenTarget({ resourceType: 'link', url }).url, url);
  }
  assert.equal(externalHttps('http://example.invalid/file'), null, 'native HTTPS-only policy remains strict');
});

test('private files still require fresh authorized access; unsafe public bytes never become a direct target', () => {
  const privateFile = { resourceType: 'pdf', storage: { isPrivate: true, publicUrl: 'https://example.invalid/leak' } };
  assert.deepEqual(resourceOpenTarget(privateFile), { kind: 'access', fileBacked: true, accessMode: 'private' });
  assert.deepEqual(resourceOpenTarget({ resourceType: 'pdf', storage: { publicUrl: 'file:///fixture' } }), { kind: 'none', fileBacked: true });
  assert.equal(resourceOpenTarget({ resourceType: 'pdf', storage: { publicUrl: 'data:,fixture', objectKey: 'fixture' } }).kind, 'access');
  assert.equal(resourceOpenTarget({ resourceType: 'pdf', storage: { publicUrl: 'https://example.invalid/file' } }).kind, 'url');
  assert.deepEqual(resourceOpenTarget({ resourceType: 'text', metadata: { body: 'ordinary note' } }), { kind: 'text', body: 'ordinary note' });
  assert.equal(buildCreateResourcePayload({ resource_type: 'text', title: 'Note', body: 'ordinary note' }).metadata.body, 'ordinary note');
});

test('signed-response navigation validates again and opens with no opener or referrer', () => {
  const previous = globalThis.window;
  const opened = [];
  globalThis.window = { open: (...args) => opened.push(args) };
  try {
    for (const url of refused) assert.equal(openResourceUrl(url), false);
    assert.equal(opened.length, 0);
    assert.equal(openResourceUrl('https://example.invalid/file?sig=fixture%2Bvalue'), true);
    assert.deepEqual(opened, [['https://example.invalid/file?sig=fixture%2Bvalue', '_blank', 'noopener,noreferrer']]);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
