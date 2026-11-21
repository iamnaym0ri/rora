// 2.2.19p (owner, 21 Nov): a tall picture in an opened post is shown whole. The open view is capped, and its picture
// gets what the title block or caption leaves; PostOpenView measures that room and main.css never lets the picture
// be taller than it (nor taller than before).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const view = read('./PostOpenView.jsx');
const mainCss = read('../main.css');
const feedBatchCss = read('./feedBatch.css');

// The measuring function, run against a stand-in shell (no DOM in node).
function loadFit() {
  const start = view.indexOf('function fitOverlayMedia(');
  const end = view.indexOf('\n}\n', start);
  const source = view.slice(start, end + 2);
  return new Function('POST_OPEN_MEDIA_FLOOR', 'getComputedStyle', 'ResizeObserver', 'window', `${source}\nreturn fitOverlayMedia;`);
}

function stage({ cap, shellHeight, frameHeight, frameBorder = 1 }) {
  const props = new Map();
  const frame = { offsetHeight: frameHeight, style: { borderTopWidth: `${frameBorder}px`, borderBottomWidth: `${frameBorder}px`, paddingTop: '0px', paddingBottom: '0px' } };
  const meta = {};
  const shell = {
    offsetHeight: shellHeight,
    children: [frame, meta],
    querySelector: (selector) => (selector === ':scope > .main-feed-post-overlay-frame' ? frame : null),
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k), maxHeight: cap },
  };
  const observed = [];
  class FakeObserver { constructor(cb) { this.cb = cb; } observe(el) { observed.push(el); } disconnect() { observed.length = 0; } }
  const listeners = new Map();
  const win = { addEventListener: (n, f) => listeners.set(n, f), removeEventListener: (n) => listeners.delete(n) };
  const fit = loadFit()(160, (el) => (el === shell ? { maxHeight: cap } : el.style), FakeObserver, win);
  return { fit, shell, frame, meta, props, observed, listeners };
}

test('the picture gets the room the title block leaves (the A16 Cipher work: 457 px row, 574 px fixed cap)', () => {
  const s = stage({ cap: '665.6px', shellHeight: 665, frameHeight: 457 });
  const cleanup = s.fit(s.shell);
  // 665.6 - (665 - 457) - 2 (the frame's border) = 455.6 -> 455
  assert.equal(s.props.get('--post-open-media-room'), '455px');
  // Only the frame's siblings are watched (the picture's own size never changes the room), and resizes.
  assert.deepEqual(s.observed, [s.meta]);
  assert.ok(s.listeners.has('resize'));
  cleanup();
  assert.equal(s.props.has('--post-open-media-room'), false);
  assert.equal(s.listeners.has('resize'), false);
});

test('a short picture leaves the same room (the room never depends on the picture)', () => {
  const s = stage({ cap: '665.6px', shellHeight: 436, frameHeight: 228 });
  s.fit(s.shell);
  assert.equal(s.props.get('--post-open-media-room'), '455px');
});

test('the room has a floor, and an unresolved cap leaves the fixed cap alone', () => {
  const tiny = stage({ cap: '665.6px', shellHeight: 665, frameHeight: 0 });
  tiny.fit(tiny.shell);
  assert.equal(tiny.props.get('--post-open-media-room'), '160px');
  for (const cap of ['none', '80dvh', 'min(80dvh, 700px)']) {
    const s = stage({ cap, shellHeight: 665, frameHeight: 457 });
    s.props.set('--post-open-media-room', '999px');
    s.fit(s.shell);
    assert.equal(s.props.has('--post-open-media-room'), false, cap);
  }
  assert.equal(loadFit()(160, () => ({}), null, {})(null), undefined, 'no shell, nothing to fit');
});

test('PostOpenView fits pictures (not a Reader work or a removed post) before paint', () => {
  assert.match(view, /import \{ useCallback, useEffect, useLayoutEffect, useRef, useState \} from 'react';/);
  assert.match(view, /const fitsMedia = !removed && overlayMediaCount > 0 && postOverlayState\.recipeKey !== 'reader';/);
  assert.match(view, /useLayoutEffect\(\(\) => fitOverlayMedia\(fitsMedia \? postOverlayShellRef\.current : null\), \[fitsMedia, savedOpen\]\);/);
});

test('every cap on the open view\'s picture also takes the measured room, and is never larger than before', () => {
  const room = 'var(--post-open-media-room, 9999px)';
  assert.ok(mainCss.includes(`.main-feed-post-overlay-media {\n  width: auto;\n  max-width: 100%;\n  height: auto;\n  max-height: min(73vh, 999px, ${room});`));
  assert.ok(mainCss.includes(`  .main-feed-post-overlay-media {\n    width: auto;\n    max-width: 100%;\n    height: auto;\n    max-height: min(calc(100dvh - 210px), ${room});`));
  assert.ok(mainCss.includes(`  .main-shell-root.is-phone .main-feed-post-overlay-media {\n    max-height: min(calc(80dvh - 92px), calc(100dvh - var(--mobile-safe-top) - var(--mobile-safe-bottom) - 128px), ${room});`));
  assert.ok(mainCss.includes(`  .main-shell-root.is-phone .main-feed-post-overlay-shell.is-saved-open .main-feed-post-overlay-media {\n    max-height: min(calc(80dvh - 188px), calc(100dvh - var(--mobile-safe-top) - var(--mobile-safe-bottom) - 224px), ${room});`));
  assert.ok(feedBatchCss.includes(`.main-feed-post-overlay-shell.is-saved-open .main-feed-post-overlay-media { max-height: min(calc(73vh - 96px), 999px, ${room}); }`));
  // A long statement or caption scrolls in its own space on a phone, so it can never hide the picture.
  assert.ok(mainCss.includes('  .main-shell-root.is-phone .main-feed-showcase-overlay-meta > div,\n  .main-shell-root.is-phone .main-feed-post-overlay-caption {\n    max-height: 34dvh;\n    overflow-y: auto;'));
});
