import test from 'node:test';
import assert from 'node:assert/strict';
import { lookIntoWorkCoordinate as coordinate, lookIntoWorkProjection as project } from '../messages/lib/lookIntoWorkPreview.js';
const target = { surfaceKind: 'work_discussion', recipeKey: 'showcase_wall', verseId: 9, workId: 31 };
test('canonical coordinates use explicit native ids and supported recipe only', () => {
  assert.equal(coordinate({ ...target, id: 999, title: 'Duplicate' }).path, '/verses/9/showcase/works/31');
  assert.equal(coordinate({ ...target, recipeKey: 'showcase' }).path, '/verses/9/showcase/works/31');
  assert.equal(coordinate({ ...target, recipeKey: 'reader' }).path, '/verses/9/reader/works/31');
  for (const change of [{ workId: null, id: 31 }, { verseId: null, verseName: '9' }, { workId: '../31' },
    { verseId: '9?x' }, { workId: -1 }, { recipeKey: 'unknown' }, { surfaceKind: 'channel' }, { capabilities: { canPreview: false } }]) {
    assert.equal(coordinate({ ...target, ...change }), null);
  }
});
test('mismatched work or explicit Verse cannot render media', () => {
  const key = coordinate(target);
  for (const work of [null, {}, { id: 32 }, { id: 31, verseId: 10 }]) assert.equal(project(key, work), null);
});
test('Showcase preserves canonical image descriptor and metadata without inventing a resource URL', () => {
  const image = { kind: 'resource', src: '/verses/9/showcase/works/31/image', width: 200, height: 100 };
  const work = project(coordinate(target), { id: 31, showcase: { title: 'Same name', medium: 'Ink', year: '2026', coverResourceId: 'secret-resource' }, image });
  assert.equal(work.title, 'Same name'); assert.equal(work.kicker, 'Ink · 2026'); assert.equal(work.image, image);
  assert.equal(project(coordinate(target), { id: 31, showcase: { coverResourceId: 'secret' } }).image.kind, 'unavailable');
});
test('Reader preserves authorized media and text projection without inferring cover URLs', () => {
  const key = coordinate({ ...target, recipeKey: 'reader' });
  const media = [{ type: 'image/png', url: 'https://media.invalid/same-object.png' }];
  const work = project(key, { id: 31, body: 'Long text', reader: { title: 'Reader title', excerpt: 'Short text', topic: 'Topic', coverResourceId: 'unresolved' }, media });
  assert.equal(work.title, 'Reader title'); assert.equal(work.detail, 'Short text'); assert.equal(work.media, media); assert.equal(work.image, undefined);
});
