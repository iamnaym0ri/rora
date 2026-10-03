import test from "node:test";
import assert from "node:assert/strict";
import { registerNativeDismiss, dismissNativeTop, nativeDismissDepth, escapeTopModal } from "./backStack.js";

test("a layer registered while open is dismissed once and leaves the stack clean", () => {
  const calls = [];
  const release = registerNativeDismiss(() => calls.push("sheet"));
  assert.equal(nativeDismissDepth(), 1);
  assert.equal(dismissNativeTop(), true);
  release();
  assert.equal(nativeDismissDepth(), 0);
  assert.equal(dismissNativeTop(), false);
  assert.deepEqual(calls, ["sheet"]);
});

test("releasing an inner layer never disturbs an outer one", () => {
  const calls = [];
  const outer = registerNativeDismiss(() => calls.push("outer"));
  const inner = registerNativeDismiss(() => calls.push("inner"));
  inner();
  assert.equal(dismissNativeTop(), true);
  outer();
  assert.deepEqual(calls, ["outer"]);
  assert.equal(nativeDismissDepth(), 0);
});

test("Escape is addressed to the TOPMOST aria-modal dialog, and bubbles to the document", () => {
  // A minimal document: two stacked dialogs and a listener at each level.
  const seen = [];
  const make = (name) => ({
    name,
    listeners: new Map(),
    addEventListener(type, fn) { this.listeners.set(type, fn); },
    dispatchEvent(event) {
      seen.push(name);
      this.listeners.get(event.type)?.(event);
      if (event.bubbles) doc.listeners.get(event.type)?.(event);
      return true;
    },
  });
  const lower = make("lower");
  const upper = make("upper");
  const doc = {
    listeners: new Map(),
    addEventListener(type, fn) { this.listeners.set(type, fn); },
    querySelectorAll: () => [lower, upper],
  };
  let documentSaw = null;
  doc.addEventListener("keydown", (event) => { documentSaw = event.key; });
  const KeyboardEventBackup = globalThis.KeyboardEvent;
  globalThis.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  try {
    assert.equal(escapeTopModal(doc), true);
  } finally {
    globalThis.KeyboardEvent = KeyboardEventBackup;
  }
  assert.deepEqual(seen, ["upper"], "only the topmost dialog is addressed");
  assert.equal(documentSaw, "Escape", "document-level handlers still hear it");
});

test("with no modal open, the fallback reports nothing to address", () => {
  assert.equal(escapeTopModal({ querySelectorAll: () => [] }), false);
  assert.equal(escapeTopModal(null), false);
});

const withKeyboardEvent = (run) => {
  const KeyboardEventBackup = globalThis.KeyboardEvent;
  globalThis.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  try { run(); } finally { globalThis.KeyboardEvent = KeyboardEventBackup; }
};

test("a dialog that is mounted but not showing is never addressed: Back reaches the open one, or history", () => {
  // The Feed keeps each post's comments sheet mounted, hidden, while closed.
  // Addressed by the hardware back press, it swallowed Back on every screen.
  const seen = [];
  const make = (name, { visible = true, inert = false } = {}) => ({
    name,
    isConnected: true,
    closest: (selector) => (inert && selector.includes("[inert]") ? {} : null),
    checkVisibility: () => visible,
    dispatchEvent() { seen.push(name); return true; },
  });
  withKeyboardEvent(() => {
    const closed = make("closed comments", { visible: false });
    assert.equal(escapeTopModal({ querySelectorAll: () => [make("open sheet"), closed] }), true);
    assert.deepEqual(seen, ["open sheet"], "the closed sheet after it in the document is passed over");

    seen.length = 0;
    assert.equal(escapeTopModal({ querySelectorAll: () => [closed, make("closed too", { visible: false })] }), false, "nothing showing: Back goes on to history");
    assert.deepEqual(seen, []);

    seen.length = 0;
    assert.equal(escapeTopModal({ querySelectorAll: () => [make("dialog in front"), make("dialog behind", { inert: true })] }), true);
    assert.deepEqual(seen, ["dialog in front"], "a dialog the open one made inert is a lower layer, wherever it sits in the document");
  });
});

test("without checkVisibility (an older WebView), a hidden or unrendered dialog is still passed over", () => {
  const seen = [];
  const make = (name, { visibility = "visible", boxes = 1 } = {}) => ({
    name,
    isConnected: true,
    closest: () => null,
    ownerDocument: { defaultView: { getComputedStyle: () => ({ visibility }) } },
    getClientRects: () => ({ length: boxes }),
    dispatchEvent() { seen.push(name); return true; },
  });
  withKeyboardEvent(() => {
    const modals = [make("open"), make("visibility hidden", { visibility: "hidden" }), make("display none", { boxes: 0 })];
    assert.equal(escapeTopModal({ querySelectorAll: () => modals }), true);
    assert.deepEqual(seen, ["open"]);
  });
});
