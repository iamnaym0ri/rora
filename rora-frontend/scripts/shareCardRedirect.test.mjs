import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/share-card-redirect.js', import.meta.url), 'utf8');
function redirects(destination, current = 'https://app.rorasocial.com/s/post/9') {
  const calls = [];
  runInNewContext(source, {
    URL, Set,
    document: { querySelector: () => destination == null ? null : { content: destination } },
    location: { href: current, origin: new URL(current).origin, replace: value => calls.push(value) },
  });
  return calls;
}

test('canonical share types, slugs and approved alternate web origin keep the non-looping handoff', () => {
  for (const path of ['/s/post/9', '/s/verse-post/9/title', '/s/verse/9', '/s/profile/fixture.member', '/s/profile/fixture%2Emember/title']) {
    const target = `https://rorasocial.com${path}?rora_web=1`;
    assert.deepEqual(redirects(target), [target]);
  }
  assert.deepEqual(redirects('https://app.rorasocial.com/s/post/9?rora_web=1', 'https://app.rorasocial.com/s/post/9?rora_web=1'), []);
});

test('share metadata cannot redirect to foreign, active, credentialed, non-share or looping destinations', () => {
  for (const target of [null, '', 'not a URL', 'javascript:void(0)', 'https://unlisted.invalid/s/post/9?rora_web=1',
    'https://app.rorasocial.com.unlisted.invalid/s/post/9?rora_web=1', 'https://user:pass@app.rorasocial.com/s/post/9?rora_web=1',
    'http://app.rorasocial.com/s/post/9?rora_web=1', 'https://app.rorasocial.com/login?rora_web=1',
    'https://app.rorasocial.com/s/post/9', 'https://app.rorasocial.com/s/post/9?rora_web=1#fragment',
    'https://app.rorasocial.com/s/post/0?rora_web=1', 'https://app.rorasocial.com/s/post/9/slug/extra?rora_web=1']) {
    assert.deepEqual(redirects(target), [], String(target));
  }
});
