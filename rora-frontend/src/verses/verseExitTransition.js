import { useLayoutEffect } from 'react';
import { afterSteadyFrame, exitMs, prefersReducedMotion } from '../platform/motionPreference.js';

// Refinement list 02 (owner, 22 Nov 2026): "add smooth exit animation". Leaving a Verse for Main, by its exit control
// or by Back, the Verse scales to 0.96 and fades over about 240 ms while Main settles in underneath (from 1.015 to
// its own size). With reduced motion it only fades (motionPreference.js: the short fade).
//
// How: as the Verse's shell unmounts (a layout cleanup, so its DOM is still in the document) it leaves a copy of
// what was on screen in a fixed layer above the page, in the same place, with its scroll positions and canvases.
// Main mounts underneath in that same commit, so there is never a frame with neither: the copy covers until Main
// is there, and then fades off it. The copy is inert and hidden from assistive technology, and it is removed when
// its animation ends (or after a safety timeout).
//
// Only a Verse left for a Main screen plays it: moving inside a Verse, a sign-out, or React's development re-mount
// (still on the Verse's path) leaves nothing behind.
//
// Refinement list 03 (owner, I2: "it just exits abruptly … fix it at its core"). Measured on the iPhone, the exit ran
// but was not seen, for two reasons:
//   · its clock started in the commit that mounts Main, and Main's mount held the main thread for the next frame or
//     two: the first frame drawn was already half way (opacity 0.93, then 0.47 50 ms later). The copy now stays as
//     it is (fully covering, so still no frame without the Verse or Main) until the frames are steady again
//     (motionPreference.afterSteadyFrame), and only then fades: every frame of it is drawn;
//   · Exit closed the Command Panel in a render of its own, about three frames before the route changed, so the
//     copy was of a page the person was no longer looking at. verseNav's Exit now leaves in one commit (the panel
//     included in the copy).
// `data-verse-exit` on the layer says how it went: "hold" while waiting, then "scale" or "fade".

export const VERSE_EXIT_MS = 240;
export const VERSE_EXIT_SCALE = 0.96;
export const MAIN_SETTLE_SCALE = 1.015;
// The longest the copy waits, fully covering, for steady frames before it fades (motionPreference.afterSteadyFrame).
export const EXIT_HOLD_MAX_MS = 220;
// Standard ease: the Verse starts leaving gently (an ease-out curve dropped it to 60% in the first frame).
const EASE = 'cubic-bezier(.4, 0, .2, 1)';
const LAYER_CLASS = 'rora-verse-exit-layer';
const MAIN_PATH = /^\/(main|app|profile|settings|verse-settings)(\/|$)/;

export function leavesForMain(pathname) {
  const path = String(pathname || '');
  return !path.startsWith('/verse/') && MAIN_PATH.test(path);
}

// The copy loads nothing (list 02 correction, owner, 22 Nov 2026). It is built in an inert document (no browsing
// context, so no element there fetches), stripped of everything that could fetch once it is in the page, and only
// then adopted:
//   · an <iframe> (and <object>/<embed>) becomes a blank box of its size;
//   · a <video> or <audio> keeps its poster only: no src, no <source>, preload none;
//   · an <img> keeps the picture it already shows (its current source, which the page has decoded: no request), and
//     one that had not loaded yet stays empty; <source> in a <picture>, srcset and lazy loading are dropped;
//   · scripts and links are dropped.
function blankBox(doc, node) {
  const box = doc.createElement('div');
  const rect = node.getBoundingClientRect();
  box.className = node.className && typeof node.className === 'string' ? node.className : '';
  box.style.cssText = node.getAttribute('style') || '';
  box.style.width = `${rect.width}px`;
  box.style.height = `${rect.height}px`;
  box.style.display = getComputedStyle(node).display === 'inline' ? 'inline-block' : getComputedStyle(node).display;
  box.style.background = 'transparent';
  return box;
}

function copyOf(root) {
  const inert = root.ownerDocument.implementation.createHTMLDocument('');
  const clone = inert.importNode(root, true);
  const from = [root, ...root.querySelectorAll('*')];
  const to = [clone, ...clone.querySelectorAll('*')];
  const scrolls = [], canvases = [], replace = [], remove = [];
  from.forEach((node, index) => {
    const twin = to[index];
    if (!twin || twin.localName !== node.localName) return;
    if (node.scrollTop || node.scrollLeft) scrolls.push([twin, node.scrollTop, node.scrollLeft]);
    if (twin.id) twin.removeAttribute('id');
    switch (node.localName) {
      case 'canvas': canvases.push([node, twin]); break;
      case 'iframe': case 'object': case 'embed': case 'frame': replace.push([twin, node]); break;
      case 'video': case 'audio':
        twin.removeAttribute('src');
        twin.removeAttribute('autoplay');
        twin.setAttribute('preload', 'none');
        twin.muted = true;
        for (const source of twin.querySelectorAll('source, track')) remove.push(source);
        break;
      case 'img': {
        const shown = node.complete && node.naturalWidth > 0 ? node.currentSrc || node.src : '';
        twin.removeAttribute('srcset');
        twin.removeAttribute('sizes');
        twin.removeAttribute('loading');
        if (shown) twin.setAttribute('src', shown); else twin.removeAttribute('src');
        break;
      }
      case 'source': if (node.parentElement?.localName === 'picture') remove.push(twin); break;
      case 'script': case 'link': remove.push(twin); break;
      default: break;
    }
  });
  for (const node of remove) node.remove();
  for (const [twin, node] of replace) twin.replaceWith(blankBox(inert, node));
  const live = root.ownerDocument.adoptNode(clone);
  return { clone: live, scrolls, canvases };
}

/** Plays the exit over Main. Returns the layer (removed when done), or null when nothing plays. */
export function playVerseExit(root, { win = typeof window !== 'undefined' ? window : null } = {}) {
  if (!win || !root?.isConnected || !root.parentNode || !leavesForMain(win.location?.pathname)) return null;
  const doc = root.ownerDocument;
  // One exit at a time: two shells of the same Verse unmounting together leave one copy.
  if (doc.querySelector(`.${LAYER_CLASS}`)) return null;
  const rect = root.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const reduced = prefersReducedMotion(win);
  const duration = exitMs(VERSE_EXIT_MS, reduced);
  const { clone, scrolls, canvases } = copyOf(root);
  const layer = doc.createElement('div');
  layer.className = LAYER_CLASS;
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.dataset.verseExit = 'hold';
  layer.style.cssText = 'position:fixed;inset:0;z-index:2147482000;pointer-events:none;overflow:hidden;contain:strict;';
  clone.style.position = 'absolute';
  clone.style.left = `${rect.left}px`;
  clone.style.top = `${rect.top}px`;
  clone.style.width = `${rect.width}px`;
  clone.style.height = `${rect.height}px`;
  clone.style.margin = '0';
  clone.style.transformOrigin = '50% 50%';
  clone.style.willChange = 'transform, opacity';
  layer.appendChild(clone);
  // Beside the Verse in its own parent, so every rule that styled it still does.
  root.parentNode.insertBefore(layer, root.nextSibling);
  for (const [node, top, left] of scrolls) { node.scrollTop = top; node.scrollLeft = left; }
  for (const [source, twin] of canvases) {
    try { twin.getContext('2d')?.drawImage(source, 0, 0); } catch { /* a tainted or WebGL canvas stays blank */ }
  }

  let done = false;
  let cancelHold = () => {};
  const finish = () => {
    if (done) return;
    done = true;
    cancelHold();
    layer.remove();
  };
  const frames = reduced
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${VERSE_EXIT_SCALE})` }];
  // The copy covers Main as it was (Main mounted underneath in this same commit) until the frames are steady; then
  // the Verse leaves and Main settles in underneath, together.
  cancelHold = afterSteadyFrame(() => {
    if (done || !layer.isConnected) return;
    layer.dataset.verseExit = reduced ? 'fade' : 'scale';
    if (typeof clone.animate === 'function') {
      const animation = clone.animate(frames, { duration, easing: EASE, fill: 'forwards' });
      animation.finished.then(finish, finish);
    } else win.setTimeout(finish, duration);
    win.setTimeout(finish, duration + 400);
    if (reduced) return;
    const main = doc.querySelector('.main-shell-root');
    if (!main || layer.contains(main) || typeof main.animate !== 'function') return;
    main.animate([{ transform: `scale(${MAIN_SETTLE_SCALE})` }, { transform: 'none' }], { duration, easing: EASE });
  }, { win, maxMs: EXIT_HOLD_MAX_MS });
  // A page that never settles still loses the copy.
  win.setTimeout(finish, duration + EXIT_HOLD_MAX_MS + 600);
  return layer;
}

/** In the Verse's shell: plays the exit when the Verse it belongs to is left for Main. */
export function useVerseExitTransition() {
  useLayoutEffect(() => () => {
    if (typeof document === 'undefined') return;
    playVerseExit(document.querySelector('.rora-verse-runtime'));
  }, []);
}
