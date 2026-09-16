// Global appearance theme — the controller.
//
// Owns the single source of truth for which mode is painted, and writes it to
// <html> synchronously before the app renders so no frame ever shows the wrong
// theme. That ordering is the whole reason this is a plain module installed
// from main.jsx rather than a React effect: an effect runs after the first
// paint, which is exactly when a white flash would be visible.
//
// Two stores, deliberately:
//   - localStorage ("rora.theme") is the *paint* store. It is synchronous, so
//     it can be read before the first frame, and it is available before auth
//     resolves — a logged-out login screen still honours the choice.
//   - /rora/main/settings (appearance.theme) is the *durable* store, so the
//     choice follows the account to another device. The settings layer calls
//     applyThemeChoice() when it loads, and the server value wins.
// They are reconciled one way only: server -> local. Local never writes back on
// its own, so a stale tab cannot overwrite a newer choice made elsewhere.

import {
  FALLBACK_THEME_MODE,
  THEME_ATTRIBUTE,
  normalizeThemeChoice,
  resolveThemeMode,
} from "./theme.js";

export const THEME_STORAGE_KEY = "rora.theme";
export const THEME_DIAGNOSTIC = "__roraTheme";

/** Class that parks CSS transitions for one frame while the mode flips. */
const THEME_SWITCHING_CLASS = "rora-theme-switching";

const listeners = new Set();
let current = { choice: null, mode: FALLBACK_THEME_MODE };

function readStoredChoice(win) {
  try {
    const raw = win.localStorage?.getItem(THEME_STORAGE_KEY);
    return raw == null ? null : normalizeThemeChoice(raw);
  } catch {
    return null; // private mode / blocked storage: fall back to the default
  }
}

function writeStoredChoice(win, choice) {
  try {
    win.localStorage?.setItem(THEME_STORAGE_KEY, choice);
  } catch { /* storage may be unavailable; the in-memory choice still applies */ }
}

/** Current resolved state, for React subscribers and diagnostics. */
export function getThemeState() {
  return { ...current };
}

export function subscribeToTheme(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  const snapshot = getThemeState();
  for (const listener of listeners) {
    try { listener(snapshot); } catch { /* one bad subscriber must not stop the rest */ }
  }
}

/**
 * Writes `mode` to the document root.
 *
 * `color-scheme` is set alongside the attribute so native form controls,
 * scrollbars and caret colours follow the theme; without it a light interface
 * keeps dark scrollbars and looks broken at the edges.
 *
 * On a *change* (not the initial write) transitions are parked for one frame.
 * Hundreds of elements carry `transition: background-color .2s` and similar; if
 * they all animate at once the switch reads as a slow smear rather than a flip.
 */
function paint(win, doc, mode, { animate }) {
  const root = doc.documentElement;
  if (!animate) {
    root.classList.add(THEME_SWITCHING_CLASS);
  }
  root.setAttribute(THEME_ATTRIBUTE, mode);
  root.style.colorScheme = mode;
  if (!animate) {
    // Force a style flush so the parked transitions apply to this change, then
    // release on the next frame. Reading offsetWidth is the standard flush.
    void root.offsetWidth;
    win.requestAnimationFrame?.(() => {
      win.requestAnimationFrame?.(() => root.classList.remove(THEME_SWITCHING_CLASS));
    });
  }
}

function fallbackSetChoice(nextChoice) {
  // Called when nothing is installed (SSR, tests, teardown). Record the choice
  // so a later install picks it up, but never touch a document that isn't ours.
  current = { ...current, choice: normalizeThemeChoice(nextChoice) };
  return current;
}

// Rebound by installTheme to the live setter, restored on uninstall.
let setChoice = fallbackSetChoice;

/**
 * Installs the controller and returns an uninstall function. Safe — and
 * intended — to call before the application renders.
 */
export function installTheme({ win = globalThis.window, doc = win?.document } = {}) {
  const root = doc?.documentElement;
  if (!win || !root) return () => {};

  let choice = readStoredChoice(win) ?? normalizeThemeChoice(undefined);
  let media = null;

  const apply = ({ animate = true } = {}) => {
    const mode = resolveThemeMode(choice, win);
    const changed = mode !== current.mode || choice !== current.choice;
    current = { choice, mode };
    if (root.getAttribute(THEME_ATTRIBUTE) !== mode || root.style.colorScheme !== mode) {
      paint(win, doc, mode, { animate });
    }
    if (changed) emit();
  };

  // Only "system" needs to track the OS. Attaching the listener unconditionally
  // would fire pointless re-resolves for users who chose an absolute mode.
  const onMediaChange = () => { if (choice === "system") apply({ animate: false }); };
  try {
    media = win.matchMedia?.("(prefers-color-scheme: light)") ?? null;
    media?.addEventListener?.("change", onMediaChange);
  } catch { media = null; }

  // Another tab changed the choice: adopt it so open tabs stay consistent.
  const onStorage = (event) => {
    if (event?.key && event.key !== THEME_STORAGE_KEY) return;
    const next = readStoredChoice(win);
    if (next && next !== choice) {
      choice = next;
      apply({ animate: false });
    }
  };
  win.addEventListener("storage", onStorage);

  setChoice = (nextChoice, { persist = true } = {}) => {
    const normalized = normalizeThemeChoice(nextChoice);
    if (normalized === choice && root.hasAttribute(THEME_ATTRIBUTE)) return current;
    choice = normalized;
    if (persist) writeStoredChoice(win, normalized);
    apply({ animate: false });
    return current;
  };

  apply({ animate: true }); // initial write: no parked transitions needed

  const diagnostic = {
    get state() { return getThemeState(); },
    set(next) { return setChoice(next); },
    system() { return setChoice("system"); },
    light() { return setChoice("light"); },
    dark() { return setChoice("dark"); },
  };
  try {
    Object.defineProperty(win, THEME_DIAGNOSTIC, { value: diagnostic, configurable: true, writable: true, enumerable: false });
  } catch { /* diagnostics are optional */ }

  return function uninstallTheme() {
    win.removeEventListener("storage", onStorage);
    media?.removeEventListener?.("change", onMediaChange);
    root.removeAttribute(THEME_ATTRIBUTE);
    root.style.removeProperty("color-scheme");
    root.classList.remove(THEME_SWITCHING_CLASS);
    setChoice = fallbackSetChoice;
    listeners.clear();
    current = { choice: null, mode: FALLBACK_THEME_MODE };
  };
}

/**
 * Sets the active theme choice. Used by the Appearance setting and by the
 * settings loader when the server's stored value arrives.
 *
 * `persist: false` applies the choice without writing localStorage — used for
 * live preview, where the user is still deciding.
 */
export function applyThemeChoice(choice, options) {
  return setChoice(choice, options);
}
