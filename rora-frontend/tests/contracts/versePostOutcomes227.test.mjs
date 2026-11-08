import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readVersePostOutcomes, appendVersePostOutcomes } from '../../src/commands/pages/versePostOutcomes.js';
const samples = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/verse-post-outcome-log-2026-11-08.3.json', import.meta.url))).fixtures.owner;

test('487 keyset pages from real-handler fixtures, stable tie group and entry.id deduplication', async () => {
  let entries = [], cursor = null;
  for (const name of ['page1', 'page2', 'page3']) {
    const page = await readVersePostOutcomes({ get: async (url, config) => {
      assert.equal(url, '/verses/77/admin/audit');
      assert.deepEqual(config.params, { kind: 'post_outcomes', limit: 25, ...(cursor ? { cursor } : {}) });
      return { data: samples[name].body };
    } }, 77, cursor);
    entries = appendVersePostOutcomes(entries, page.entries);
    assert.deepEqual(appendVersePostOutcomes(entries, page.entries), entries, 'overlap cannot duplicate entries');
    cursor = page.nextCursor;
  }
  assert.equal(entries.length, 5); assert.equal(cursor, null);
  assert.equal(new Set(entries.map(row => row.id)).size, 5);
});
test('487 empty is available, unreadable is an error, and bad/cycling cursor shape fails closed', async () => {
  const read = audit => readVersePostOutcomes({ get: async () => ({ data: { audit } }) }, 77, 'cursor');
  assert.deepEqual((await read(samples.emptyList.body.audit)).entries, []);
  for (const audit of [samples.unavailable.body.audit, {}, { available: true, entries: [], nextCursor: 'cursor' },
    { available: true, entries: [{ id: 4, summary: 'bad identity' }], nextCursor: null }]) {
    await assert.rejects(read(audit));
  }
});
for (const name of ['deniedMember', 'deniedOtherVerseOwner', 'deniedFormerOwner', 'deniedSignedOut', 'unknownVerse', 'invalidCursor']) {
  test(`487 ${name}: typed server rejection propagates to the authority boundary`, async () => {
    const sample = samples[name], error = { response: { status: sample.status, data: sample.body } };
    await assert.rejects(readVersePostOutcomes({ get: async () => { throw error; } }, 77, null), value => value === error);
  });
}
