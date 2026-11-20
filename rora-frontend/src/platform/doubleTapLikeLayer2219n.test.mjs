// Release 2.2.19n (owner, 20 Nov: N22): a double tap on a profile Verse card's picture likes or unlikes it.
// The real layer runs with its imports injected (tests/contracts/cpSourceHarness.mjs); the hook is replaced by one
// that hands back its options, so each double tap's direction can be read.
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';

function layer(props) {
  let options;
  const Component = sourceFunction('main/engagement/DoubleTapLikeLayer.jsx', 'DoubleTapLikeLayer', {
    React,
    useRef: value => ({ current: value }),
    useDoubleTapAction: given => { options = given; return { onDoubleClick: () => given.onDoubleTap() }; },
  });
  const element = Component(props);
  return { element, options };
}

test('a double tap likes an unliked Verse and unlikes a liked one; a single tap does nothing', () => {
  const asked = [];
  const unliked = layer({ liked: false, onToggle: want => asked.push(want) });
  unliked.element.props.onDoubleClick();
  layer({ liked: true, onToggle: want => asked.push(want) }).element.props.onDoubleClick();
  assert.deepEqual(asked, [true, false]);
  assert.equal(unliked.options.maxDelay, 240);
  assert.equal(unliked.options.onSingleTap, undefined);
  assert.equal(layer({ liked: false, enabled: false }).options.enabled, false);
  assert.equal(renderToStaticMarkup(unliked.element), '<span class="main-double-tap-like-layer" aria-hidden="true"></span>');
});

test('the profile card puts the layer over its picture, under its header, and the title lets taps through', () => {
  const library = readFileSync(new URL('../main/profileLibrary/ProfileVerseLibrary.jsx', import.meta.url), 'utf8');
  const presentation = readFileSync(new URL('../main/profileLibrary/VersePostPresentation.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../main/profileLibrary/profileVerseLibrary.css', import.meta.url), 'utf8');
  assert.match(library, /heroLayer=\{<DoubleTapLikeLayer liked=\{liked\} enabled=\{!viewer\?\.id \|\| Boolean\(engagement\.item\)\} onToggle=\{likeFromDoubleTap\} \/>\}/);
  assert.match(library, /engagement\.like\(\{ want \}\)/, 'the direction is explicit, never a blind toggle');
  assert.match(presentation, /\{heroLayer\}/);
  assert.match(css, /\.main-profile-verse-hero > \.main-double-tap-like-layer \{[^}]*z-index: 1;[^}]*touch-action: manipulation;/);
  assert.match(css, /\.main-profile-verse-card\.has-hero-layer \.main-profile-verse-title-overlay \{\s*pointer-events: none;/);
});
