// 2.2.19p (owner, 21 Nov):
// - a double tap on a Showcase work's picture in the Joined feed stars it, the way a double tap likes a Main post
//   there: it stars an unstarred work, never unstars, and always answers with a clean golden star;
// - a recipe card's picture takes the card's full width, whatever the picture's own width;
// - a Reader or Showcase discussion in Look Into keeps its input where the Rora Main channel keeps its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const cards = read('./RecipePacketCards.jsx');
const mainCss = read('../../main.css');

test('the picture well takes an optional double tap and keeps a plain tap as the open', () => {
  assert.match(cards, /import \{ useDoubleTapAction \} from "\.\.\/\.\.\/\.\.\/utils\/useDoubleTapAction\.js";/);
  assert.match(cards, /function MediaWell\(\{[^}]*onDoubleTap = null \}\)/);
  assert.match(cards, /useDoubleTapAction\(\{ enabled: Boolean\(onDoubleTap\), maxDelay: 240, onSingleTap: activate, onDoubleTap \}\)/);
  // The hook runs before the early return for a work without media (the rules of hooks).
  assert.ok(cards.indexOf('const tap = useDoubleTapAction(') < cards.indexOf('if (!first) return <PostEmptyMedia'));
  assert.match(cards, /onClick=\{tap\.onClick\} onDoubleClick=\{tap\.onDoubleClick\} onTouchStart=\{tap\.onTouchStart\}/);
  assert.doesNotMatch(cards, /className=\{`main-recipe-media \$\{className\}`\.trim\(\)\} onClick=\{activate\}/);
});

test('a Showcase work stars on a double tap only in the Joined feed, and never unstars', () => {
  const card = cards.slice(cards.indexOf('export function ShowcaseWorkCard'), cards.indexOf('export function CollectionAtlasEntryCard'));
  assert.match(card, /actions\.enableDoubleTapLike && !actions\.staticPreview && !actions\.expanded/);
  assert.match(card, /typeof actions\.onToggleLike === "function" && stats\.reaction === "star" && stats\.reactionEndpoint/);
  // The star always answers; a starred work is left starred.
  assert.match(card, /setStarBurst\(count => count \+ 1\);\s*if \(stats\.reacted\) return;\s*setStarSignal\(count => count \+ 1\);\s*void actions\.onToggleLike\(packet\);/);
  assert.match(card, /onDoubleTap=\{doubleTapStar\}/);
  assert.match(card, /starSignal=\{starSignal\}/);
  // The star button pops with it.
  assert.match(cards, /const starPopKey = starPop \+ starSignal;/);
  assert.match(cards, /<Star key=\{starPopKey\} size=\{13\} className=\{starPopKey \? 'rora-star-pop' : undefined\}/);
  // Only the Joined feed passes enableDoubleTapLike (its phone and tablet layouts).
  assert.match(read('../../sections/FeedSection.jsx'), /enableDoubleTapLike=\{isTabletFeedLayout \|\| isPhoneFeedLayout\}/);
});

test('the star burst is clean: the star settles while a thin ring spreads and fades, transform and opacity only', () => {
  const css = read('../../../components/engagement/starBurst.css');
  assert.match(css, /\.rora-star-burst > svg \{[^}]*animation: rora-star-burst 640ms/);
  assert.match(css, /\.rora-star-burst::before \{[^}]*border-radius: 50%;[^}]*animation: rora-star-ring 560ms/);
  for (const name of ['rora-star-burst', 'rora-star-ring']) {
    const frames = css.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`));
    assert.ok(frames, `${name} keyframes`);
    const props = [...frames[1].matchAll(/([a-z-]+):/g)].map(m => m[1]);
    assert.ok(props.length > 0 && props.every(p => p === 'opacity' || p === 'transform'), `${name} animates only transform and opacity: ${props}`);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.rora-star-burst \{ display: none; \}/);
});

test('a recipe card picture is never narrower than the card', () => {
  // `.main-shell-root button { width: auto }` is (0,1,1); the well's width has to outrank it.
  assert.match(mainCss, /\n\.main-shell-root button \{\n  width: auto;/);
  assert.match(mainCss, /\n\.main-shell-root \.main-recipe-media \{\n  width: 100%;\n\}/);
  assert.match(mainCss, /\.main-recipe-media\.is-double-tap \{\n  touch-action: manipulation;/);
  // An opened post's picture on a phone takes the frame's width too; the height cap and `contain` stay.
  assert.ok(mainCss.includes('  .main-shell-root.is-phone .main-feed-post-overlay-media {\n    width: 100%;\n  }'));
  assert.match(mainCss, /\n\.main-feed-post-overlay-media \{\n  width: auto;\n  max-width: 100%;\n  height: auto;\n  max-height: [^;]+;\n  display: block;\n  object-fit: contain;/);
  assert.match(mainCss, /@supports \(-webkit-touch-callout: none\) \{\n  \.main-recipe-media\.is-double-tap,\n  \.main-recipe-media\.is-double-tap img \{\n    -webkit-user-select: none;\n    user-select: none;\n    -webkit-touch-callout: none;/);
});

test('a work discussion in Look Into keeps its input clear of the navigation bar, as the Rora Main channel does', () => {
  const main = '.main-shell-root.is-phone .main-messaging-core[data-phone-view="thread"] .main-chat-compose {\n    flex: 0 0 auto;\n    padding: 8px 10px;\n    padding-bottom: max(var(--mobile-safe-bottom), 10px);';
  assert.ok(mainCss.includes(main), 'the Rora Main composer rule is unchanged');
  assert.ok(mainCss.includes('.main-shell-root.is-phone .main-messaging-core[data-phone-view="thread"] .main-look-work-compose {\n    padding: 8px 10px;\n    padding-bottom: max(var(--mobile-safe-bottom), 10px);'));
  assert.ok(mainCss.includes('.main-shell-root.is-phone[data-mobile-keyboard="open"] .main-messaging-core[data-phone-view="thread"] .main-look-work-compose {\n    padding-bottom: 8px;'));
});
