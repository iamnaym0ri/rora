// Channel Hub — the fixed, allowlisted frontend layout registry.
//
// THREE registered presentation roots; EXACTLY ONE is mounted at a time. Every
// entry is a STATIC import: no path, class name or module specifier is ever
// built from a value, so no request-controlled import can exist here.
//
// This registry is presentation only. It holds no authority, reads no storage,
// no cookie, no query parameter and no Config Core value, and it never persists
// a choice. An absent identifier resolves to canonical; an unknown identifier is
// REFUSED before any root is selected and renders the existing typed
// presentation-unavailable surface (never an arbitrary root, never a fallback
// that hides the fault).
//
// The authoritative layout id is supplied by the server, resolved from the
// created Verse's own recipe instance and projected through the canonical Verse
// bootstrap. Nothing in this file implements, anticipates or stores that
// authority — it only accepts an already-resolved id from its caller.
//
// The semantic identities and their user-facing copy come from the data-only
// `channelHubLayoutCatalog.js`, which the Creator also reads. This file adds the
// presentation binding — the static component import, the focus-recovery
// selectors and the launcher key — and nothing else.

import {
  CHANNEL_HUB_CANONICAL_LAYOUT as CATALOG_CANONICAL_LAYOUT,
  CHANNEL_HUB_LAYOUT as CATALOG_LAYOUT,
  CHANNEL_HUB_LAYOUT_CATALOG,
} from "./channelHubLayoutCatalog.js";
import { CHANNEL_HUB_LAUNCHER_KEY } from "./channelHubLauncherGeometry.js";
import SwitchboardLayoutRoot, {
  SWITCHBOARD_FOCUS_RECOVERY,
} from "../switchboard/SwitchboardLayoutRoot.jsx";
import StageRailLayoutRoot, {
  STAGE_RAIL_FOCUS_RECOVERY,
} from "./layouts/stageRail/StageRailLayoutRoot.jsx";
import CommunityMapLayoutRoot, {
  COMMUNITY_MAP_FOCUS_RECOVERY,
} from "./layouts/communityMap/CommunityMapLayoutRoot.jsx";

export const CHANNEL_HUB_LAYOUT = CATALOG_LAYOUT;

export const CHANNEL_HUB_CANONICAL_LAYOUT = CATALOG_CANONICAL_LAYOUT;

// The presentation binding for each catalogued identity. Keyed by the semantic
// id, so a new catalogue entry with no binding fails loudly at module load
// instead of resolving to nothing at runtime.
//
// `launcherKey` is the ONLY thing a layout publishes about the globally injected
// Command launcher. Neither alternative renders, wraps or re-hosts the launcher,
// and none of them touches its behaviour, ownership or access logic — the key
// simply lets the launcher's own stylesheet resolve a non-colliding anchor for
// each layout's chrome (blueprint P-4).
const LAYOUT_BINDINGS = Object.freeze({
  [CATALOG_LAYOUT.SWITCHBOARD]: Object.freeze({
    purpose: "The balanced default: community wall beside the conversation.",
    Root: SwitchboardLayoutRoot,
    focusRecovery: SWITCHBOARD_FOCUS_RECOVERY,
    launcherKey: CHANNEL_HUB_LAUNCHER_KEY.SWITCHBOARD,
  }),
  [CATALOG_LAYOUT.STAGE_RAIL]: Object.freeze({
    purpose:
      "Puts the conversation first — navigation compresses to a slim rail so history and composing get the room.",
    Root: StageRailLayoutRoot,
    focusRecovery: STAGE_RAIL_FOCUS_RECOVERY,
    launcherKey: CHANNEL_HUB_LAUNCHER_KEY.STAGE_RAIL,
  }),
  [CATALOG_LAYOUT.COMMUNITY_MAP]: Object.freeze({
    purpose:
      "Puts the community first — rooms and activity are the home view, and a conversation opens above it.",
    Root: CommunityMapLayoutRoot,
    focusRecovery: COMMUNITY_MAP_FOCUS_RECOVERY,
    launcherKey: CHANNEL_HUB_LAUNCHER_KEY.COMMUNITY_MAP,
  }),
});

export const CHANNEL_HUB_LAYOUT_ENTRIES = Object.freeze(
  CHANNEL_HUB_LAYOUT_CATALOG.map((entry) => {
    const binding = LAYOUT_BINDINGS[entry.id];
    if (!binding) {
      throw new Error("Channel Hub layout has no presentation binding: " + entry.id);
    }
    return Object.freeze({
      id: entry.id,
      label: entry.label,
      summary: entry.summary,
      canonical: entry.canonical,
      purpose: binding.purpose,
      Root: binding.Root,
      focusRecovery: binding.focusRecovery,
      launcherKey: binding.launcherKey,
    });
  }),
);

const BY_ID = new Map(CHANNEL_HUB_LAYOUT_ENTRIES.map((entry) => [entry.id, entry]));

export function channelHubLayoutIds() {
  return CHANNEL_HUB_LAYOUT_ENTRIES.map((entry) => entry.id);
}

/**
 * Fail-closed layout resolution, in the SAME typed shape the existing
 * presentation decision uses.
 *
 * @param {string|null|undefined} layoutId
 * @returns {{ entry: object|null, diagnostic: string|null }}
 *   `entry` is the single root to mount; `diagnostic` is non-null only when the
 *   caller must render the typed unavailable surface instead.
 */
export function resolveChannelHubLayout(layoutId) {
  if (layoutId == null || layoutId === "") {
    return Object.freeze({ entry: BY_ID.get(CHANNEL_HUB_CANONICAL_LAYOUT), diagnostic: null });
  }
  if (typeof layoutId !== "string") {
    return Object.freeze({ entry: null, diagnostic: "canonical_layout_value_invalid" });
  }
  const entry = BY_ID.get(layoutId);
  if (!entry) {
    return Object.freeze({ entry: null, diagnostic: "canonical_layout_value_invalid" });
  }
  return Object.freeze({ entry, diagnostic: null });
}

/**
 * The launcher anchor for a resolved layout id (blueprint P-4).
 *
 * The globally injected Command launcher is `position: fixed` and a SIBLING of
 * the layout root, so it cannot inherit anything the root publishes; its
 * stylesheet reads this one bounded attribute value instead. An id that names no
 * registered root falls back to the CANONICAL anchor on purpose: the host is
 * already rendering the typed unavailable surface, and the launcher — the only
 * way out of a sealed self-verse — must still be reachable at a known position.
 */
export function channelHubLauncherKeyForLayout(layoutId) {
  return resolveChannelHubLayout(layoutId).entry?.launcherKey
    || BY_ID.get(CHANNEL_HUB_CANONICAL_LAYOUT).launcherKey;
}
