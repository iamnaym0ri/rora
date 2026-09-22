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
