// Channel Hub — the DATA-ONLY layout vocabulary.
//
// Exactly one thing lives here: the semantic identity of each registered Channel
// Hub layout, plus the user-facing copy a selection UI needs. There is no React
// import, no component reference, no stylesheet, no network call and no
// persistence, so the Creator can read it without pulling a single presentation
// module into its chunk.
//
// Two consumers bind to it:
//   · `channelHubLayoutRegistry.js` attaches the static component imports,
//     focus-recovery selectors and launcher keys (presentation concerns);
//   · `VerseCreatorFlow.jsx` renders the selector and the review summary.
//
// The server owns the same vocabulary in
// `backend-logic/verseArch/channelHub/layoutSelection.js`. The duplication is
// deliberate — the client must not treat a value as valid merely because the
// server sent it — and `backend-logic/tests/channelHubLayoutSelectionContract.mjs`
// asserts the two lists cannot silently diverge.

export const CHANNEL_HUB_LAYOUT = Object.freeze({
  SWITCHBOARD: "channel_hub.layout.switchboard.v1",
  STAGE_RAIL: "channel_hub.layout.stage_forward_rail.v1",
  COMMUNITY_MAP: "channel_hub.layout.community_map.v1",
});

export const CHANNEL_HUB_CANONICAL_LAYOUT = CHANNEL_HUB_LAYOUT.SWITCHBOARD;

// The recipe this vocabulary belongs to. A selection is offered for nothing else.
export const CHANNEL_HUB_LAYOUT_RECIPE_KEY = "channel_hub";

export const CHANNEL_HUB_LAYOUT_CATALOG = Object.freeze([
  Object.freeze({
    id: CHANNEL_HUB_LAYOUT.SWITCHBOARD,
    label: "Switchboard",
    summary: "Balanced community wall and conversation stage.",
    canonical: true,
  }),
  Object.freeze({
    id: CHANNEL_HUB_LAYOUT.STAGE_RAIL,
    label: "Stage Forward Rail",
    summary: "Conversation-forward layout with a compact navigation rail.",
    canonical: false,
  }),
  Object.freeze({
    id: CHANNEL_HUB_LAYOUT.COMMUNITY_MAP,
    label: "Community Map",
    summary: "Spatial community overview with a summoned conversation stage.",
    canonical: false,
  }),
]);

const CATALOG_BY_ID = new Map(CHANNEL_HUB_LAYOUT_CATALOG.map((entry) => [entry.id, entry]));

export function channelHubLayoutCatalogIds() {
  return CHANNEL_HUB_LAYOUT_CATALOG.map((entry) => entry.id);
}

export function isRegisteredChannelHubLayoutId(value) {
  return typeof value === "string" && CATALOG_BY_ID.has(value);
}

// The label a selection UI shows for an id. Never falls back to the raw id — an
// unknown id has no user-facing name, and the caller must not invent one.
export function channelHubLayoutLabel(id) {
  return CATALOG_BY_ID.get(id)?.label || null;
}

/**
 * Normalize the value the server projected on the canonical Verse bootstrap
 * into the id the presentation host is given.
 *
 * ABSENT (undefined / null / "") is the only case that resolves to the canonical
 * Switchboard — that is what keeps every Verse created before this coordinate
 * existed rendering exactly as it does today. Anything else is passed through
 * UNCHANGED so the fixed registry, and only the fixed registry, decides whether
 * it names a real root. A value this function does not understand must reach the
 * typed unavailable surface, never a silent canonical fallback that hides the
 * fault and never a root chosen from an unvalidated string.
 */
export function channelHubLayoutIdFromProjection(projected) {
  if (projected === undefined || projected === null || projected === "") {
    return CHANNEL_HUB_CANONICAL_LAYOUT;
  }
  return projected;
}
