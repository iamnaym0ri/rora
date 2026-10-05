import test from "node:test";
import assert from "node:assert/strict";
import { applyTextScale, isLargeText, LARGE_TEXT_FROM, measureTextScale, TEXT_SCALE_ATTRIBUTE, textScaleFrom } from "./textScale.js";

// Larger text (8B Main closure): <html> is marked only while the platform
// draws text larger than the design size, so the default layout never changes.
function fakeRoot() {
  const attributes = new Map();
  const properties = new Map();
  return {
    attributes, properties,
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
    style: { setProperty: (name, value) => properties.set(name, value), removeProperty: (name) => properties.delete(name) },
  };
}
function fakeDocument(probeHeight) {
  const root = { ...fakeRoot(), appendChild() {} };
  return {
    documentElement: root,
    createElement: () => ({ style: {}, setAttribute() {}, getBoundingClientRect: () => ({ height: probeHeight }), remove() {} }),
  };
}

test("the scale is what a 16 px probe measured, to two decimals", () => {
  assert.equal(textScaleFrom(16), 1);
  assert.equal(textScaleFrom(20.8), 1.3);
  assert.equal(textScaleFrom(32), 2);
  assert.equal(textScaleFrom(0), 1, "unreadable means the design size");
  assert.equal(textScaleFrom(Number.NaN), 1);
});

test("only text clearly above the design size counts as larger", () => {
  assert.equal(isLargeText(1), false);
  assert.equal(isLargeText(1.06), false, "rounding and font metrics");
  assert.equal(isLargeText(LARGE_TEXT_FROM), true);
  assert.equal(isLargeText(1.3), true);
});

test("<html> is marked with the scale while text is larger, and unmarked at the design size", () => {
  const root = fakeRoot();
  applyTextScale(root, 1.3);
  assert.equal(root.attributes.get(TEXT_SCALE_ATTRIBUTE), "1.3");
  assert.equal(root.properties.get("--rora-text-scale"), "1.3");
  applyTextScale(root, 1);
  assert.equal(root.attributes.has(TEXT_SCALE_ATTRIBUTE), false);
  assert.equal(root.properties.has("--rora-text-scale"), false);
});

test("measuring reads the probe the platform drew", () => {
  assert.equal(measureTextScale(fakeDocument(16)), 1);
  assert.equal(measureTextScale(fakeDocument(26)), 1.63);
  assert.equal(measureTextScale(null), 1);
});
