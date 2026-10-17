import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogQuery, catalogPage, mergeCatalogRows, buildDiscoverShelves, catalogIdentityLabel, catalogInviteOnly, catalogCanSelfJoin } from './verseCatalog.js';
const row = (id, extra = {}) => ({ verse_id: id, name: 'Duplicate', slug: `verse-${id}`, visibility: 'public', catalog_section: 'public', join_mode: 'public', ...extra });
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
  for (const changes of [{ catalogVersion: undefined }, { offset: 1 }, { nextOffset: 0 }, { total: -1 }, { verses: [row('invalid')] }, { verses: [row(1, { catalog_section: undefined })] }, { verses: [row(1, { join_mode: undefined })] }, { verses: [row(1, { join_mode: 'unknown' })] }]) assert.throws(() => catalogPage({ ...response, ...changes }, 0));
  assert.deepEqual(mergeCatalogRows([row(1), row(2)], [row(2, { name: 'Updated' }), row(3)]).map(row => [row.verse_id, row.name]), [[1, 'Duplicate'], [2, 'Updated'], [3, 'Duplicate']]);
});
test('uncapped overlapping recipe/access/generation shelves preserve unknowns and duplicate identities', () => {
  const rows = Array.from({ length: 25 }, (_, i) => row(i + 1, { visibility: 'invite_only', catalog_section: 'invite_only', join_mode: 'invite_only', recipe_key: 'reader', catalog_generation: 'recipe' }));
  rows.push(row(30, { catalog_generation: 'first_generation', catalog_section: 'invite_only', join_mode: 'invite_only' }), row(31, { catalog_generation: 'unknown' }), row(32, { recipe_key: 'retired_recipe', catalog_generation: 'recipe' }));
  const shelves = buildDiscoverShelves(rows);
  assert.equal(shelves.find(s => s.key === 'recipe-reader').rows.length, 25);
  assert.equal(shelves.find(s => s.key === 'invite-only').rows.length, 26);
  assert.deepEqual(shelves.find(s => s.key === 'first-generation').rows.map(r => r.verse_id), [30]);
  assert.ok(shelves.find(s => s.key === 'public-verses').rows.some(r => r.verse_id === 31));
  assert.ok(shelves.find(s => s.key === 'recipe-retired-recipe'));
  assert.notEqual(catalogIdentityLabel(rows[0]), catalogIdentityLabel(rows[1]));
});

test('published fields place all six unlisted entries without changing stored visibility or inferring admission', () => {
  const unlisted = [153,219,228,231,234].map(id => row(id, { visibility: 'unlisted', recipe_key: 'reader', catalog_generation: 'recipe', catalog_section: 'public', join_mode: 'link' }));
  const legacy = row(139, { visibility: 'unlisted', catalog_generation: 'first_generation', catalog_section: 'invite_only', join_mode: 'invite_only' });
  const shelves = buildDiscoverShelves([...unlisted, legacy]);
  assert.deepEqual(shelves.find(s => s.key === 'public-verses').rows.map(r => r.verse_id), [153,219,228,231,234]);
  assert.equal(shelves.find(s => s.key === 'recipe-reader').rows.length, 5);
  assert.deepEqual(shelves.find(s => s.key === 'first-generation').rows.map(r => r.verse_id), [139]);
  assert.deepEqual(shelves.find(s => s.key === 'invite-only').rows.map(r => r.verse_id), [139]);
  assert.equal(catalogInviteOnly(legacy), true);
  assert.equal(catalogCanSelfJoin(legacy), false);
  assert.ok(unlisted.every(r => !catalogCanSelfJoin(r) && r.visibility === 'unlisted'));
});

test('only an explicit public join mode offers direct Join; legacy and unknown rows use authoritative preview', () => {
  assert.equal(catalogCanSelfJoin(row(1)), true);
  assert.equal(catalogCanSelfJoin({ visibility: 'public' }), false);
  assert.equal(catalogCanSelfJoin(row(1, { join_mode: 'future' })), false);
  const privateRow = row(2, { visibility: 'private', catalog_section: 'invite_only', join_mode: 'invite_only' });
  assert.equal(catalogInviteOnly(privateRow), true);
  assert.deepEqual(buildDiscoverShelves([privateRow]).map(s => s.key), ['invite-only']);
  const recipeReclassified = row(3, { visibility: 'invite_only', catalog_generation: 'unknown', catalog_section: 'public', join_mode: 'public' });
  assert.equal(catalogCanSelfJoin(recipeReclassified), true, 'published admission overrides stored metadata');
  assert.deepEqual(buildDiscoverShelves([recipeReclassified]).map(s => s.key), ['public-verses']);
});
