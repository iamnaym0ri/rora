import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Text that clipped at the default size on phones (A16 at 384 px; 360 px
 * emulation). Each fix only takes effect where the text does not fit, so a
 * layout that fits is unchanged (measured: same element boxes at 384, 412 and
 * 414 px before and after, apart from the text that was cut).
 *
 * Run: node --test src/main/contracts/defaultTextFit.test.mjs
 */
const css = readFileSync(new URL("../main.css", import.meta.url), "utf8");
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector}`);
  return css.slice(at, css.indexOf("}", at));
};

test("Overview: the glance subtitle fits its column on one line, keeping its line box, and wraps as a last resort", () => {
  assert.match(rule("  .main-shell-root.is-phone .main-vmw-preview-heading"), /container-type: inline-size;/);
  const small = rule("  .main-shell-root.is-phone .main-vmw-preview-heading small");
  assert.ok(small.includes("font-size: min(.55rem, calc((100cqi - 34px) / 13.5));"), "never larger than before");
  assert.ok(small.includes("min-height: calc(.55rem * 1.15);"), "the old line box, so the heading does not move");
  assert.match(small, /white-space: normal;/);
});

test("Overview: the Aesthetics script title gets room past its line box without moving anything", () => {
  const body = rule("  .main-shell-root.is-phone .main-overview-mobile-slot-chip-copy strong.verse-font-aesthetics");
  const pad = /padding-block: (\d+)px;/.exec(body);
  const margin = /margin-block: -(\d+)px;/.exec(body);
  assert.ok(pad && margin, "padding and negative margin");
  assert.equal(pad[1], margin[1], "the negative margin gives back exactly the padding");
  assert.doesNotMatch(body.slice(body.indexOf("{")), /font|line-height/, "the type itself is untouched");
});

test("Profile: a button label takes a second line, and a deck tab is never narrower than its label", () => {
  assert.match(rule("  .main-shell-root.is-phone .main-profile-section.is-phone-profile .main-profile-mobile-action span"), /white-space: normal;/);
  const tab = rule("  .main-shell-root.is-phone .main-profile-section.is-phone-profile .profile-activity-deck-tab");
  assert.match(tab, /flex: 1 1 0;\s*min-width: auto;/, "equal thirds while the labels fit");
});

test("Settings: the phone index scrolls at every text size", () => {
  assert.match(rule("  .main-settings-shell.is-phone-settings:not(.is-phone-settings-detail) .main-settings-body"), /overflow-y: auto;/);
  assert.doesNotMatch(css, /html\[data-rora-text-scale\] \.main-settings-shell\.is-phone-settings:not\(\.is-phone-settings-detail\) \.main-settings-body/, "no larger-text-only copy");
});
