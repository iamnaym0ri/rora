// AESTHETIC DESKTOP/TABLET refinement — phone-landscape preservation
// (2026-10-10).
//
// The existing classification (`tabletMedia.js`, untouched) sends any
// 600–1099px viewport down the Aesthetic TABLET branch, so a phone held in
// landscape (844×390, 932×430, …) renders the tablet branch. That landscape
// phone experience is protected: it must stay exactly what R2 rendered.
//
// `isAestheticPhoneSizedDevice()` is a TARGET-ONLY predicate. It does not
// change which branch the app renders; it only decides whether the new
// desktop/tablet presentation (`data-aesthetic-large`) may mount on top of
// that branch. It errs toward "phone": any one phone signal keeps the
// pre-task path.
//
//   1. A phone user agent (iPhone/iPod, or Android + "Mobile"). iPad and
//      Android tablets do not send these tokens.
//   2. A screen whose short side is under 600 CSS px (Android's sw600dp
//      tablet line) on a device with touch input. The short side does not
//      change with rotation, split windows or an on-screen keyboard, so the
//      answer is stable across orientation changes. A touch-less desktop
//      whose browser reports a zoomed screen below 600px (Firefox at high
//      zoom) is not a phone and keeps the new presentation.
//
// It reads only synchronous values (no listeners, no effects). The caller
// evaluates it during render, after the phone branch has already been
// excluded, so the phone branch never runs it.
export const AESTHETIC_LARGE_MIN_SCREEN_SHORT_SIDE = 600;

const PHONE_USER_AGENT = /\b(iPhone|iPod)\b/;
const ANDROID_USER_AGENT = /\bAndroid\b/;
const MOBILE_TOKEN = /\bMobile\b/;

export function isAestheticPhoneSizedDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return true;

  const userAgent = String(navigator.userAgent || "");
  if (PHONE_USER_AGENT.test(userAgent)) return true;
  if (ANDROID_USER_AGENT.test(userAgent) && MOBILE_TOKEN.test(userAgent)) return true;

  const screenWidth = Number(window.screen?.width) || 0;
  const screenHeight = Number(window.screen?.height) || 0;
  const shortSide = screenWidth > 0 && screenHeight > 0
    ? Math.min(screenWidth, screenHeight)
    : Math.min(Number(window.innerWidth) || 0, Number(window.innerHeight) || 0);
  if (shortSide >= AESTHETIC_LARGE_MIN_SCREEN_SHORT_SIDE) return false;

  const touchPoints = Number(navigator.maxTouchPoints) || 0;
  const anyCoarsePointer = typeof window.matchMedia === "function"
    && window.matchMedia("(any-pointer: coarse)").matches;
  return touchPoints > 0 || anyCoarsePointer;
}
