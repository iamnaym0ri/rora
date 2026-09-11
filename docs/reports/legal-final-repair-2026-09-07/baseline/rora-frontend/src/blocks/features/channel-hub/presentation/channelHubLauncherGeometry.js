// Channel Hub — the launcher-anchor vocabulary (blueprint P-4).
//
// The self-verse Command launcher is a GLOBAL primitive: it is injected once per
// Verse by the shell, above every layout root. No Channel Hub layout renders it,
// wraps it, re-hosts it or changes its behaviour, ownership, eligibility or
// access logic. The only problem the alternative layouts create for it is
// GEOMETRIC: the accepted anchor encodes the canonical 124px mast and its
// context island, and neither alternative has that chrome.
//
// The launcher is `position: fixed` and is a SIBLING of the layout root, so it
// can never inherit a custom property the root publishes. Its identity is
// therefore carried by one bounded attribute value, stamped on `.verse-surface`
// and consumed by the launcher's own stylesheet, which stays the single owner of
// puck geometry.
//
// This module is deliberately free of JSX and CSS imports so that both the
// production caller and the isolation contracts can read it.

export const CHANNEL_HUB_LAUNCHER_KEY = Object.freeze({
  SWITCHBOARD: "switchboard",
  STAGE_RAIL: "stage_forward_rail",
  COMMUNITY_MAP: "community_map",
});

// Production is pinned to the canonical arrangement, so the accepted puck
// anchor is unchanged for every live Verse.
export const CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY = CHANNEL_HUB_LAUNCHER_KEY.SWITCHBOARD;

// The reserved slot each alternative keeps clear at its top inline-end corner,
// in CSS px: puck width + its viewport inset + breathing room. These are the
// values `--chx-launcher-gutter` carries in channelHubLayoutTokens.css and are
// asserted against that stylesheet by contract, so JS and CSS cannot drift.
export const CHANNEL_HUB_LAUNCHER_GUTTER = Object.freeze({
  desktop: 82,
  phone: 68,
});

export const CHANNEL_HUB_LAUNCHER_KEYS = Object.freeze(Object.values(CHANNEL_HUB_LAUNCHER_KEY));
