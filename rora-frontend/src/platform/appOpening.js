import { useLayoutEffect } from 'react';
import { isNativeTrial } from './native.js';

/**
 * The start screen (the Rora star over "Rora" on black) belongs to opening the
 * app: from closed, or after the system restarted it. It covers the opening
 * until the first real screen, the login page or the app, is ready. After
 * that every full-screen wait is LoadingState's spinner, like any other wait
 * inside the app (owner, 2026-10-01: never on a tab switch, never as an
 * in-app loading screen; like Instagram and TikTok).
 *
 * The opening lasts while LoadingState keeps drawing the start screen, and
 * ends once none has been up for END_AFTER_MS, so the hand-overs between the
 * waits of a cold start (auth, the front door, a notification tap being
 * resolved) stay one unbroken screen. An opening whose first screen needs no
 * wait at all ends just after that screen commits (openingCommitted).
 *
 * A document that loads again while the app stays open (signing out,
 * switching account) is not an opening: the app's index.html marks it
 * data-rora-warm-start and skips its own start screen
 * (scripts/mobile/startScreen.mjs).
 */
const END_AFTER_MS = 400;

let opening = typeof document !== 'undefined' && isNativeTrial()
  && !document.documentElement.hasAttribute('data-rora-warm-start');
let drawn = 0;
let timer = null;

function endSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => { if (!drawn) opening = false; }, END_AFTER_MS);
}

/** Whether a full-screen wait is still the start screen. */
export function isOpening() {
  return opening;
}

/** The app's first screen has committed; with no start screen up, the opening is over. */
export function openingCommitted() {
  if (opening && !drawn) endSoon();
}

/** Held by the start screen while it is drawn. */
export function useOpeningHold() {
  useLayoutEffect(() => {
    drawn += 1;
    clearTimeout(timer);
    return () => {
      drawn -= 1;
      if (!drawn) endSoon();
    };
  }, []);
}
