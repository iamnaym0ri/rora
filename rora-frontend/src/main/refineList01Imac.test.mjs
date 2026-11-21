// Refinement list 01 (owner, 21 Nov 2026), the iMac part: the join card, the one join toast, an opened post's
// swipe-down and tap-out, holding a message, and a swipe to reply started on a shared-post card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verseJoinedText, inviteJoinWasNew } from './utils/verseJoinedText.js';
import { swipeDownCloses, swipeDownAxis, SWIPE_CLOSE_PX, SWIPE_FLICK_PX_PER_MS } from './feed/usePostSwipeDown.js';
import { holdRowStyle, rowGestureOrigin, HOLD_FEEDBACK_DELAY_MS } from '../components/threadActions/useMessageGestures.js';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the join toast names the Verse once', () => {
  assert.equal(verseJoinedText('Sports'), 'You have joined the Sports Verse');
  assert.equal(verseJoinedText('Aesthetic Verse'), 'You have joined the Aesthetic Verse');
  assert.equal(verseJoinedText('  Night Owls  '), 'You have joined the Night Owls Verse');
  assert.equal(verseJoinedText(''), 'You have joined the Verse');
});

test('an invite accepted by an existing member is not a new join', () => {
  const now = Date.parse('2026-11-21T22:00:00Z');
  assert.equal(inviteJoinWasNew({ membership: { joined_at: '2026-11-21T21:59:58.000Z' } }, now), true);
  assert.equal(inviteJoinWasNew({ membership: { joined_at: '2026-10-02T08:00:00+00:00' } }, now), false);
  assert.equal(inviteJoinWasNew({ alreadyJoined: true, membership: { joined_at: '2026-11-21T22:00:00Z' } }, now), false);
  assert.equal(inviteJoinWasNew({}, now), true);
});

test('every user-initiated Verse join outside DMs uses the one toast', () => {
  for (const file of ['../pages/VersePreviewPage.jsx', '../pages/InviteAcceptPage.jsx', '../verseNav.jsx', './components/SharedVersePostDialog.jsx']) {
    const text = source(file);
    assert.match(text, /confirmVerseJoined\(/, file);
    assert.doesNotMatch(text, /confirmRora\('Joined'|Joined \$\{verseType\}/, file);
  }
  // Already joined is never "joined".
  assert.match(source('../verseNav.jsx'), /if \(alreadyJoined\) confirmRora\('Already joined'\);\s*else confirmVerseJoined/);
  assert.match(source('../pages/VersePreviewPage.jsx'), /if \(alreadyJoined\) confirmRora\('Already joined'\);\s*else confirmVerseJoined/);
  assert.match(source('./components/SharedVersePostDialog.jsx'), /alreadyJoined !== true\) confirmVerseJoined/);
});

test('the join card: three lines, the name in its font, Join only where self-join is allowed, no navigation on Join', () => {
  const text = source('./components/SharedVersePostDialog.jsx');
  assert.match(text, /Would You like to join<\/span>/);
  assert.match(text, /<NativeVerseTitle as="strong" className="rora-verse-join-name" packet=\{verseDisplayPacket\(result\.verse\)\}>/);
  assert.match(text, /To view this post\?<\/span>/);
  assert.match(text, /result\.canSelfJoin === true \? <button type="button" className="is-join"/);
  assert.match(text, /className="is-preview"/);
  assert.match(text, /className="is-cancel"/);
  const join = text.slice(text.indexOf('  const join = async'), text.indexOf('  const shareTarget'));
  assert.doesNotMatch(join, /navigate\(/);
  // The carried packet opens at once; the member read follows.
  assert.match(join, /setResult\(\{ access: 'member', packet: carried \}\);\s*void read\(\)/);
  const css = source('./components/sharedVersePostDialog.css');
  assert.match(css, /width: min\(84vw, 340px\);/);
  assert.match(css, /aspect-ratio: 17 \/ 23;/);
  assert.match(css, /\.is-preview \{[^}]*border-color: rgba\(255, 255, 255, \.1\);[^}]*backdrop-filter: blur/s);
});

test('an opened post closes past 90 px or on a 0.5 px/ms flick, and only for a downward drag', () => {
  assert.equal(SWIPE_CLOSE_PX, 90);
  assert.equal(SWIPE_FLICK_PX_PER_MS, 0.5);
  assert.equal(swipeDownCloses(91, 0.1), true);
  assert.equal(swipeDownCloses(89, 0.2), false);
  assert.equal(swipeDownCloses(40, 0.5), true);
  assert.equal(swipeDownCloses(40, 0.49), false);
  assert.equal(swipeDownCloses(10, 0.9), false);
  assert.equal(swipeDownAxis(3, 5), null);
  assert.equal(swipeDownAxis(2, 12), 'down');
  assert.equal(swipeDownAxis(20, 10), 'other');
  assert.equal(swipeDownAxis(0, -12), 'other');
});

test('PostOpenView: tap-out by pointer events (no mousedown close), swipe-down wired, seamless arrival', () => {
  const text = source('./feed/PostOpenView.jsx');
  assert.match(text, /onPointerDown=\{backdropPointerDown\}/);
  assert.match(text, /onPointerUp=\{backdropPointerUp\}/);
  assert.doesNotMatch(text, /onMouseDown=\{closePostOverlay\}/);
  assert.match(text, /usePostSwipeDown\(postOverlayShellRef, backdropRef, closePostOverlay\)/);
  assert.match(text, /seamless \? " is-seamless" : ""/);
  assert.match(source('./feed/feedBatch.css'), /\.main-feed-post-overlay-backdrop\.is-seamless[^{]*\{\s*animation: none !important;/);
});

test('hold feedback: 0.97 and a brighten while pressed, brighten only with reduced motion, settles back', () => {
  assert.ok(HOLD_FEEDBACK_DELAY_MS < 420);
  assert.deepEqual(
    { transform: holdRowStyle('press', false).transform, filter: holdRowStyle('press', false).filter },
    { transform: 'scale(.97)', filter: 'brightness(1.15)' });
  assert.equal(holdRowStyle('press', true).transform, undefined);
  assert.equal(holdRowStyle('press', true).filter, 'brightness(1.15)');
  assert.equal(holdRowStyle('settle', false).transform, undefined);
  assert.match(holdRowStyle('settle', false).transition, /transform \.2s/);
  assert.equal(holdRowStyle(null, false), null);
});

test('holding a message never starts the OS selection or callout; edit fields stay selectable', () => {
  const css = source('../components/threadActions/threadActions.css');
  assert.match(css, /@media \(pointer: coarse\) \{\s*\.rora-msg-swipe \{\s*-webkit-user-select: none;\s*user-select: none;\s*-webkit-touch-callout: none;/);
  assert.match(css, /\.rora-msg-swipe\[data-hold\] \{\s*-webkit-user-select: none;/);
  assert.match(css, /\.rora-msg-swipe :is\(input, textarea, \[contenteditable\]:not\(\[contenteditable="false"\]\)\) \{\s*-webkit-user-select: text;/);
  const row = source('../components/threadActions/MessageRow.jsx');
  assert.match(row, /onContextMenu=\{handleContextMenu\}/);
  assert.match(row, /data-hold=\{hold \|\| undefined\}/);
});

function fakeTarget({ control = null, carousel = false } = {}) {
  return { closest: selector => (selector === '[data-message-carousel]' ? (carousel ? {} : null) : control) };
}
const card = { matches: selector => selector === '[data-row-gesture="card"]' };
const button = { matches: () => false };

test('a swipe or hold may start on a shared-post card, never on its carousel or a real control', () => {
  assert.equal(rowGestureOrigin(fakeTarget()), 'row');
  assert.equal(rowGestureOrigin(fakeTarget({ control: card })), 'card');
  assert.equal(rowGestureOrigin(fakeTarget({ control: card, carousel: true })), null);
  assert.equal(rowGestureOrigin(fakeTarget({ control: button })), null);
  for (const file of ['./messages/components/SharedFeedPost.jsx', './messages/components/SharedPostCard.jsx']) {
    assert.match(source(file), /data-row-gesture="card"/, file);
  }
  assert.equal(source('./messages/components/SharedPostCard.jsx').match(/data-row-gesture="card"/g).length, 3);
});
