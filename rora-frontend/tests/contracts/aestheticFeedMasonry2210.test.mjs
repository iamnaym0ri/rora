import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TILE_RATIO, clampTileRatio, continuesFeed, knownTileRatio, placeMasonry } from '../../src/verses/aestheticPhone/feedMasonry.js';

const rows = (...ratios) => ratios.map((ratio, index) => ({ id: index + 1, ratio }));
const ids = columns => columns.map(column => column.map(({ item }) => item.id));
const ratioOf = item => item.ratio;

test('tiles go into the shorter column in feed order', () => {
  // 1 is tall (h 2), so 2 and 3 fill the right column before 4 returns left.
  const columns = placeMasonry(rows(0.5, 1, 1, 1), ratioOf, new Map());
  assert.deepEqual(ids(columns), [[1, 4], [2, 3]]);
  assert.deepEqual(columns[0].map(({ index }) => index), [0, 3]);
});

test('placed tiles keep their column when more load and when sizes become known', () => {
  const placed = new Map();
  const first = rows(1, 1, 1, 1);
  assert.deepEqual(ids(placeMasonry(first, ratioOf, placed)), [[1, 3], [2, 4]]);
  // Tile 1 turns out tall (h 1.67): 1-4 stay put; 5 goes right (2 < 2.67), then 6 left (2.67 < 3).
  const grown = [{ id: 1, ratio: 0.6 }, ...first.slice(1), { id: 5, ratio: 1 }, { id: 6, ratio: 1 }];
  assert.deepEqual(ids(placeMasonry(grown, ratioOf, placed)), [[1, 3, 6], [2, 4, 5]]);
});

test('a continuing feed keeps placements; a replaced or reordered one does not', () => {
  const a = { id: 'a' }, b = { id: 'b' }, c = { id: 'c' }, d = { id: 'd' };
  assert.equal(continuesFeed([], [a, b]), true);
  assert.equal(continuesFeed([a, b], [a, b, c]), true);
  assert.equal(continuesFeed([a, b, c], [a, c, d]), true); // b hidden, d appended
  assert.equal(continuesFeed([a, b], [c, d]), false);
  assert.equal(continuesFeed([a, b], [b, a]), false);
  assert.equal(continuesFeed([a, b], [c, a, b]), false); // prepended
});

test('tile shapes are clamped and read from known dimensions', () => {
  assert.equal(clampTileRatio(1000, 4000), 0.6);
  assert.equal(clampTileRatio(4000, 1000), 1.25);
  assert.equal(clampTileRatio(800, 1000), 0.8);
  assert.equal(clampTileRatio(0, 10), null);
  assert.equal(knownTileRatio({ media: JSON.stringify([{ url: 'x', width: 1000, height: 1000 }]) }), 1);
  assert.equal(knownTileRatio({ metadata: { seedAsset: { width: 1200, height: 1500 } } }), 0.8);
  assert.equal(knownTileRatio({ media: [{ url: 'x' }] }), null);
  assert.equal(DEFAULT_TILE_RATIO, 0.8);
});
