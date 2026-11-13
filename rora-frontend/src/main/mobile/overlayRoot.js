// Release 2.2.17, owner item 19 (the half-overlay rules): a sheet opened inside a Verse page (a Showcase work's
// discussion, Reader) rendered in place, so any page wrapper with a transform became the frame of its
// `position: fixed` layer: the sheet was clipped to the work and its composer could fall off-screen. Outside
// Main, a sheet now mounts at its Verse's own root, which keeps the Verse's colours and scoped styles
// (`.sw.sw-phone …`, `:is(.rd-ink, .rd-reader-phone) …`) while escaping every page wrapper inside it.
const MAIN_OVERLAY_ROOTS = ".main-shell-root.is-phone, .main-settings-shell.is-phone-settings";
const VERSE_OVERLAY_ROOTS = [".sw.sw-phone", ".rd-reader-phone", ".rd-ink"];

export function resolveOverlayRoot(anchor, { enabled = true, portalToBody = false, verseRoots = false, body = null } = {}) {
  if (portalToBody) return body;
  if (!enabled || !anchor) return null;
  const main = anchor.closest(MAIN_OVERLAY_ROOTS);
  if (main || !verseRoots) return main;
  for (const selector of VERSE_OVERLAY_ROOTS) {
    const root = anchor.closest(selector);
    if (root) return root;
  }
  return null;
}
