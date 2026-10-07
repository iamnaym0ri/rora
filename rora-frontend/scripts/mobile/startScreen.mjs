/**
 * The installed app's start screen: the Rora star centred on black, "Rora"
 * in Pacifico beneath it. It is painted before the bundle runs.
 *
 * App only. The website's index.html is untouched and loads exactly as it
 * always has (owner decision, 8B device test). scripts/mobile/build.mjs, which
 * every app build goes through (release.mjs included), adds the start screen
 * to the app's built index.html (dist-mobile) after Vite has written it. Not a
 * Vite plugin: vite.config.js is bound by the legal release, and
 * vite.mobile.config.mjs is the iOS session's.
 *
 * What it adds, and why each piece is here rather than in the bundle:
 * - The mark and wordmark inside #root. React replaces them on first render,
 *   and LoadingState's full-screen wait draws the same pixels in the app, so
 *   the hand-over is invisible.
 * - Their styles, plus a black page until the theme is applied.
 * - A preload of the wordmark's face, declared again as "Rora Splash" with
 *   font-display: block, so "Rora" is never drawn in a fallback font and then
 *   swapped.
 * - A signal to the native launch screen once this has been drawn, wordmark
 *   included, so it gives way to it rather than to the WebView's empty first
 *   frame (RoraDevice.startScreenShown: Android's MainActivity; on iOS the
 *   launch cover TrialBridgeViewController keeps over the WebView).
 * - A mark on a document that loads again while the app stays open, which
 *   then skips the start screen (WARM_START below): it is for opening the
 *   app only, never an in-app loading screen (owner, 2026-10-01).
 *
 * The star is the same vector as LoadingState.jsx draws. Both launch screens
 * show this same start screen, star and wordmark together, as one image
 * rendered from these definitions (splashMark.mjs ->
 * res/drawable-xxxhdpi/splash_mark.png, which brandAssets.mjs copies into
 * iOS's SplashMark.imageset). Change them together.
 *
 * Layout: the star and "Rora" are centred as one group, not the star alone.
 * Android crops its launch-screen icon to a circle 192dp across, and only a
 * centred group fits inside it whole. Star 96px; the word's line box starts
 * 10px below the star's box; from the star's top point to the bottom of the
 * word the group is 146.8px tall, so the star's box starts 73.4px above the
 * screen's centre and the word's line box 32.6px below it.
 */

/** The wordmark's face. bundleFonts --check verifies the bundle still has it. */
export const START_SCREEN_FACE = "/fonts/pacifico-latin-FwZY7-Qmy14u9lezJ-6H6Mk.woff2";

/** The star, also rendered for the launcher and app icons (brandAssets.mjs). */
export const STAR = '<svg viewBox="-100 -100 200 200" aria-hidden="true" focusable="false"><defs><linearGradient id="rora-boot-star" gradientUnits="userSpaceOnUse" x1="-100" y1="0" x2="100" y2="0"><stop offset="0" stop-color="#191819"/><stop offset=".3333" stop-color="#E11364"/><stop offset=".6667" stop-color="#9E309F"/><stop offset="1" stop-color="#0E0C0C"/></linearGradient></defs><path fill="url(#rora-boot-star)" fill-rule="evenodd" d="M100 0 32.01-32.01 0-100-32.01-32.01-100 0-32.01 32.01 0 100 32.01 32.01ZM44.84 0 14.27-14.27 0-44.84-14.27-14.27-44.84 0-14.27 14.27 0 44.84 14.27 14.27Z"/></svg>';

/** The start screen's face, styles and the preload, as added to the app's <head>. */
export const START_SCREEN_HEAD = `    <!-- The app's start screen (scripts/mobile/startScreen.mjs; not on the website). -->
    <link rel="preload" href="${START_SCREEN_FACE}" as="font" type="font/woff2" crossorigin>
    <style>
      @font-face { font-family: "Rora Splash"; src: url(${START_SCREEN_FACE}) format("woff2"); font-display: block; }
      html:not([data-rora-theme]), html:not([data-rora-theme]) body { margin: 0; background: #000; }
      .rora-boot-splash { position: fixed; inset: 0; background: #000; }
      .rora-boot-splash svg { position: absolute; left: 50%; top: calc(50% - 73.4px); display: block; width: 96px; height: 96px; margin-left: -48px; }
      .rora-boot-splash span { position: absolute; left: 0; right: 0; top: calc(50% + 32.6px); text-align: center; font-family: "Rora Splash", "Pacifico", cursive; font-size: 38px; line-height: 1.25; color: #fff; transform: translateX(-0.08em); }
    </style>
`;

/** The star and the wordmark, as they sit inside #root. */
export const START_SCREEN_MARKUP = `<div class="rora-boot-splash" role="status" aria-label="Loading Rora">${STAR}<span aria-hidden="true">Rora</span></div>`;

/**
 * The start screen is for opening the app, not for a document that loads again
 * while the app stays open (signing out, switching account). sessionStorage
 * lives exactly as long as the app's WebView, so the first document in it is
 * the opening and any later one is a reload: that one skips the start screen,
 * and src/platform/appOpening.js reads the mark so LoadingState draws its
 * spinner instead. Runs in <head>, before the first paint.
 */
const WARM_START = `    <style>html[data-rora-warm-start] .rora-boot-splash { display: none; }</style>
    <script>(function () { try { var key = "rora.app.opened"; if (sessionStorage.getItem(key)) document.documentElement.setAttribute("data-rora-warm-start", ""); else sessionStorage.setItem(key, "1"); } catch (e) {} })();</script>
`;

const HEAD = START_SCREEN_HEAD + WARM_START;
const ROOT = `<div id="root">${START_SCREEN_MARKUP}</div>`;

const SIGNAL = `
    <script>(function () { try { if (!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform())) return; var shown = function () { requestAnimationFrame(function () { requestAnimationFrame(function () { Capacitor.nativePromise('RoraDevice', 'startScreenShown', {}).catch(function () {}); }); }); }; if (document.fonts && document.fonts.load) document.fonts.load('38px "Rora Splash"', 'Rora').then(shown, shown); else shown(); } catch (e) {} })();</script>`;

/** Adds the start screen to the app's index.html. Throws if the anchors it needs are gone. */
export function withStartScreen(html) {
  const emptyRoot = '<div id="root"></div>';
  if (html.split("</head>").length !== 2 || html.split(emptyRoot).length !== 2) {
    throw new Error("index.html no longer has exactly one </head> and one empty #root: the app start screen cannot be added");
  }
  return html.replace("</head>", () => `${HEAD}  </head>`).replace(emptyRoot, () => `${ROOT}${SIGNAL}`);
}
