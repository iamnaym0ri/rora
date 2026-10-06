import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyTextScale, declaredTextSizeAdjust, installTextScale, isLargeText, LARGE_TEXT_FROM, measureTextScale,
  readTextScale, TEXT_SCALE_ATTRIBUTE, textScaleFrom, textScaleFromAdjust,
} from "./textScale.js";

// Larger text (8B Main closure): <html> is marked only while the platform
// draws text larger than the design size, so the default layout never changes.
// One scale per platform: iOS declares it as an inline text-size-adjust
// percentage on <html> (SceneDelegate.swift, RoraTextSize), Android's WebView
// zooms text by itself and a probe measures it. Never both multiplied.
function fakeRoot(adjust = "") {
  const attributes = new Map();
  const properties = new Map();
  const writes = [];
  if (adjust) properties.set("-webkit-text-size-adjust", adjust);
  return {
    attributes, properties, writes,
    getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
    hasAttribute: (name) => attributes.has(name),
    setAttribute: (name, value) => { writes.push(`attr:${name}`); attributes.set(name, value); },
    removeAttribute: (name) => { writes.push(`-attr:${name}`); attributes.delete(name); },
    appendChild() {},
    style: {
      getPropertyValue: (name) => properties.get(name) || "",
      setProperty: (name, value) => { writes.push(`prop:${name}`); properties.set(name, value); },
      removeProperty: (name) => { writes.push(`-prop:${name}`); properties.delete(name); },
    },
  };
}
function fakeDocument(probeHeight, adjust = "") {
  const doc = {
    documentElement: fakeRoot(adjust),
    visibilityState: "visible",
    probes: 0,
    listeners: new Map(),
    addEventListener: (type, fn) => doc.listeners.set(type, fn),
    removeEventListener: (type) => doc.listeners.delete(type),
    createElement: () => {
      doc.probes += 1;
      return { style: {}, setAttribute() {}, getBoundingClientRect: () => ({ height: doc.probeHeight }), remove() {} };
    },
  };
  doc.probeHeight = probeHeight;
  return doc;
}
// A window whose frames run at once and whose MutationObserver can be fired by hand.
function fakeWindow(doc) {
  const win = {
    document: doc,
    listeners: new Map(),
    observed: null,
    frames: 0,
    addEventListener: (type, fn) => win.listeners.set(type, fn),
    removeEventListener: (type) => win.listeners.delete(type),
    requestAnimationFrame: (fn) => { win.frames += 1; fn(); return 0; },
    cancelAnimationFrame() {},
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target, options) { win.observed = { target, options, fire: () => this.callback([{ type: "attributes", attributeName: "style" }]) }; }
      disconnect() { win.observed = null; }
    },
  };
  return win;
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

test("marking writes only the attribute and the custom property, and only when they change; never a font size", () => {
  const root = fakeRoot();
  applyTextScale(root, 2);
  applyTextScale(root, 2);
  assert.deepEqual(root.writes, ["attr:data-rora-text-scale", "prop:--rora-text-scale"]);
  applyTextScale(root, 1);
  applyTextScale(root, 1);
  assert.deepEqual(root.writes.slice(2), ["-attr:data-rora-text-scale", "-prop:--rora-text-scale"]);
  const source = readFileSync(new URL("./textScale.js", import.meta.url), "utf8");
  assert.doesNotMatch(source.replace(/font-size:16px;line-height:1;/, ""), /font-?size/i, "only the probe has a font size");
});

test("measuring reads the probe the platform drew", () => {
  assert.equal(measureTextScale(fakeDocument(16)), 1);
  assert.equal(measureTextScale(fakeDocument(26)), 1.63);
  assert.equal(measureTextScale(null), 1);
});

test("iOS: the inline text-size-adjust percentage is the scale", () => {
  assert.equal(textScaleFromAdjust("135%"), 1.35);
  assert.equal(textScaleFromAdjust("200%"), 2);
  assert.equal(textScaleFromAdjust("85%"), 0.85);
  assert.equal(textScaleFromAdjust("100%"), 1);
  for (const none of ["", "auto", "none", "1.35", "abc%", null, undefined]) assert.equal(textScaleFromAdjust(none), null, String(none));
  assert.equal(declaredTextSizeAdjust(fakeRoot("135%")), "135%");
  assert.equal(declaredTextSizeAdjust(fakeRoot()), "");
  assert.equal(declaredTextSizeAdjust({ style: { webkitTextSizeAdjust: "150%" } }), "150%", "the camel-case property WebKit exposes");
  assert.equal(declaredTextSizeAdjust(null), "");
});

test("the scale is counted once: a declared size is not multiplied by the probe that already measures it", () => {
  // The probe sits under the same text-size-adjust, so it draws 16 px at 21.6.
  const doc = fakeDocument(21.6, "135%");
  assert.equal(readTextScale(doc), 1.35, "not 1.35 x 1.35");
  assert.equal(doc.probes, 0, "the probe is not read when the size is declared");
  // Android declares nothing: the probe decides.
  assert.equal(readTextScale(fakeDocument(32)), 2);
  assert.equal(readTextScale(fakeDocument(16)), 1);
});

test("iOS: a live size change on <html>'s style is followed, and back to the default unmarks", () => {
  const doc = fakeDocument(16);
  const win = fakeWindow(doc);
  const stop = installTextScale(win);
  const root = doc.documentElement;
  assert.equal(root.attributes.has(TEXT_SCALE_ATTRIBUTE), false, "the default size is not marked");
  assert.equal(win.observed.target, root);
  assert.deepEqual(win.observed.options, { attributes: true, attributeFilter: ["style"] });

  // SceneDelegate evaluates `document.documentElement.style.webkitTextSizeAdjust='135%'`.
  root.properties.set("-webkit-text-size-adjust", "135%");
  doc.probeHeight = 21.6;
  win.observed.fire();
  assert.equal(root.attributes.get(TEXT_SCALE_ATTRIBUTE), "1.35");
  assert.equal(root.properties.get("--rora-text-scale"), "1.35");

  // Its own --rora-text-scale write changes the same attribute: no new frame.
  const frames = win.frames;
  win.observed.fire();
  assert.equal(win.frames, frames, "an unchanged declared size schedules nothing");

  root.properties.set("-webkit-text-size-adjust", "200%");
  doc.probeHeight = 32;
  win.observed.fire();
  assert.equal(root.attributes.get(TEXT_SCALE_ATTRIBUTE), "2");

  // Back to the default size: the native side clears the value.
  root.properties.delete("-webkit-text-size-adjust");
  doc.probeHeight = 16;
  win.observed.fire();
  assert.equal(root.attributes.has(TEXT_SCALE_ATTRIBUTE), false);
  assert.equal(root.properties.has("--rora-text-scale"), false);

  stop();
  assert.equal(win.observed, null, "the observer is disconnected");
});

test("a size declared before the page's scripts (cold launch) is marked at install", () => {
  const doc = fakeDocument(21.6, "135%");
  installTextScale(fakeWindow(doc));
  assert.equal(doc.documentElement.attributes.get(TEXT_SCALE_ATTRIBUTE), "1.35");
});

test("Android: the probe is measured at install and again on resize and on return to the app", () => {
  const doc = fakeDocument(20.8);
  const win = fakeWindow(doc);
  installTextScale(win);
  assert.equal(doc.documentElement.attributes.get(TEXT_SCALE_ATTRIBUTE), "1.3");
  doc.probeHeight = 32;
  win.listeners.get("resize")();
  assert.equal(doc.documentElement.attributes.get(TEXT_SCALE_ATTRIBUTE), "2");
  doc.probeHeight = 16;
  doc.listeners.get("visibilitychange")();
  assert.equal(doc.documentElement.attributes.has(TEXT_SCALE_ATTRIBUTE), false);
});

test("no custom event hook: nothing listens for an event no platform sends", () => {
  const win = fakeWindow(fakeDocument(16));
  installTextScale(win);
  assert.deepEqual([...win.listeners.keys()], ["resize"]);
  const source = readFileSync(new URL("./textScale.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /rora:text-scale/);
});
