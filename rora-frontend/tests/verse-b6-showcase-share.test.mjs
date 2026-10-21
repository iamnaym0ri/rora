import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicShowcaseShareUrl } from '../src/blocks/features/showcase/showcaseShare.js';

test('anonymous share uses a server-resolved canonical Verse identity and work id', () => {
  const wall = 'https://rorasocial.com/s/verse/990701/atelier';
  assert.equal(publicShowcaseShareUrl(wall, 'wall'), wall);
  assert.equal(publicShowcaseShareUrl(wall, 'work', '8101'), 'https://rorasocial.com/s/verse-post/8101');
  for (const source of [null, 'https://localhost/s/verse/1', 'https://example.com/s/verse/1', 'https://rorasocial.com/showcase/atelier']) {
    assert.equal(publicShowcaseShareUrl(source, 'wall'), null);
  }
  for (const id of ['slug', '../1', '0', '', undefined]) assert.equal(publicShowcaseShareUrl(wall, 'work', id), null);
});
