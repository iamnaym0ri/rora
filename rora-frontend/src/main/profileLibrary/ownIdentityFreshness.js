import { resourceCache as defaultCache } from "../../platform/resourceCache.js";
import { conversationMemory as defaultMemory } from "../messages/lib/conversationMemory.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";

/**
 * Own changes win over every cache (refinement list 03 A4; owner: "don't let
 * caching interfere with updates such as changing one's pfp … it should tell
 * the server to serve the new one and then caching will pick up the new
 * stuff"). A new picture has a new URL (the server names every upload anew),
 * so when the account's own picture, banner or background changes, every
 * cached copy that shows the old URL takes the new one at once: the
 * resourceCache entries (profiles, hub, the Joined feed's first page), the
 * remembered and kept conversations, and the screens mounted now
 * (OWN_IDENTITY_CHANGED). The account's own profile, and anything naming it,
 * is read again on its next open (a name change included).
 */
export const OWN_IDENTITY_CHANGED = "rora:own-identity-changed";
const VISUALS = ["pfp", "banner", "background"];

// This session's own picture changes, old URL -> new. The signed-in user
// (`/me`, the session's copy) can keep naming the old picture after one
// published later (A16, list 03: /me answered the old pfp after the profile
// read had the new one), so what shows the signed-in user's picture (the dock)
// draws it through `swapOwnUrl`. Forgotten on every session reset.
let ownSwaps = new Map();
let swapVersion = 0;
const swapListeners = new Set();
nativeSessionBoundary.onReset(() => { ownSwaps = new Map(); swapVersion += 1; swapListeners.forEach((fn) => fn()); });

/** The newest URL for one of our own pictures this session (the URL itself when unchanged). */
export function swapOwnUrl(url) {
  let current = typeof url === "string" ? url : "";
  for (let hops = 0; hops < 8 && ownSwaps.has(current); hops += 1) current = ownSwaps.get(current);
  return current || url;
}
export const ownSwapVersion = () => swapVersion;
export function subscribeOwnSwaps(fn) { swapListeners.add(fn); return () => swapListeners.delete(fn); }

const text = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The account's own picture, banner, background and name, from a Main profile
 * payload (`core.profilePicture`, `banner.bannerPicture`,
 * `banner.backgroundImage`) or the signed-in user (`pfp`, `banner`).
 */
export function ownVisuals(source) {
  const core = source?.core && typeof source.core === "object" ? source.core : source || {};
  const banner = source?.banner && typeof source.banner === "object" ? source.banner : {};
  return {
    pfp: text(core.profilePicture || core.pfp || core.avatar),
    banner: text(banner.bannerPicture || (typeof core.banner === "string" ? core.banner : "")),
    background: text(banner.backgroundImage || core.background),
    name: text(core.name ?? core.displayName),
    username: text(core.username),
  };
}

// A URL that only this account's picture uses: not empty, not one of Rora's
// shared defaults (profileDefaults.js: /brand/default-avatar.png), which others
// show too.
const ownUrl = (url) => Boolean(url) && url.length >= 12 && !/\/brand\//i.test(url)
  && !/default[-_]?(pfp|avatar|banner|background)/i.test(url);

/** `[old, new]` for each own picture whose URL changed. */
export function changedUrlPairs(before, after) {
  const pairs = [];
  for (const field of VISUALS) {
    const old = text(before?.[field]);
    const next = text(after?.[field]);
    if (ownUrl(old) && next && old !== next && !pairs.some(([seen]) => seen === old)) pairs.push([old, next]);
  }
  return pairs;
}

/**
 * `value` with every string equal to an old URL replaced by its new one; the
 * same object when nothing matched (so callers can tell nothing changed).
 */
export function replaceUrls(value, pairs) {
  if (!pairs?.length) return value;
  const map = new Map(pairs);
  const walk = (node) => {
    if (typeof node === "string") return map.has(node) ? map.get(node) : node;
    if (!node || typeof node !== "object") return node;
    if (Array.isArray(node)) {
      let changed = false;
      const out = node.map((item) => { const next = walk(item); if (next !== item) changed = true; return next; });
      return changed ? out : node;
    }
    let changed = false;
    const out = {};
    for (const [key, item] of Object.entries(node)) {
      const next = walk(item);
      if (next !== item) changed = true;
      out[key] = next;
    }
    return changed ? out : node;
  };
  return walk(value);
}

/**
 * The account's own identity changed from `before` to `after` (ownVisuals of
 * each). Returns the URL pairs applied.
 */
export function applyOwnIdentityChange(account, before, after, { cache = defaultCache, memory = defaultMemory,
  target = typeof window !== "undefined" ? window : null } = {}) {
  if (account == null || account === "") return [];
  const pairs = changedUrlPairs(before, after);
  if (pairs.length) {
    for (const [old, next] of pairs) ownSwaps.set(old, next);
    swapVersion += 1;
    swapListeners.forEach((fn) => { try { fn(); } catch { /* keep going */ } });
    cache.rewrite?.(String(account), (data) => replaceUrls(data, pairs));
    memory.rewrite?.(String(account), (data) => replaceUrls(data, pairs));
  }
  const renamed = text(before?.name) !== text(after?.name) || text(before?.username) !== text(after?.username);
  if (pairs.length || renamed) {
    // Whatever shows this account is read again on its next open.
    cache.invalidate?.(`profile:${account}`, String(account));
    cache.invalidate?.("profile.resolve:", String(account));
    try {
      target?.dispatchEvent?.(new CustomEvent(OWN_IDENTITY_CHANGED, { detail: { account: String(account), pairs, renamed } }));
    } catch { /* no window: nothing mounted to tell */ }
  }
  return pairs;
}
