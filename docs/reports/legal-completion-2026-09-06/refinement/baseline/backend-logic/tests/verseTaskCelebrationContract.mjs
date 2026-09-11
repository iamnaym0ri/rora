// Shared Verse task celebration — watcher contract.
//
// The celebration is global: Channel Hub, Reader, Collection Atlas and Showcase
// all drive it from their own checklists. Its ONE rule is that it celebrates a
// genuine false → true transition and nothing else — a page load, a refetch or a
// list that arrives already-complete must stay silent, or every visit would
// throw confetti at work the owner finished days ago.

import assert from "node:assert/strict";
import fs from "node:fs";
import { createVerseTaskWatcher } from "../../rora-frontend/src/utils/verseTaskCelebration.js";

const moduleSrc = fs.readFileSync(
  new URL("../../rora-frontend/src/utils/verseTaskCelebration.js", import.meta.url), "utf8");

let passed = 0;
let failed = 0;

function check(name, run) {
  try {
    run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.message || error}\n`);
  }
}

function spy() {
  const calls = [];
  return { calls, onCelebrate: (payload) => calls.push(payload) };
}

check("the first list it sees is never celebrated", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch([{ key: "a", label: "A", done: true }, { key: "b", label: "B", done: true }]);
  assert.deepEqual(s.calls, [], "a completed list on first load must be silent");
});

check("a genuine false → true transition celebrates once", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch([{ key: "a", label: "Publish a work", done: false }, { key: "b", label: "B", done: false }]);
  watch([{ key: "a", label: "Publish a work", done: true }, { key: "b", label: "B", done: false }]);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].label, "Publish a work");
  assert.equal(s.calls[0].done, 1);
  assert.equal(s.calls[0].total, 2);
  // the same list again is not a second completion
  watch([{ key: "a", label: "Publish a work", done: true }, { key: "b", label: "B", done: false }]);
  assert.equal(s.calls.length, 1, "a re-render must not re-celebrate");
});

check("a task that appears already-done is not a completion", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch([{ key: "a", label: "A", done: false }]);
  // `b` arrives late, already complete — it did not transition here
  watch([{ key: "a", label: "A", done: false }, { key: "b", label: "B", done: true }]);
  assert.deepEqual(s.calls, []);
});

check("two tasks completing at once celebrate individually", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch([{ key: "a", label: "A", done: false }, { key: "b", label: "B", done: false }]);
  watch([{ key: "a", label: "A", done: true }, { key: "b", label: "B", done: true }]);
  assert.equal(s.calls.length, 2);
  assert.deepEqual(s.calls.map((c) => c.label).sort(), ["A", "B"]);
});

check("un-completing is silent, and re-completing celebrates again", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch([{ key: "a", label: "A", done: false }]);
  watch([{ key: "a", label: "A", done: true }]);
  watch([{ key: "a", label: "A", done: false }]);
  assert.equal(s.calls.length, 1, "going back to incomplete must not celebrate");
  watch([{ key: "a", label: "A", done: true }]);
  assert.equal(s.calls.length, 2);
});

check("junk input is survivable", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch(null);
  watch(undefined);
  watch([null, { label: "no key" }, { key: "", done: true }]);
  watch([{ key: "a", done: false }]);
  watch([{ key: "a", done: true }]);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].label, "Step complete", "a task without a label still reads sensibly");
});

check("finishing the last step says so", () => {
  const s = spy();
  const watch = createVerseTaskWatcher(s);
  watch([{ key: "a", label: "A", done: true }, { key: "b", label: "B", done: false }]);
  watch([{ key: "a", label: "A", done: true }, { key: "b", label: "B", done: true }]);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].done, 2);
  assert.equal(s.calls[0].total, 2);
});

check("it is genuinely shared — every Verse checklist drives it", () => {
  const consumers = [
    "rora-frontend/src/blocks/features/showcaseWallBlock.jsx",       // Showcase
    "rora-frontend/src/blocks/features/ownerSetupBlock.jsx",         // Channel Hub
    "rora-frontend/src/blocks/features/readerArchiveBlock.jsx",      // Reader
    "rora-frontend/src/blocks/features/collectionAtlasBlock.jsx",    // Collection Atlas
  ];
  for (const relative of consumers) {
    const src = fs.readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");
    assert.ok(src.includes("createVerseTaskWatcher"), `${relative} does not use the shared celebration`);
    assert.ok(src.includes("verseTaskCelebration"), `${relative} does not import the shared module`);
  }
});

check("reduced motion drops the confetti and keeps the message", () => {
  assert.ok(moduleSrc.includes("prefers-reduced-motion"), "the module consults the media query");
  const celebrate = moduleSrc.slice(moduleSrc.indexOf("export function celebrateVerseTask"));
  assert.ok(celebrate.includes("if (!prefersReducedMotion()) burst(root);"), "confetti is guarded");
  // the toast is NOT guarded — it carries the information
  const toastCall = celebrate.slice(celebrate.indexOf("toast(root"));
  assert.ok(toastCall.startsWith("toast(root, heading, detail);"));
});

check("it adds no dependency and cleans up after itself", () => {
  const imports = [...moduleSrc.matchAll(/^import .*/gm)].map((m) => m[0]);
  assert.deepEqual(imports, [], "the celebration must not pull in a library");
  assert.ok(moduleSrc.includes("piece.remove()"), "confetti nodes are removed");
  assert.ok(moduleSrc.includes("node.remove()"), "the toast is removed");
  assert.ok(moduleSrc.includes("pointer-events:none"), "it never swallows a click");
  assert.ok(moduleSrc.includes('role="status"') || moduleSrc.includes('"role", "status"'),
    "the toast is announced politely");
});

process.stdout.write(`\nShared Verse task celebration contract — ${passed}/${passed + failed} passed\n`);
if (failed > 0) process.exitCode = 1;
