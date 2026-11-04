// Aesthetic's explicit Exit is the only boundary crossing. Internal history
// (post -> feed, settings -> profile) remains the router's responsibility.
const browser = typeof window === 'undefined' ? null : window;
const guards = [];
// Install before BrowserRouter mounts: popstate is dispatched at window, so
// capture alone does not outrank an already registered router listener there.
// With no mounted Aesthetic boundary this listener does nothing.
browser?.addEventListener('popstate', event => guards.at(-1)?.(event), true);

export function sealAestheticBack(win, { basePath, allowExit }) {
  let current = { url: win.location.href, state: win.history.state };
  const inside = () => win.location.pathname === basePath || win.location.pathname.startsWith(`${basePath}/`);
  const remember = () => { if (inside()) current = { url: win.location.href, state: win.history.state }; };
  const pop = event => {
    if (allowExit()) return;
    if (inside()) { remember(); return; }
    // Capture runs before the router's bubbling listener. Restore the exact
    // last in-Verse entry, including its router state, without a second route.
    event.stopImmediatePropagation();
    win.history.pushState(current.state, '', current.url);
  };
  if (win !== browser) {
    win.addEventListener('popstate', pop, true);
    return () => win.removeEventListener('popstate', pop, true);
  }
  guards.push(pop);
  return () => { const index = guards.lastIndexOf(pop); if (index >= 0) guards.splice(index, 1); };
}
