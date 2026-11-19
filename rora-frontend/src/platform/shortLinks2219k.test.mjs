// Release 2.2.19k (owner, 19 Nov): short share links on post., invite. and profile.rorasocial.com.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shortLinkPath, parseInternalDestination } from './urlPolicy.js';
import { postShareUrl, verseShareUrl, profileShareUrl } from './shareLinks.js';

const SITE = 'https://app.rorasocial.com';

test('the builders make the owner\'s link shapes', () => {
  assert.equal(postShareUrl(123), 'https://post.rorasocial.com/123');
  assert.equal(verseShareUrl({ slug: 'The-Salt-Line' }), 'https://invite.rorasocial.com/the-salt-line');
  assert.equal(verseShareUrl({ slug: '/verse/the-salt-line' }), 'https://invite.rorasocial.com/the-salt-line');
  assert.equal(verseShareUrl({ verseId: 318 }), 'https://rorasocial.com/s/verse/318'); // no address: the old link
  assert.equal(profileShareUrl('@rora'), 'https://profile.rorasocial.com/rora');
  assert.equal(postShareUrl(''), null);
  assert.equal(profileShareUrl(''), null);
});

test('each short link maps onto one route the app already accepts', () => {
  assert.equal(shortLinkPath('https://post.rorasocial.com/123'), '/s/verse-post/123');
  assert.equal(shortLinkPath('https://invite.rorasocial.com/the-salt-line'), '/verse/the-salt-line');
  assert.equal(shortLinkPath('https://invite.rorasocial.com/aB3dE5gH9k/the-salt-line'), '/join/aB3dE5gH9k');
  assert.equal(shortLinkPath('https://profile.rorasocial.com/rora.user_1'), '/profile/rora.user_1');
  for (const [link, path] of [
    ['https://post.rorasocial.com/123', '/s/verse-post/123'],
    ['https://invite.rorasocial.com/the-salt-line', '/verse/the-salt-line'],
    ['https://profile.rorasocial.com/rora', '/profile/rora'],
  ]) assert.equal(parseInternalDestination(link, SITE), path);
});

test('nothing else on those hosts is a destination', () => {
  for (const link of [
    'https://post.rorasocial.com/', 'https://post.rorasocial.com', 'https://invite.rorasocial.com/',
    'https://profile.rorasocial.com/', 'https://post.rorasocial.com/abc', 'https://post.rorasocial.com/0',
    'https://post.rorasocial.com/12/34', 'https://invite.rorasocial.com/short/the-salt-line',
    'https://invite.rorasocial.com/-bad-',
    'https://profile.rorasocial.com/a/b', 'https://profile.rorasocial.com/%2e%2e',
    'http://post.rorasocial.com/123', 'https://post.rorasocial.com:444/123', 'https://evil.com/123',
    'https://post.rorasocial.com.evil.com/123', 'https://user@post.rorasocial.com/123', 'https://post.rorasocial.com/123#x',
  ]) assert.equal(shortLinkPath(link), null, link);
});

test('the old links still parse', () => {
  assert.equal(parseInternalDestination('https://rorasocial.com/s/verse-post/123', SITE, ['https://rorasocial.com']), '/s/verse-post/123');
  assert.equal(parseInternalDestination('https://rorasocial.com/join/tok', SITE, ['https://rorasocial.com']), '/join/tok');
});
