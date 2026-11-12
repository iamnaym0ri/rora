// Release 2.2.17, owner item 9: "the app freezes and just refuses to take any input". The page behind overlays
// was left `inert` when two overlays closed out of order. These tests pin the shared, counted holds.
import test from "node:test";
import assert from "node:assert/strict";
import { holdBackgroundInert, holdBackgroundInertAll, backgroundInertHolds } from "../utils/backgroundInert.js";

function fakeNode(attrs = {}) {
  const map = new Map(Object.entries(attrs));
  return {
    get inert() { return map.has("inert"); },
    set inert(value) { if (value) map.set("inert", ""); else map.delete("inert"); },
    setAttribute(name, value) { map.set(name, String(value)); },
    getAttribute(name) { return map.has(name) ? map.get(name) : null; },
    hasAttribute(name) { return map.has(name); },
    removeAttribute(name) { map.delete(name); },
  };
}

// The old per-overlay "save, then write the saved value back" pattern, for the RED proof.
function oldSnapshotLock(nodes) {
  const saved = nodes.map((node) => [node, node.inert]);
  nodes.forEach((node) => { node.inert = true; });
  return () => saved.forEach(([node, inert]) => { node.inert = inert; });
}

test("the old pattern leaves the page inert when overlays close out of order (the freeze)", () => {
  const feed = fakeNode();
  const closeViewer = oldSnapshotLock([feed]);
  const closeSheet = oldSnapshotLock([feed]); // saves the viewer's "inert"
  closeViewer();
  closeSheet(); // writes the stale "inert" back
  assert.equal(feed.inert, true, "this is the bug being fixed");
});

test("viewer then sheet, closed in either order: the page is interactive again", () => {
  for (const order of [["viewer", "sheet"], ["sheet", "viewer"]]) {
    const feed = fakeNode();
    const releases = { viewer: holdBackgroundInert(feed, { ariaHidden: true }) };
    releases.sheet = holdBackgroundInert(feed, { ariaHidden: true });
    assert.equal(backgroundInertHolds(feed), 2);
    releases[order[0]]();
    assert.equal(feed.inert, true, "still held by the other overlay");
    releases[order[1]]();
    assert.equal(feed.inert, false, `${order.join(" then ")}: interactive`);
    assert.equal(feed.hasAttribute("aria-hidden"), false);
  }
});

test("a React inert prop removed while a sheet is open is never written back", () => {
  const main = fakeNode({ inert: "" }); // React: inert={postFocusOpen}
  const releaseSheet = holdBackgroundInert(main, { ariaHidden: true });
  main.removeAttribute("inert"); // post focus closed: React removes its prop
  releaseSheet();
  assert.equal(main.inert, false, "the sheet does not resurrect React's old inert");
});

test("a node that was inert before any hold stays inert (another owner's)", () => {
  const node = fakeNode({ inert: "", "aria-hidden": "false" });
  const release = holdBackgroundInert(node, { ariaHidden: true });
  release();
  assert.equal(node.inert, true);
  assert.equal(node.getAttribute("aria-hidden"), "false", "the original aria-hidden is restored");
});

test("a release is idempotent and cannot drop another overlay's hold", () => {
  const node = fakeNode();
  const a = holdBackgroundInert(node);
  const b = holdBackgroundInert(node);
  a();
  a();
  assert.equal(node.inert, true, "b still holds it");
  b();
  assert.equal(node.inert, false);
});

test("holdBackgroundInertAll releases every node once", () => {
  const nodes = [fakeNode(), fakeNode(), null];
  const release = holdBackgroundInertAll(nodes, { ariaHidden: true });
  assert.ok(nodes[0].inert && nodes[1].inert);
  release();
  release();
  assert.ok(!nodes[0].inert && !nodes[1].inert);
});
