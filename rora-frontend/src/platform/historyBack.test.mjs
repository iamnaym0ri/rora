import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { historyBackAction } from "./historyBack.js";

// Android Back with no layer open (NativePlatformBridge backButton).
// Run: node --test src/platform/historyBack.test.mjs

test("React Router entries: back while there is an entry behind, minimize at the start", () => {
  assert.equal(historyBackAction({ idx: 0, key: "a" }, 1), "minimize");
  assert.equal(historyBackAction({ idx: 0, key: "a" }, 5), "minimize", "the app's own start, whatever the browser holds");
  assert.equal(historyBackAction({ idx: 1, key: "b" }, 2), "back");
});

test("an entry without an index (a self-Verse's back guard) steps back instead of minimizing", () => {
  // Measured on the A16: Verse Hub idx 1 -> Enter -> /verse/artwork/feed with idx null, history length 4.
  assert.equal(historyBackAction({ usr: null, key: "k", idx: null, masked: undefined }, 4), "back");
  assert.equal(historyBackAction({ __verseGuard: true }, 3), "back");
  assert.equal(historyBackAction(null, 2), "back");
  assert.equal(historyBackAction(null, 1), "minimize", "a first entry with nothing behind it");
});

test("an entry React Router numbered on top of one without an index (idx NaN) steps back too", () => {
  // Measured on the A16 (7 Oct): an index-less entry, then a push, wrote idx NaN and Back minimized Rora.
  assert.equal(historyBackAction({ usr: null, key: "n", idx: NaN }, 5), "back");
  assert.equal(historyBackAction({ idx: Infinity }, 3), "back", "not a finite index: the browser's history decides");
  assert.equal(historyBackAction({ idx: NaN }, 1), "minimize", "nothing behind it");
});

test("the bridge asks the helper", () => {
  const bridge = readFileSync(new URL("./NativePlatformBridge.jsx", import.meta.url), "utf8");
  assert.match(bridge, /if \(historyBackAction\(window\.history\.state, window\.history\.length\) === "back"\) current\.current\.navigate\(-1\);\s*else void App\.minimizeApp\(\);/);
  assert.doesNotMatch(bridge, /\(window\.history\.state\?\.idx \|\| 0\) > 0/);
});
