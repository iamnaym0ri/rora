/**
 * Whether an image that failed to load is someone's profile picture, so it can
 * fall back to the black default avatar instead of the generic "unavailable"
 * picture (owner, 2026-10-01: the @rora account's picture file is gone, and
 * its posts showed the unavailable icon where a profile picture belongs).
 *
 * Two signals, either is enough:
 * - the Media Gateway's v1 object URL carries the storage key, base64url, in
 *   its path (`/media/v1/o/<key>.<signature>.<ext>`), and profile pictures
 *   live in a `pfp/` folder;
 * - the image is styled as an avatar (`avatar` or `pfp` in its class, or it
 *   sits inside an element whose class names an avatar).
 */
export function isProfilePictureMedia(url, { className = "", element = null } = {}) {
  const classes = String(element?.className && typeof element.className === "string" ? element.className : className || "");
  if (/avatar|pfp/i.test(classes)) return true;
  if (element?.closest?.('[class*="avatar"], [class*="pfp"]')) return true;
  try {
    const path = new URL(String(url || ""), "https://media.invalid").pathname;
    const match = /^\/media\/v1\/o\/([A-Za-z0-9_-]+)\./.exec(path);
    if (!match) return false;
    const base64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const key = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    return /(^|[/|])pfp\//.test(key);
  } catch {
    return false;
  }
}
