import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
import { createVerseTitleCache } from './verseTitleCache.js';

test('compiled title reuse rejects older reads and previous sessions, never caches persona data', () => {
  const boundary = createSessionBoundary(); boundary.reset(30);
  const cache = createVerseTitleCache(boundary);
  const earlier = cache.capture(30), later = cache.capture(30);
  later({ 20: { recipeKey: 'reader', identity: { nativeFontFamily: 'Spectral', name: 'private title' }, viewer: { secret: true } } });
  earlier({ 20: { identity: { nativeFontFamily: 'old' } } });
  assert.equal(cache.get(30, 20).identity.nativeFontFamily, 'Spectral');
  assert.equal(cache.get(30, 20).identity.name, undefined);
  assert.equal(cache.get(30, 20).viewer, undefined);
  assert.equal(cache.get(28, 20), null);
  const oldSession = cache.capture(30);
  boundary.reset(28); oldSession({20:{identity:{nativeFontFamily:'old account'}}});
  assert.equal(cache.get(28, 20), null);
  boundary.reset(30); oldSession({20:{identity:{nativeFontFamily:'same account old generation'}}});
  assert.equal(cache.get(30, 20), null);
  cache.capture(30)({20:{identity:{nativeFontFamily:'new'}}});
  cache.capture(30)({}); assert.equal(cache.get(30,20),null);
});
