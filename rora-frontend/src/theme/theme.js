// Global appearance theme — the pure module.
//
// Three user choices ("light" | "dark" | "system") resolve to two paint modes
// ("light" | "dark"). "system" defers to the OS via prefers-color-scheme and is
// the only choice that can change without a user action, so it is the only one
// that keeps a live media-query listener.
//
// The resolved mode is published as `data-rora-theme` on <html>. Every themed
// rule keys off that attribute, never off prefers-color-scheme directly: a user
// who picks Light on a dark-set OS must get light, and a media query alone
// cannot express that. The attribute is also mirrored to `color-scheme` so that
// form controls, scrollbars and the browser's own chrome follow along — without
// it a light interface still renders dark native scrollbars.
//
// Scope: Rora's own chrome only. A Verse's surface owns its author's look and
// keeps its existing per-Verse `data-theme` (see verse.css). Nothing here
// reaches inside `.verse-surface`.

export const THEME_ATTRIBUTE = "data-rora-theme";
export const THEME_CHOICES = ["system", "light", "dark"];
export const THEME_MODES = ["light", "dark"];
export const DEFAULT_THEME_CHOICE = "dark";

/** The paint mode used when nothing has resolved yet (matches today's UI). */
export const FALLBACK_THEME_MODE = "dark";

/**
 * Narrows arbitrary input to a valid stored choice. Unknown values fall back to
 * the default rather than throwing: this reads from localStorage and from a
 * server payload, and neither is worth crashing the shell over.
 */
export function normalizeThemeChoice(value) {
  const choice = String(value ?? "").trim().toLowerCase();
  return THEME_CHOICES.includes(choice) ? choice : DEFAULT_THEME_CHOICE;
}

/** True when the OS is currently asking for a light interface. */
export function prefersLight(win = globalThis.window) {
  try {
    return Boolean(win?.matchMedia?.("(prefers-color-scheme: light)")?.matches);
  } catch {
    return false;
  }
}

/**
 * Resolves a stored choice into the mode to actually paint.
 * Only "system" consults the OS; "light"/"dark" are absolute.
 */
export function resolveThemeMode(choice, win = globalThis.window) {
  const normalized = normalizeThemeChoice(choice);
  if (normalized === "light") return "light";
  if (normalized === "dark") return "dark";
  return prefersLight(win) ? "light" : "dark";
}

/** Reads the mode currently painted, for tests and diagnostics. */
export function getThemeMode(doc = globalThis.document) {
  const value = doc?.documentElement?.getAttribute(THEME_ATTRIBUTE);
  return THEME_MODES.includes(value) ? value : FALLBACK_THEME_MODE;
}
