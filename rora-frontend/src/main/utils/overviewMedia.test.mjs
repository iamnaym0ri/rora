import test from 'node:test';
import assert from 'node:assert/strict';
import { overviewMediaSources } from './overviewMedia.js';
test('C-13.1 canonical descriptor wins over stale banner/hero and is bound to the exact Verse', () => {
  const row = { verseId: 145, browseAnimationUrl: 'stale.gif', heroImageUrl: 'stale.jpg' };
  const payload = descriptor => ({ verseId: 145, identity: { carouselBackground: descriptor, browseAnimationUrl: 'stale.gif', heroImageUrl: 'own.jpg' } });
  assert.deepEqual(overviewMediaSources(row, payload({ kind: 'banner', src: 'original.gif' })), { banner: 'original.gif', hero: '' });
  assert.deepEqual(overviewMediaSources(row, payload({ kind: 'hero', src: 'canonical.jpg' })), { banner: '', hero: 'canonical.jpg' });
  assert.deepEqual(overviewMediaSources(row, payload({ kind: 'black', src: null })), { banner: '', hero: '' });
  assert.deepEqual(overviewMediaSources(row, payload(null)), { banner: '', hero: '' });
});
test('exact Verse projection supplies original animation and hero; no profile/search/template substitution', () => {
  const row = { verseId: 219, browseAnimationUrl: 'old.gif', heroImageUrl: 'old.jpg', profileData: { banner: 'account.gif' } };
  assert.deepEqual(overviewMediaSources(row, { verseId: 219, identity: { browseAnimationUrl: 'original.gif', heroImageUrl: 'hero.jpg' } }), { banner: 'original.gif', hero: 'hero.jpg' });
  assert.deepEqual(overviewMediaSources(row, { verseId: 218, identity: { browseAnimationUrl: 'wrong.gif' } }), { banner: 'old.gif', hero: 'old.jpg' });
  assert.deepEqual(overviewMediaSources({ verseId: 219, searchImageUrl: 'thumbnail.jpg', profileData: { banner: 'account.gif' } }, null), { banner: '', hero: '' });
});
test('explicit removal wins over stale row; missing projection can use only same row config', () => {
  const row = { verseId: 219, browseAnimationUrl: 'old.gif', heroImageUrl: 'old.jpg' };
  assert.deepEqual(overviewMediaSources(row, { verseId: '219', identity: { browseAnimationUrl: null, heroImageUrl: null } }), { banner: '', hero: '' });
  assert.deepEqual(overviewMediaSources({ verseId: 219, showcase: { browseAnimationUrl: 'configured.gif', heroImageUrl: 'hero.jpg' } }), { banner: 'configured.gif', hero: 'hero.jpg' });
  assert.deepEqual(overviewMediaSources({ verseId: 219 }, { identity: { browseAnimationUrl: 'unbound.gif' } }), { banner: '', hero: '' });
});
