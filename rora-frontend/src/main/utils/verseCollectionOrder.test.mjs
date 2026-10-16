import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVerseCollectionComparator, sortCompleteVerseCollection } from './verseCollectionOrder.js';

const rows = [
  { identity: 'verse:20', name: 'zulu', isDefault: true, isFavourite: true, favouritedAt: '2026-10-12T00:00:00Z' },
  { identity: 'verse:3', name: 'Zulu', isFavourite: true, favouritedAt: '2026-10-10T00:00:00Z' },
  { identity: 'verse:4', name: 'Alpha', isFavourite: true, favouritedAt: '2026-10-11T00:00:00Z' },
  { identity: 'verse:6', name: 'legacy', isFavourite: true },
  { identity: 'verse:7', name: 'Legacy', isFavourite: true, favouritedAt: 'invalid' },
  { identity: 'verse:2', name: 'quiet machines' },
  { identity: 'verse:1', name: 'Quiet Machines', isPinned: true },
  { identity: 'verse:8', name: 'Apple' },
];
const ids = values => values.map(row => row.identity);
test('joined: default once, earliest favourites, legacy favourites, alphabetical rest and exact ID ties', () => {
  const input = [...rows, rows[0]];
  assert.deepEqual(ids(sortCompleteVerseCollection(input, { complete: true, locale: 'en' })), ['verse:20', 'verse:3', 'verse:4', 'verse:6', 'verse:7', 'verse:8', 'verse:1', 'verse:2']);
  assert.equal(input.length, 9);
});
test('owned ignores default priority; pins do not outrank alphabetical order', () => {
  assert.deepEqual(ids(sortCompleteVerseCollection(rows, { complete: true, collection: 'owned', locale: 'en' })), ['verse:3', 'verse:4', 'verse:20', 'verse:6', 'verse:7', 'verse:8', 'verse:1', 'verse:2']);
});
test('timestamp ties use case-insensitive locale name then deterministic canonical ID', () => {
  const values = rows.map(row => ({ ...row, isDefault: false, isFavourite: true, favouritedAt: 0 }));
  assert.deepEqual(ids(sortCompleteVerseCollection(values, { complete: true, locale: 'en' })), ['verse:4', 'verse:8', 'verse:6', 'verse:7', 'verse:1', 'verse:2', 'verse:20', 'verse:3']);
  const accented = [{ identity: 'v:a', name: 'Älg' }, { identity: 'v:z', name: 'Zoo' }];
  assert.equal(sortCompleteVerseCollection(accented, { complete: true, locale: 'sv' })[0].name, 'Zoo');
  assert.equal(sortCompleteVerseCollection(accented, { complete: true, locale: 'de' })[0].name, 'Älg');
});
test('comparison stays transitive for dated/undated favourites and duplicate names', () => {
  for (const collection of ['joined', 'owned']) {
    const compare = buildVerseCollectionComparator({ collection, locale: 'en' });
    for (const a of rows) for (const b of rows) for (const c of rows) {
      if (compare(a, b) <= 0 && compare(b, c) <= 0) assert.ok(compare(a, c) <= 0);
    }
    assert.deepEqual(ids([...rows].reverse().sort(compare)), ids([...rows].sort(compare)));
  }
});
test('full collection opt-in and canonical identity required before integration', () => {
  for (const complete of [undefined, false, 'true']) assert.throws(() => sortCompleteVerseCollection(rows, { complete }), /complete collection/);
  assert.throws(() => sortCompleteVerseCollection([{ name: 'Duplicate' }], { complete: true }), /identity/);
  assert.throws(() => buildVerseCollectionComparator({ collection: 'discover' }));
});
