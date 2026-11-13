// Release 2.2.17, owner item 19: a Verse page's discussion sheet (Showcase work, Reader) rendered in place and was
// clipped by the page; now it mounts at the Verse's own root. Main keeps its shell root.
import test from "node:test";
import assert from "node:assert/strict";

// The pure resolver MobileOverlayPrimitives.jsx uses.
import { resolveOverlayRoot } from "../main/mobile/overlayRoot.js";

function chain(...classLists) {
  // Builds anchor -> ... -> root, innermost first; closest() walks outwards.
  const nodes = classLists.map((classes) => ({ classes: new Set(classes.split(" ").filter(Boolean)) }));
  nodes.forEach((node, index) => { node.parent = nodes[index + 1] || null; });
  const matches = (node, selector) => selector.split(",").map((s) => s.trim()).some((one) => {
    const parts = one.split(".").filter(Boolean);
    return parts.every((cls) => node.classes.has(cls));
  });
  nodes.forEach((node) => {
    node.closest = (selector) => {
      for (let current = node; current; current = current.parent) if (matches(current, selector)) return current;
      return null;
    };
  });
  return nodes;
}

test("the resolver is exported", () => {
  assert.equal(typeof resolveOverlayRoot, "function");
});

test("a Showcase work's sheet mounts at the Verse root, not inside the work page", () => {
  const [anchor, , , root] = chain("", "sw-pad", "sw-body", "sw sw-phone");
  assert.equal(resolveOverlayRoot(anchor, { verseRoots: true }), root);
  assert.equal(resolveOverlayRoot(anchor, { verseRoots: false }), null, "other overlays keep rendering in place");
});

test("Reader prefers its outer phone root; Main keeps its shell", () => {
  const [anchor, , outer] = chain("", "rd-ink", "rd rd-reader-phone");
  assert.equal(resolveOverlayRoot(anchor, { verseRoots: true }), outer);
  const [mainAnchor, , shell] = chain("", "main-feed-section", "main-shell-root is-phone");
  assert.equal(resolveOverlayRoot(mainAnchor, { verseRoots: true }), shell);
  assert.equal(resolveOverlayRoot(mainAnchor, { portalToBody: true, body: "BODY" }), "BODY");
});
