import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Reduced motion and larger text in Main (8B Main closure). The iMac found the
 * phone's bottom sheets still rising and sliding with Reduce Motion on. These
 * source-text assertions hold the shared primitives to it, and prove the
 * changes cannot touch the default presentation: every new style rule is
 * inside `prefers-reduced-motion: reduce` or keyed on html[data-rora-text-scale],
 * and every JavaScript change is gated on prefersReducedMotion().
 *
 * Run: node --test src/main/contracts/reducedMotion.test.mjs
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = read("../main.css");
const sheets = read("../mobile/MobileOverlayPrimitives.jsx");
const swipes = read("../mobile/swipeGestures.js");
const swipeDown = read("../../platform/useSwipeDownToClose.js");
const device = read("../../mobile/mobileExperience.css");

const motionStart = css.indexOf("/* ── Reduced motion: sheets, overlays and page transitions (8B Main closure)");
const textStart = css.indexOf("/* ── Larger text (8B Main closure)");
const motionBlock = css.slice(motionStart, textStart);
const textBlock = css.slice(textStart, css.indexOf("/* ── end of Larger text ── */", textStart));

test("the reduced-motion block is at the end of main.css, after everything it overrides", () => {
  assert.ok(motionStart > 0 && textStart > motionStart);
  assert.match(motionBlock, /@media \(prefers-reduced-motion: reduce\) \{/);
});

test("every Main sheet fades in, settles at once and fades out", () => {
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-mobile-sheet \{\s*animation: main-reduced-motion-fade \.16s ease !important;\s*transition: none !important;/);
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-mobile-sheet\.is-closing \{\s*animation: none !important;\s*transition: opacity \.16s ease !important;/);
  assert.match(motionBlock, /@keyframes main-reduced-motion-fade \{\s*from \{ opacity: 0; \}\s*to \{ opacity: 1; \}/);
});

test("the rising, sliding and zooming entrances are covered", () => {
  for (const selector of [
    ".main-shell-root.is-phone .main-composer-shell.is-mobile-sheet",
    ".main-shell-root.is-phone .main-surface-modal-card",
    ".main-shell-root.is-phone .main-share-sheet-card",
    ".main-shell-root.is-phone .main-profile-edit-modal",
    ".main-shell-root.is-phone .main-post-more-menu",
    ".main-shell-root.is-phone .main-overview-switch.is-next",
    ".main-shell-root.is-phone .main-verses-mobile-stage",
    ".main-settings-lifecycle-modal",
    ".main-chat-jump",
  ]) assert.ok(motionBlock.includes(selector), selector);
  assert.match(motionBlock, /\.main-media-like-burst,\s*\.main-profile-tweet-like-burst \{\s*animation: none !important;\s*opacity: 0 !important;/);
});

test("the phone comment sheet and inbox panel, which are not MobileBottomSheets, do not slide either", () => {
  // Without these the comments rose and fell on transform transitions, and the
  // inbox panel's phone rule out-ranked the plain `.main-inbox-overlay` one.
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-media-tile-comments \{\s*transition: visibility 0s !important;/);
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-media-tile-comments\.is-open \{\s*animation: main-reduced-motion-fade \.16s ease !important;\s*transition: none !important;/);
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-media-tile-comments-inner \{\s*transition: none !important;/);
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-inbox-overlay\.is-mobile-sheet \{\s*transition: opacity \.16s ease, visibility 0s linear \.16s !important;/);
  assert.match(motionBlock, /\.main-shell-root\.is-phone \.main-inbox-overlay\.is-mobile-sheet\.is-visible \{\s*transition: opacity \.16s ease, visibility 0s !important;/);
});

test("larger text: the labels that clipped wrap or fit, and nothing in the block truncates", () => {
  for (const selector of [
    ".main-profile-count-row span",
    ".profile-activity-deck-tab-label",
    ".main-profile-tabs button",
    ".main-verses-mobile-tab span",
    ".main-verses-mobile-enter",
    ".main-settings-rail-label",
    ".main-settings-head",
  ]) assert.ok(textBlock.includes(selector), selector);
  assert.doesNotMatch(textBlock, /text-overflow:\s*ellipsis/);
  // Words stay whole in the profile actions ("Shar|e" broke under `anywhere`).
  assert.match(textBlock, /\.main-profile-mobile-action span \{[^}]*overflow-wrap: normal;/);
  // A size that fits divides by the platform's own scale, never multiplies it.
  for (const fit of textBlock.match(/font-size: min\([^;]+;/g) || []) assert.match(fit, /\/ var\(--rora-text-scale, 1\)\)/, fit);
});

test("no new rule can apply to the default presentation", () => {
  // Every rule of the reduced-motion block is inside its media query: the
  // block's text after the comment opens with the query and closes with it.
  const body = motionBlock.slice(motionBlock.indexOf("@media (prefers-reduced-motion: reduce) {"));
  let depth = 0;
  let closedAt = -1;
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] === "{") depth += 1;
    else if (body[i] === "}") { depth -= 1; if (depth === 0) { closedAt = i; break; } }
  }
  assert.ok(closedAt > 0);
  assert.equal(body.slice(closedAt + 1).trim(), "", "nothing after the media query in the motion block");
  // Every larger-text rule needs the attribute textScale.js sets only above the design size.
  const selectors = textBlock.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((rule) => rule.split("{")[0].trim()).filter(Boolean)
    .flatMap((list) => list.split(",").map((selector) => selector.trim()));
  assert.ok(selectors.length >= 4);
  for (const selector of selectors) assert.match(selector, /^html\[data-rora-text-scale\] /, selector);
});

test("the JavaScript that moves sheets and pages asks first", () => {
  assert.match(sheets, /phase === "closing"\s*\?\s*prefersReducedMotion\(\)\s*\?\s*\{ opacity: 0 \}/);
  assert.match(sheets, /exitDuration = SHEET_EXIT_MS/);
  assert.equal((sheets.match(/exitMs\(exitDuration\)/g) || []).length, 2, "both ways a sheet closes, including a caller-supplied duration");
  assert.match(swipes, /export function settleTranslate\(element, x, after, duration = 220\) \{\s*if \(prefersReducedMotion\(\)\) \{/);
  assert.match(swipes, /endReturning\(0\);\s*if \(prefersReducedMotion\(\)\) return;\s*element\.animate\?\.\(/);
  assert.match(swipeDown, /if \(prefersReducedMotion\(\)\) \{\s*closeRef\.current\?\.\(\);\s*return;\s*\}/);
  assert.match(device, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\{ animation: none; \}\s*\/\*[^*]*\*\/\s*\.rora-device-panel \{ transition: none; \}/);
});
