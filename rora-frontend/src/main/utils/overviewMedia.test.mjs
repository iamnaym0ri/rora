import test from 'node:test';
import assert from 'node:assert/strict';
import { overviewMediaSources } from './overviewMedia.js';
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
