import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogQuery, catalogPage, mergeCatalogRows, buildDiscoverShelves, catalogIdentityLabel, catalogInviteOnly } from './verseCatalog.js';
const row = (id, extra = {}) => ({ verse_id: id, name: 'Duplicate', slug: `verse-${id}`, visibility: 'public', ...extra });
test('search/filter parameters use server catalog coordinates', () => {
  assert.deepEqual(catalogQuery('  Quiet  ', 'recipe:reader'), { q: 'Quiet', recipe_key: 'reader' });
  assert.deepEqual(catalogQuery('', 'section:first_generation'), { section: 'first_generation' });
  assert.deepEqual(catalogQuery('', 'legacy'), { template_key: 'legacy' });
  assert.equal(catalogQuery('x'.repeat(80)).q.length, 64);
});
test('pages retain exact IDs, support empty progress and reject unversioned/inconsistent success', () => {
  const response = { catalogVersion: 1, offset: 0, total: 3, nextOffset: 2, verses: [row(1), row(2)] };
  assert.equal(catalogPage(response, 0).nextOffset, 2);
  assert.equal(catalogPage({ ...response, verses: [] }, 0).nextOffset, 2);
  assert.equal(catalogPage({ ...response, offset: 2, nextOffset: null }, 2).nextOffset, null);
  for (const changes of [{ catalogVersion: undefined }, { offset: 1 }, { nextOffset: 0 }, { total: -1 }, { verses: [row('invalid')] }]) assert.throws(() => catalogPage({ ...response, ...changes }, 0));
  assert.deepEqual(mergeCatalogRows([row(1), row(2)], [row(2, { name: 'Updated' }), row(3)]).map(row => [row.verse_id, row.name]), [[1, 'Duplicate'], [2, 'Updated'], [3, 'Duplicate']]);
});
test('uncapped overlapping recipe/access/generation shelves preserve unknowns and duplicate identities', () => {
  const rows = Array.from({ length: 25 }, (_, i) => row(i + 1, { visibility: 'invite_only', recipe_key: 'reader', catalog_generation: 'recipe' }));
  rows.push(row(30, { catalog_generation: 'first_generation' }), row(31, { catalog_generation: 'unknown' }), row(32, { recipe_key: 'retired_recipe', catalog_generation: 'recipe' }));
  const shelves = buildDiscoverShelves(rows);
  assert.equal(shelves.find(s => s.key === 'recipe-reader').rows.length, 25);
  assert.equal(shelves.find(s => s.key === 'invite-only').rows.length, 26);
  assert.deepEqual(shelves.find(s => s.key === 'first-generation').rows.map(r => r.verse_id), [30]);
  assert.ok(shelves.find(s => s.key === 'public-verses').rows.some(r => r.verse_id === 31));
  assert.ok(shelves.find(s => s.key === 'recipe-retired-recipe'));
  assert.notEqual(catalogIdentityLabel(rows[0]), catalogIdentityLabel(rows[1]));
});

test('owner decision includes unlisted in recipe/access sections and prevents first-generation self-join', () => {
  const unlisted = [139,153,219,228,231,234].map(id => row(id, { visibility: 'unlisted', recipe_key: 'reader', catalog_generation: 'recipe' }));
  const legacy = row(5, { catalog_generation: 'first_generation' });
  const shelves = buildDiscoverShelves([...unlisted, legacy]);
  assert.deepEqual(shelves.find(s => s.key === 'public-verses').rows.map(r => r.verse_id), [139,153,219,228,231,234]);
  assert.equal(shelves.find(s => s.key === 'recipe-reader').rows.length, 6);
  assert.equal(catalogInviteOnly(legacy), true);
  assert.equal(catalogInviteOnly(row(6)), false, 'missing recipe is not legacy proof');
});
