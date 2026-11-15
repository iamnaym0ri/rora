// Release 2.2.19c (owner): a DM's shared Verse post Enter deep links to the post; a reader who may join goes to the
// Verse preview, which keeps the post until they join and enter (then lands on it) or leave (then it is gone).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= { location: new URL('https://app.rorasocial.com/main/messages') };
const { pendingPostEntryFor, readPendingPostEntry, sharedPostEnterAction, sharedPostEnterPath } = await import('../main/messages/lib/sharedPostEnter.js');
const { sourceFunction } = await import('../../tests/contracts/cpSourceHarness.mjs');

const POST = '/verse/aesthetics/feed?focusPostId=3529';
const memberRead = { access: 'member', packet: { enterVerseUrl: POST } };
const joinableRead = { access: 'joinable', packet: { enterVerseUrl: POST }, previewPath: '/main/aesthetics/preview' };

test('the server\'s own shape (no surface: /verse/aesthetics?focusPostId=…) is a Verse path', () => {
  // Found on the A16: a member's DM card carried exactly this, and a pattern that needed a surface sent Enter to "open".
  const real = '/verse/aesthetics?focusPostId=4930';
  assert.equal(sharedPostEnterPath({ enterVerseUrl: real }, null), real);
  assert.deepEqual(sharedPostEnterAction({ access: 'member', packet: { enterVerseUrl: real } }, {}), { kind: 'enter', path: real });
  assert.equal(readPendingPostEntry({ pendingPostEntry: { path: real } }).slug, 'aesthetics');
  assert.equal(sharedPostEnterPath({ enterVerseUrl: '/verse/aesthetics' }, null), '/verse/aesthetics');
  assert.equal(sharedPostEnterPath({ enterVerseUrl: '/verses/aesthetics' }, null), null);
  assert.equal(sharedPostEnterPath({ enterVerseUrl: '/verse/' }, null), null);
});

test('the post path is the packet\'s own, then the message\'s, and only ever an in-app Verse path', () => {
  assert.equal(sharedPostEnterPath({ enterVerseUrl: POST }, { enterVerseUrl: '/verse/other/feed' }), POST);
  assert.equal(sharedPostEnterPath({ payload: { actions: [{ key: 'enter_verse', endpoint: POST }] } }, null), POST);
  assert.equal(sharedPostEnterPath(null, { enterVerseUrl: POST }), POST);
  assert.equal(sharedPostEnterPath(null, { navTarget: { enterVerseUrl: POST } }), POST);
  assert.equal(sharedPostEnterPath({ enterVerseUrl: 'https://evil.example/verse/x/feed' }, null), null);
  assert.equal(sharedPostEnterPath({ enterVerseUrl: 'javascript:alert(1)' }, null), null);
  assert.equal(sharedPostEnterPath({ enterVerseUrl: '/main/feed' }, null), null);
  assert.equal(sharedPostEnterPath(null, null), null);
});

test('a member enters at the post; a reader who may join goes to the preview with the post; anything else opens it', () => {
  assert.deepEqual(sharedPostEnterAction(memberRead, {}), { kind: 'enter', path: POST });
  assert.deepEqual(sharedPostEnterAction(joinableRead, {}), { kind: 'preview', path: POST, previewPath: '/main/aesthetics/preview' });
  assert.deepEqual(sharedPostEnterAction({ ...joinableRead, previewPath: '/main/feed' }, {}), { kind: 'open' });
  assert.deepEqual(sharedPostEnterAction({ ...joinableRead, previewPath: null }, { previewPath: '/main/aesthetics/preview' }).kind, 'preview');
  assert.deepEqual(sharedPostEnterAction({ access: 'locked', packet: { enterVerseUrl: POST } }, {}), { kind: 'open' });
  assert.deepEqual(sharedPostEnterAction({ access: 'member', packet: {} }, {}), { kind: 'open' });
});

test('the preview keeps only a safe Verse path, for that Verse only', () => {
  const origin = { path: '/main/messages', state: null };
  const kept = readPendingPostEntry({ pendingPostEntry: { path: POST, origin } });
  assert.deepEqual(kept, { path: POST, slug: 'aesthetics', origin });
  assert.equal(pendingPostEntryFor(kept, 'aesthetics'), kept);
  assert.equal(pendingPostEntryFor(kept, 'goth-club'), null);
  assert.equal(readPendingPostEntry({ pendingPostEntry: { path: 'https://evil.example/verse/aesthetics/feed' } }), null);
  assert.equal(readPendingPostEntry({ pendingPostEntry: { path: '/main/feed' } }), null);
  assert.equal(readPendingPostEntry({ pendingPostEntry: { path: POST, origin: ['x'] } }).origin, null);
  assert.equal(readPendingPostEntry({}), null);
  assert.equal(readPendingPostEntry(null), null);
  assert.equal(readPendingPostEntry({ pendingPostEntry: { path: '/verse/my%20verse/feed' } }).slug, 'my verse');
});

const THREAD = { path: '/main/messages', state: { selectedThreadId: 90, anchor: 'm55' } };
function cardEnter(read, { onOpenPost = () => {}, conversation = THREAD } = {}) {
  const calls = { navigate: [], remembered: [], opened: 0 };
  const location = { pathname: '/main/messages', search: '', state: null };
  const enter = sourceFunction('main/messages/components/SharedFeedPost.jsx', 'enter', {
    sharedPostEnterAction, current: read, sharedContent: {}, location,
    conversationReturn: conversation === null ? undefined : () => conversation,
    navigate: (to, options) => calls.navigate.push({ to, options }),
    buildDeepLinkOrigin: value => ({ path: `${value.pathname}${value.search || ''}`, state: value.state ?? null }),
    rememberDeepLinkOrigin: origin => { calls.remembered.push(origin); return origin; },
    deepLinkDestinationState: origin => ({ roraDeepLinkReturn: origin }),
    onOpenPost: () => { calls.opened += 1; onOpenPost(); },
  });
  enter();
  return calls;
}

test('the card\'s Enter (the real callback): a member lands on the post, returning to this conversation', () => {
  const calls = cardEnter(memberRead);
  assert.equal(calls.navigate.length, 1);
  assert.equal(calls.navigate[0].to, POST);
  // The conversation's own return (its thread and reading place), not the bare list.
  assert.deepEqual(calls.navigate[0].options.state, { roraDeepLinkReturn: THREAD });
  assert.equal(calls.remembered.length, 1);
});

test('the card\'s Enter (the real callback): a non-member goes to the preview, keeping the post, and nothing is remembered yet', () => {
  const calls = cardEnter(joinableRead);
  assert.equal(calls.navigate[0].to, '/main/aesthetics/preview');
  const state = calls.navigate[0].options.state;
  assert.deepEqual(state.versePreviewOrigin, THREAD);
  assert.deepEqual(state.pendingPostEntry, { path: POST, origin: THREAD });
  // Leaving the preview must leave nothing behind, so the conversation is remembered only when the post is entered.
  assert.equal(calls.remembered.length, 0);
});

test('the card\'s Enter (the real callback): no Verse path opens the post instead', () => {
  const calls = cardEnter({ access: 'member', packet: {} });
  assert.equal(calls.navigate.length, 0);
  assert.equal(calls.opened, 1);
});

test('the card\'s Enter (the real callback): without a conversation return it uses the current address', () => {
  const calls = cardEnter(memberRead, { conversation: null });
  assert.deepEqual(calls.navigate[0].options.state, { roraDeepLinkReturn: { path: '/main/messages', state: null } });
});

test('a tap on the card is Enter only inside the Enter button\'s box', () => {
  const tappedEnter = sourceFunction('main/messages/components/SharedFeedPost.jsx', 'tappedEnter', {});
  const root = { querySelector: selector => (selector === '[data-post-enter]'
    ? { getBoundingClientRect: () => ({ left: 260, right: 340, top: 600, bottom: 640, width: 80, height: 40 }) } : null) };
  assert.equal(tappedEnter(root, { clientX: 300, clientY: 620 }), true);
  assert.equal(tappedEnter(root, { clientX: 100, clientY: 620 }), false);
  assert.equal(tappedEnter(root, { clientX: 300, clientY: 700 }), false);
  assert.equal(tappedEnter({ querySelector: () => null }, { clientX: 300, clientY: 620 }), false);
  assert.equal(tappedEnter(root, {}), false);
});

function previewEnter(pendingPostEntry) {
  const calls = [];
  const enterVerse = sourceFunction('pages/VersePreviewPage.jsx', 'enterVerse', {
    preview: { verse: { slug: 'aesthetics', recipe_key: 'aesthetic' }, identity: null, product: null },
    verseEntryIdentity: () => ({ id: 'entry' }), previewDefaultSurface: 'feed', pendingPostEntry, pendingPostEntryFor,
    rememberDeepLinkOrigin: origin => origin, deepLinkDestinationState: (origin, state) => ({ ...state, ...(origin ? { roraDeepLinkReturn: origin } : {}) }),
    navigate: (to, options) => calls.push({ to, options }),
  });
  return { enterVerse, calls };
}

test('the preview\'s enter (the real callback) lands on the kept post for its Verse, else on the Verse as before', () => {
  const kept = readPendingPostEntry({ pendingPostEntry: { path: POST, origin: { path: '/main/messages' } } });
  const withPost = previewEnter(kept);
  withPost.enterVerse('aesthetics', 'feed');
  assert.deepEqual(withPost.calls, [{ to: POST, options: { state: { verseEntry: { id: 'entry' }, roraDeepLinkReturn: { path: '/main/messages' } } } }]);
  const otherVerse = previewEnter(kept);
  otherVerse.enterVerse('goth-club', 'feed');
  assert.equal(otherVerse.calls[0].to, '/verse/goth-club/feed');
  const plain = previewEnter(null);
  plain.enterVerse('aesthetics', null);
  assert.deepEqual(plain.calls, [{ to: '/verse/aesthetics/feed', options: { state: { verseEntry: { id: 'entry' } } } }]);
});
