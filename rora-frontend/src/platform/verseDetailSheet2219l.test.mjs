// Release 2.2.19l (owner, 20 Nov): the Verse overlay a card's tap opens. The real components run with their imports
// injected (tests/contracts/cpSourceHarness.mjs); no DOM, store or network. Device checks cover the look.
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';

const h = React.createElement;
const stubs = {
  React,
  VERSE_DETAIL_TITLE_ID: 'main-verses-mobile-detail-title',
  VerseDescription: ({ as: Tag = 'p', className }) => h(Tag, { className }, 'About this Verse'),
  VerseDetailLike: ({ verseId, likedWithoutId }) => h('button', { className: 'like-stub', 'data-verse-id': verseId, 'data-liked': String(likedWithoutId) }),
  VerseDetailLikeArea: ({ verseId }) => h('span', { className: 'like-area-stub', 'data-verse-id': verseId }),
  VerseFavouriteIcon: ({ active }) => h('svg', { 'data-active': String(active) }),
  NativeVerseTitle: ({ as: Tag = 'span', packet: _packet, children, ...rest }) => h(Tag, rest, children),
  verseDisplayPacket: raw => raw,
};
const Content = sourceFunction('main/verses/VerseDetailSheetContent.jsx', 'VerseDetailSheetContent', stubs);
// The real shared hook of the heart and the double-tap layer, over an injected engagement model.
const overlayLike = model => sourceFunction('main/engagement/VerseDetailLike.jsx', 'useOverlayLike', { useVerseEngagement: () => model });
const Backdrop = ({ className, image, children }) => h('div', { className, 'data-image': image || '' }, children);

function hubActions(descriptor, calls) {
  // The Hub's own action list (VersesSection buildVerseActions), as it is built for each kind.
  const out = [{ key: 'open', label: descriptor.joined ? 'Enter' : 'Preview', variant: 'primary',
    unavailable: descriptor.joined && descriptor.comingSoon, onClick: () => calls.push(descriptor.joined ? 'enter' : 'preview') }];
  if (descriptor.joined) {
    out.push({ key: 'preview', label: 'Preview', onClick: () => calls.push('preview') });
    out.push({ key: 'fav', label: 'Favourite', disabled: false, onClick: () => calls.push('favourite') });
  }
  out.push({ key: 'like', label: 'Like', onClick: () => calls.push('like-text') });
  if (descriptor.kind === 'rec') out.push({ key: 'dismiss', label: 'Not interested', onClick: () => calls.push('dismiss') });
  return out;
}

function render(descriptor, extra = {}) {
  const calls = [];
  const closes = [];
  const props = { descriptor, actions: hubActions(descriptor, calls), Backdrop, verseId: descriptor.verseId, liked: false,
    onLike: () => calls.push('like'), onClose: () => closes.push('close'), ...extra };
  return { html: renderToStaticMarkup(h(Content, props)), tree: Content(props), calls, closes };
}

const controls = html => [...html.match(/<div class="main-verse-detail-controls">([\s\S]*?)<\/div><div class="main-verse-detail-copy">/)[1]
  .matchAll(/<button[^>]*class="([^"]+)"[^>]*>([^<]*)/g)].map(([, cls, text]) => text || cls.split(' ')[0]);

function find(node, test) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const child of node) { const hit = find(child, test); if (hit) return hit; } return null; }
  if (test(node)) return node;
  return find(node.props?.children, test);
}

const joined = { kind: 'joined', verseKey: 'aesthetic', verseId: 1, title: 'Aesthetic Verse', heroImage: '/hero.jpg',
  joined: true, favourited: false, comingSoon: false, raw: { verseId: 1 } };
const browse = { kind: 'browse', verseKey: 'art-my', verseId: 330, title: 'Art.my', heroImage: '/art.jpg',
  joined: false, raw: { verseId: 330 } };

test('joined: Enter, Preview, the like, the favourite, in one row on the picture', () => {
  const { html } = render(joined);
  assert.deepEqual(controls(html), ['Enter', 'Preview', 'like-stub', 'main-verses-mobile-favourite']);
  assert.match(html, /^<div class="main-verse-detail-media" data-image="\/hero.jpg"><span class="like-area-stub" data-verse-id="1"><\/span><div class="main-verse-detail-controls">/,
    'the double-tap layer covers the picture under the controls');
  assert.match(html, /<h2 id="main-verses-mobile-detail-title" class="main-verse-detail-title">Aesthetic Verse<\/h2><p class="main-verse-detail-desc">/);
  assert.doesNotMatch(html, />(Like|Unlike|Favourite|Remove favourite)</, 'no text Like or Favourite buttons are left');
});

test('not joined: Preview and the like only', () => {
  const { html } = render(browse);
  assert.deepEqual(controls(html), ['Preview', 'like-stub']);
  assert.match(html, /data-verse-id="330"/);
  assert.doesNotMatch(html, /main-verses-mobile-favourite|>Enter</);
});

test('a recommendation keeps Not interested, under the description', () => {
  const { html, calls, tree } = render({ ...browse, kind: 'rec' });
  assert.match(html, /<p class="main-verse-detail-desc">About this Verse<\/p><button type="button" class="main-verse-detail-dismiss">Not interested<\/button>/);
  find(tree, node => node.props?.className === 'main-verse-detail-dismiss').props.onClick();
  assert.deepEqual(calls, ['dismiss']);
});

test('the primary pill closes the overlay; Preview on a joined Verse and an unavailable Enter do not', () => {
  const opened = render(joined);
  find(opened.tree, node => node.props?.className === 'main-verse-detail-pill' && node.props.children === 'Enter').props.onClick();
  find(opened.tree, node => node.props?.className === 'main-verse-detail-pill' && node.props.children === 'Preview').props.onClick();
  assert.deepEqual(opened.calls, ['enter', 'preview']);
  assert.deepEqual(opened.closes, ['close'], 'only Enter closes');

  const soon = render({ ...joined, comingSoon: true });
  const enter = find(soon.tree, node => node.props?.className === 'main-verse-detail-pill' && node.props.children === 'Enter');
  assert.equal(enter.props['aria-disabled'], true);
  enter.props.onClick();
  assert.deepEqual(soon.closes, []);

  const browsing = render(browse);
  find(browsing.tree, node => node.props?.className === 'main-verse-detail-pill').props.onClick();
  assert.deepEqual([browsing.calls, browsing.closes], [['preview'], ['close']]);
});

test('the star follows the favourite as the Hub last saved it, then as the card said', () => {
  assert.match(render({ ...joined, favourited: false, isFavourite: true }).html, /class="main-verses-mobile-favourite main-verse-detail-favourite is-on" aria-pressed="true"/);
  assert.match(render({ ...joined, favourited: true }).html, /aria-pressed="true" aria-label="Unfavourite verse"><svg data-active="true">/);
  assert.match(render({ ...joined, favourited: true, isFavourite: false }).html, /aria-pressed="false" aria-label="Favourite verse"><svg data-active="false">/);
});

test('the overlay heart: count on the right, the store state, never pressed before the counts are in', () => {
  const toggles = [];
  const Like = (model, props) => sourceFunction('main/engagement/VerseDetailLike.jsx', 'VerseDetailLike', {
    React,
    useOverlayLike: overlayLike(model),
    VerseLikeIcon: ({ active }) => h('svg', { 'data-active': String(active) }),
    compactCount: value => (value >= 1000 ? `${(value / 1000).toFixed(1)}K` : String(value)),
  })(props);
  const liked = renderToStaticMarkup(Like({ item: { stats: { viewerLiked: true, likeCount: 1234 } } }, { verseId: 1, onToggle: want => toggles.push(want) }));
  assert.match(liked, /^<button type="button" class="main-verse-detail-like is-on" aria-pressed="true" aria-label="Unlike Verse, 1,234 likes"><svg data-active="true"><\/svg><span class="main-verse-detail-like-count" aria-hidden="true">1.2K<\/span><\/button>$/);
  Like({ item: { stats: { viewerLiked: true, likeCount: 3 } } }, { verseId: 1, onToggle: want => toggles.push(want) }).props.onClick();
  Like({ item: { stats: { viewerLiked: false, likeCount: 3 } } }, { verseId: 1, onToggle: want => toggles.push(want) }).props.onClick();
  assert.deepEqual(toggles, [false, true], 'each tap asks for the other state');
  assert.match(renderToStaticMarkup(Like({}, { verseId: 9 })), /disabled="" aria-pressed="false" aria-label="Like Verse"/);
  assert.match(renderToStaticMarkup(Like({}, { verseId: null, likedWithoutId: true })), /^<button type="button" class="main-verse-detail-like is-on" aria-pressed="true" aria-label="Unlike Verse"><svg/);
});

test('a double tap on the picture likes, and on a liked Verse unlikes; it waits for the counts and canLike', () => {
  const area = (model, props) => {
    let options;
    const element = sourceFunction('main/engagement/VerseDetailLike.jsx', 'VerseDetailLikeArea', {
      React,
      useOverlayLike: overlayLike(model),
      useRef: value => ({ current: value }),
      useDoubleTapAction: given => { options = given; return { onDoubleClick: () => given.onDoubleTap() }; },
    })(props);
    return { element, options };
  };
  const toggles = [];
  const ready = liked => ({ item: { stats: { viewerLiked: liked, likeCount: 2 }, viewer: { canLike: true } } });
  const unliked = area(ready(false), { verseId: 4, onToggle: want => toggles.push(want) });
  assert.equal(unliked.options.enabled, true);
  assert.equal(unliked.options.maxDelay, 240);
  assert.equal(unliked.options.onSingleTap, undefined, 'a single tap on the picture does nothing');
  unliked.element.props.onDoubleClick();
  area(ready(true), { verseId: 4, onToggle: want => toggles.push(want) }).element.props.onDoubleClick();
  assert.deepEqual(toggles, [true, false], 'like, then unlike: both ways, unlike a card\'s double tap');
  assert.equal(area({}, { verseId: 4 }).options.enabled, false, 'not before the counts are in');
  assert.equal(area({ item: { stats: {}, viewer: { canLike: false } } }, { verseId: 4 }).options.enabled, false);
  assert.equal(renderToStaticMarkup(unliked.element), '<span class="main-verse-detail-like-area" aria-hidden="true"></span>');
});

test('toggleLike takes the overlay heart\'s direction instead of the Hub row', async () => {
  const sent = [];
  let likes = new Set(['verse:1']);
  const toggleLike = sourceFunction('main/sections/VersesSection.jsx', 'toggleLike', {
    recommendationVerseKey: () => 'aesthetic', recommendationLikeStateKey: () => 'verse:1',
    recommendationLikeRequest: () => ({ url: '/like' }), pendingLikeKeysRef: { current: new Set() },
    positiveVerseId: verse => verse.verseId, likesSet: likes, setLikesSet: next => { likes = typeof next === 'function' ? next(likes) : next; },
    updateRecommendationLikeSet: (current, _verse, liked) => { const out = new Set(current); if (liked) out.add('verse:1'); else out.delete('verse:1'); return out; },
    likeVerseEngagement: async (_user, verseId, options) => { sent.push([verseId, options.want]); return { item: { stats: { viewerLiked: options.want } } }; },
    user: { id: 'viewer' }, confirmRora: () => {}, toast: { error: () => {} },
  });
  await toggleLike({ verseId: 1 }, { want: true });
  assert.deepEqual(sent, [[1, true]], 'the Hub row said liked; the store said not, and the overlay asked to like');
  assert.equal(likes.has('verse:1'), true);
  await toggleLike({ verseId: 1 });
  assert.deepEqual(sent.at(-1), [1, false], 'without a direction it still toggles the Hub row');
});
