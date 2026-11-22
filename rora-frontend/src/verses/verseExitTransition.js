import { useLayoutEffect } from 'react';
import { exitMs, prefersReducedMotion } from '../platform/motionPreference.js';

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

export const VERSE_EXIT_MS = 240;
export const VERSE_EXIT_SCALE = 0.96;
export const MAIN_SETTLE_SCALE = 1.015;
// Standard ease: the Verse starts leaving gently (an ease-out curve dropped it to 60% in the first frame).
const EASE = 'cubic-bezier(.4, 0, .2, 1)';
const LAYER_CLASS = 'rora-verse-exit-layer';
const MAIN_PATH = /^\/(main|app|profile|settings|verse-settings)(\/|$)/;

export function leavesForMain(pathname) {
  const path = String(pathname || '');
  return !path.startsWith('/verse/') && MAIN_PATH.test(path);
}

function copyOf(root) {
  const clone = root.cloneNode(true);
  const from = [root, ...root.querySelectorAll('*')];
  const to = [clone, ...clone.querySelectorAll('*')];
  const scrolls = [];
  from.forEach((node, index) => {
    const twin = to[index];
    if (!twin) return;
    if (node.scrollTop || node.scrollLeft) scrolls.push([twin, node.scrollTop, node.scrollLeft]);
    if (node instanceof HTMLCanvasElement && twin instanceof HTMLCanvasElement) {
      try { twin.getContext('2d')?.drawImage(node, 0, 0); } catch { /* a tainted or WebGL canvas stays blank */ }
    }
    if (node instanceof HTMLMediaElement && twin instanceof HTMLMediaElement) {
      twin.muted = true;
      twin.removeAttribute('autoplay');
      try { twin.currentTime = node.currentTime; } catch { /* not seekable yet */ }
    }
  });
  for (const node of to) if (node.id) node.removeAttribute('id');
  return { clone, scrolls };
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
  const { clone, scrolls } = copyOf(root);
  const layer = doc.createElement('div');
  layer.className = LAYER_CLASS;
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.dataset.verseExit = reduced ? 'fade' : 'scale';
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

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    layer.remove();
  };
  const frames = reduced
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${VERSE_EXIT_SCALE})` }];
  if (typeof clone.animate === 'function') {
    const animation = clone.animate(frames, { duration, easing: EASE, fill: 'forwards' });
    animation.finished.then(finish, finish);
  } else win.setTimeout(finish, duration);
  win.setTimeout(finish, duration + 400);

  // Main settles in underneath once it has mounted (this same commit).
  if (!reduced) {
    win.requestAnimationFrame(() => {
      const main = doc.querySelector('.main-shell-root');
      if (!main || layer.contains(main) || typeof main.animate !== 'function') return;
      main.animate([{ transform: `scale(${MAIN_SETTLE_SCALE})` }, { transform: 'none' }], { duration, easing: EASE });
    });
  }
  return layer;
}

/** In the Verse's shell: plays the exit when the Verse it belongs to is left for Main. */
export function useVerseExitTransition() {
  useLayoutEffect(() => () => {
    if (typeof document === 'undefined') return;
    playVerseExit(document.querySelector('.rora-verse-runtime'));
  }, []);
}
