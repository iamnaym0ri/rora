/**
 * Leaving a Verse replaces only its top history entry with the screen it
 * leaves to, so every entry it added (its own, the Back-seal guards, each
 * in-Verse page) is still underneath that screen. Back there skips them, so
 * it never steps into a Verse again (owner, 23 Oct): it goes to the last
 * entry before the Verse that is neither this same screen nor a Verse left
 * earlier, or leaves the app.
 *
 * Knowing where the Verse began needs the Navigation API. Without it (an
 * older WKWebView) Back behaves as before.
 */

let left = null;

/** The history position of the entry being shown, or null without the Navigation API. */
export function verseEntryIndex(win = typeof window !== "undefined" ? window : null) {
  const index = win?.navigation?.currentEntry?.index;
  return Number.isInteger(index) ? index : null;
}

/** Called as a Verse that was left unmounts: the entry shown now is where it left to. */
export function rememberVerseLeft(entryIndex, win = typeof window !== "undefined" ? window : null) {
  const here = win?.navigation?.currentEntry;
  left = Number.isInteger(entryIndex) && here ? { arrivalKey: here.key, verseStart: entryIndex } : null;
}

/**
 * What Back does on the screen a Verse was left to: `{ delta }` to go back
 * past the Verse, `{ minimize: true }` when nothing else is before it, or null
 * anywhere else.
 */
export function backPastLeftVerse(win = typeof window !== "undefined" ? window : null) {
  const nav = win?.navigation;
  const here = nav?.currentEntry;
  if (!left || !here || here.key !== left.arrivalKey) return null;
  const entries = nav.entries();
  let target = Math.min(left.verseStart, here.index) - 1;
  while (target >= 0 && (samePlace(entries[target]?.url, here.url, win) || inVerse(entries[target]?.url, win))) target -= 1;
  return target >= 0 ? { delta: target - here.index } : { minimize: true };
}

function inVerse(url, win) {
  try {
    return new URL(url, win.location.href).pathname.startsWith("/verse/");
  } catch {
    return false;
  }
}

function samePlace(url, other, win) {
  try {
    const a = new URL(url, win.location.href);
    const b = new URL(other, win.location.href);
    return a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

/**
 * Back never leaves a Verse (owner, 6 Nov): "the only way to exit a verse is
 * via the command panel and this rule should be as low as possible". True when
 * the screen shown is in a Verse and the history entry behind it is outside
 * that Verse, so Android's Back (key or swipe) is absorbed there. False
 * outside a Verse or with nothing behind; null without the Navigation API, when
 * the Verse's own popstate seal still applies.
 */
export function backWouldLeaveVerse(win = typeof window !== "undefined" ? window : null) {
  const verse = verseRoot(win?.location?.pathname);
  if (!verse) return false;
  const nav = win?.navigation;
  const here = nav?.currentEntry;
  if (!here || !Number.isInteger(here.index)) return null;
  if (here.index <= 0) return false;
  const before = nav.entries()[here.index - 1];
  let path = null;
  try { path = new URL(before?.url, win.location.href).pathname; } catch { path = null; }
  return verseRoot(path) !== verse;
}

function verseRoot(pathname) {
  const match = /^\/verse\/([^/]+)/.exec(String(pathname || ""));
  if (!match) return null;
  try { return decodeURIComponent(match[1]).toLowerCase(); } catch { return match[1].toLowerCase(); }
}
