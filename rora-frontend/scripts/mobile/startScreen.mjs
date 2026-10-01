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
 * - A signal to Android's launch screen once this has been drawn, wordmark
 *   included, so it gives way to it rather than to the WebView's empty first
 *   frame (MainActivity, RoraDevicePlugin.startScreenShown). On iOS there is
 *   no such method yet; the call is rejected and the rejection caught.
 *
 * The star is the same vector as LoadingState.jsx and
 * android/app/src/main/res/drawable/splash_star.xml. Change all three together.
 */

/** The wordmark's face. bundleFonts --check verifies the bundle still has it. */
export const START_SCREEN_FACE = "/fonts/pacifico-latin-FwZY7-Qmy14u9lezJ-6H6Mk.woff2";

const STAR = '<svg viewBox="-100 -100 200 200" aria-hidden="true" focusable="false"><defs><linearGradient id="rora-boot-star" gradientUnits="userSpaceOnUse" x1="-100" y1="0" x2="100" y2="0"><stop offset="0" stop-color="#191819"/><stop offset=".3333" stop-color="#E11364"/><stop offset=".6667" stop-color="#9E309F"/><stop offset="1" stop-color="#0E0C0C"/></linearGradient></defs><path fill="url(#rora-boot-star)" fill-rule="evenodd" d="M100 0 32.01-32.01 0-100-32.01-32.01-100 0-32.01 32.01 0 100 32.01 32.01ZM44.84 0 14.27-14.27 0-44.84-14.27-14.27-44.84 0-14.27 14.27 0 44.84 14.27 14.27Z"/></svg>';

const HEAD = `    <!-- The app's start screen (scripts/mobile/startScreen.mjs; not on the website). -->
    <link rel="preload" href="${START_SCREEN_FACE}" as="font" type="font/woff2" crossorigin>
    <style>
      @font-face { font-family: "Rora Splash"; src: url(${START_SCREEN_FACE}) format("woff2"); font-display: block; }
      html:not([data-rora-theme]), html:not([data-rora-theme]) body { margin: 0; background: #000; }
      .rora-boot-splash { position: fixed; inset: 0; background: #000; }
      .rora-boot-splash svg { position: absolute; left: 50%; top: 50%; display: block; width: 96px; height: 96px; margin: -48px 0 0 -48px; }
      .rora-boot-splash span { position: absolute; left: 0; right: 0; top: calc(50% + 58px); text-align: center; font-family: "Rora Splash", "Pacifico", cursive; font-size: 38px; line-height: 1.25; color: #fff; transform: translateX(-0.08em); }
    </style>
`;

const ROOT = `<div id="root"><div class="rora-boot-splash" role="status" aria-label="Loading Rora">${STAR}<span aria-hidden="true">Rora</span></div></div>`;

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
