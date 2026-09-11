// Channel Hub — presentation-host barrel.
//
// ISOLATED. Exports the stable host, the fixed layout registry and the shared
// presentation-session / wall / band models. It imports NO fixture module, NO
// backend module and NO live client.
//
// The registry is the seam the real runtime uses: the server resolves an
// authoritative semantic layout id from the Verse's own recipe instance and the
// runtime passes it in as `layoutId`. Nothing here implements, stores or infers
// that authority — an absent id resolves to canonical and an unknown id fails
// closed onto the typed unavailable surface.

export { default as ChannelHubPresentationHost } from "./ChannelHubPresentationHost.jsx";
export {
  CHANNEL_HUB_LAYOUT_CATALOG,
  channelHubLayoutCatalogIds,
  channelHubLayoutLabel,
  isRegisteredChannelHubLayoutId,
} from "./channelHubLayoutCatalog.js";
export {
  CHANNEL_HUB_LAYOUT,
  CHANNEL_HUB_CANONICAL_LAYOUT,
  CHANNEL_HUB_LAYOUT_ENTRIES,
  channelHubLayoutIds,
  resolveChannelHubLayout,
} from "./channelHubLayoutRegistry.js";
export { useChannelHubPresentationSession, CONTEXT_EXIT_MS } from "./useChannelHubPresentationSession.js";
export { useChannelWallModel } from "./useChannelWallModel.js";
export * from "./channelHubPresentationModel.js";
export * from "./channelHubLayoutBands.js";
