// 2.2.19p (iMac, found on the iPhone 11): in the Joined feed a 1 s hold on a double-tappable Main or Aesthetic
// picture (JoinedVerseMediaTile) opened iOS's image menu (Share, Save to Photos, Copy, Copy Subject, Look Up) and
// cancelled the touch. The Showcase picture (RecipePacketCards' MediaWell) and the Verse overlay (2.2.19n G6) already
// had no callout. The tile's picture now carries `is-double-tap` when the double tap is on, and main.css takes
// iOS's selection and callout off it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const tile = read('./JoinedVerseMediaTile.jsx');
const mainCss = read('../main.css');

test('a double-tappable tile picture, single or carousel, is marked is-double-tap', () => {
  assert.ok(tile.includes('<div className={`main-media-single${enableDoubleTapLike ? " is-double-tap" : ""}`} {...mediaInteractionHandlers}>'));
  assert.ok(tile.includes('className={`main-media-carousel-viewport${enableDoubleTapLike ? " is-double-tap" : ""}`}'));
  // The class follows the same switch as the double-tap handlers.
  assert.match(tile, /const mediaInteractionHandlers = enableDoubleTapLike\n/);
  assert.doesNotMatch(tile, /className="main-media-single"/);
  assert.doesNotMatch(tile, /className="main-media-carousel-viewport"/);
});

test('on iOS a marked picture selects nothing and has no callout; nothing else changes', () => {
  const rule = mainCss.match(/@supports \(-webkit-touch-callout: none\) \{\n  \.main-media-single\.is-double-tap,\n[\s\S]*?\n\}\n/);
  assert.ok(rule, 'the iOS-only rule');
  for (const selector of ['.main-media-single.is-double-tap,', '.main-media-single.is-double-tap img,',
    '.main-media-carousel-viewport.is-double-tap,', '.main-media-carousel-viewport.is-double-tap img {']) {
    assert.ok(rule[0].includes(`  ${selector}\n`), selector);
  }
  assert.match(rule[0], /-webkit-user-select: none;\n    user-select: none;\n    -webkit-touch-callout: none;/);
  // Only selection and the callout: no layout property, so the tile keeps its full width.
  const props = [...rule[0].matchAll(/^\s+([a-z-]+):/gm)].map(m => m[1]);
  assert.deepEqual(props.sort(), ['-webkit-touch-callout', '-webkit-user-select', 'user-select']);
  // The Showcase picture's rule it mirrors is still there.
  assert.match(mainCss, /@supports \(-webkit-touch-callout: none\) \{\n  \.main-recipe-media\.is-double-tap,\n  \.main-recipe-media\.is-double-tap img \{/);
});
