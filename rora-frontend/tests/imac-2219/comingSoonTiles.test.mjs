// Release 2.2.19 (owner item 18): Steam is not a coming-soon connection; a Steam account Discord verified still shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildComingSoonTiles } from '../../src/main/profileActivity/lib/comingSoonTiles.js';

const serverCatalog = ['discord:available', 'steam:planned', 'spotify:planned', 'xbox:planned', 'playstation:planned', 'youtube:planned']
  .map(row => { const [key, status] = row.split(':'); return { key, label: key[0].toUpperCase() + key.slice(1), status, description: 'Coming soon' }; });

test('Steam is not offered as coming soon, whether the server still lists it or not', () => {
  for (const catalog of [serverCatalog, []]) {
    const tiles = buildComingSoonTiles(catalog, []);
    assert.equal(tiles.some(tile => tile.key === 'steam'), false);
    assert.ok(tiles.length > 0);
    assert.ok(tiles.every(tile => !tile.unlocked));
  }
});

test('a Steam account Discord verified still shows, first, as verified', () => {
  const tiles = buildComingSoonTiles(serverCatalog, ['steam']);
  assert.equal(tiles[0].key, 'steam');
  assert.equal(tiles[0].unlocked, true);
  assert.equal(tiles[0].description, 'Verified via Discord');
  assert.equal(tiles[0].label, 'Steam');
  assert.equal(buildComingSoonTiles([], ['steam'])[0].label, 'Steam');
});

test('the other placeholders are as before', () => {
  assert.deepEqual(buildComingSoonTiles(serverCatalog, []).map(tile => tile.key), ['spotify', 'xbox', 'playstation', 'youtube']);
});
