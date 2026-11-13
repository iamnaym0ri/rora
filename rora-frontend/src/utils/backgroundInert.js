// One shared owner count for making the page behind an overlay untouchable (release 2.2.17, owner item 9: "the
// app freezes and just refuses to take any input").
//
// Fourteen overlays each saved a node's `inert` (and `aria-hidden`) when they opened and wrote that saved value
// back when they closed. Two overlays over the same node then broke as soon as they closed in the "wrong" order:
//   - post viewer opens: saves the feed as not inert, makes it inert;
//   - a bottom sheet opens over it: saves the feed as INERT (the viewer's doing), keeps it inert;
//   - the viewer closes (a back gesture, or both unmount and React runs the parent's cleanup first): feed restored;
//   - the sheet closes: it writes back its saved "inert", and nothing ever clears it. Every tap is ignored until
//     the app is restarted.
// The same happened with a React `inert={…}` prop: a lock that saved the prop's `true` wrote it back after React
// had already removed it, and React never touches the attribute again.
//
// Here the FIRST hold on a node records whether it was already inert. Later holds only count. When the last hold
// is released, the node is made interactive again only if it was interactive before the first hold; a node that was
// already inert (another owner's doing, such as a React prop) is left to that owner. A release is idempotent, so a
// double cleanup cannot drop someone else's hold.
const holds = new Map();

function entryFor(node) {
  let entry = holds.get(node);
  if (!entry) {
    entry = {
      count: 0,
      ariaCount: 0,
      wasInert: Boolean(node.inert) || node.hasAttribute("inert"),
      ariaHiddenBefore: node.getAttribute("aria-hidden"),
    };
    holds.set(node, entry);
  }
  return entry;
}

/**
 * Make `node` inert (and, with `ariaHidden`, aria-hidden) until the returned release is called.
 * @param {Element} node
 * @param {{ ariaHidden?: boolean }} [options]
 * @returns {() => void} release (safe to call more than once)
 */
export function holdBackgroundInert(node, { ariaHidden = false } = {}) {
  if (!node || typeof node.setAttribute !== "function") return () => {};
  const entry = entryFor(node);
  entry.count += 1;
  if (ariaHidden) entry.ariaCount += 1;
  node.inert = true;
  if (!node.hasAttribute("inert")) node.setAttribute("inert", "");
  if (ariaHidden) node.setAttribute("aria-hidden", "true");
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const current = holds.get(node);
    if (!current) return;
    current.count -= 1;
    if (ariaHidden) current.ariaCount -= 1;
    if (ariaHidden && current.ariaCount <= 0) {
      if (current.ariaHiddenBefore === null) node.removeAttribute("aria-hidden");
      else node.setAttribute("aria-hidden", current.ariaHiddenBefore);
    }
    if (current.count > 0) return;
    holds.delete(node);
    if (!current.wasInert) {
      node.inert = false;
      node.removeAttribute("inert");
    }
  };
}

/** Hold several nodes at once; one release for all of them. */
export function holdBackgroundInertAll(nodes, options) {
  const releases = Array.from(nodes || []).filter(Boolean).map((node) => holdBackgroundInert(node, options));
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const release of releases) release();
  };
}

/** For tests: how many holds a node has. */
export function backgroundInertHolds(node) {
  return holds.get(node)?.count || 0;
}
