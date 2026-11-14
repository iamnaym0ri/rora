// Release 2.2.17, owner item 5: Back slides the post away; a pull down closes the whole chain (Pinterest-like).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pullDownDecision } from "../verses/aestheticPhone/postFocusPull.js";

test("a short or slow pull stays; a deliberate pull or a quick flick closes the chain", () => {
  assert.equal(pullDownDecision(40, 2, 800), "stay");
  assert.equal(pullDownDecision(90, 0.2, 800), "stay");
  assert.equal(pullDownDecision(140, 0.1, 800), "dismiss");
  assert.equal(pullDownDecision(60, 0.9, 800), "dismiss");
  assert.equal(pullDownDecision(120, 0.1, 900), "stay", "a sixth of a tall screen");
});

test("the post view wires Back, the edge swipe and the pull-down to the right closes", () => {
  const focus = readFileSync(new URL("../verses/aestheticPhone/AestheticPhonePostFocus.jsx", import.meta.url), "utf8");
  assert.match(focus, /usePostFocusTransitions\(\{/);
  assert.match(focus, /payload: \{ ignorePFReturnTo: true \}/, "the pull-down closes the whole stack");
  assert.match(focus, /closeBack\(\);\s*\}, \[activeSheet, closeBack, viewerPresent\]\);/, "hardware Back slides");
  assert.match(focus, /onBack: onSwipedBack,/, "an edge swipe is not animated twice");
  // 2.2.18 (item 5): the post a Verse is entered on is marked "arrive" and shows at once (AestheticPhoneShell).
  assert.match(focus, /data-direction=\{routeState\?\.postFocus\?\.transitionDirection === "back" \? "back" : arrival \? "arrive" : undefined\}/);
  const css = readFileSync(new URL("../verses/aestheticPhone/verse-aesthetic-phone.css", import.meta.url), "utf8");
  assert.match(css, /\.av-phone-postFocus\[data-direction="back"\] \{\s*animation: av-phone-route-return/);
});
