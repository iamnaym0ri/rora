// Channel Hub — shared presentation derivation (alternative-layouts phase 1).
//
// ISOLATED + PURE. No React, no network, no Date.now, no authority. Every value
// here was previously derived inside `SwitchboardShell`; it is lifted so that
// ALL THREE presentation roots (Switchboard, Stage rail, Community map) read one
// derivation instead of each re-deriving identity, freshness or availability.
//
// Authority law is unchanged: nothing here decides whether an actor may do
// something. It reads already-validated envelopes and already-resolved control
// truth, exactly as the canonical shell did.

import { channelIsReadable, NETWORK_STATE } from "../switchboard/switchboardViewModel.js";

/**
 * Locate the open channel on the CURRENT wall page. The wall is paginated, so a
 * miss is normal and must fall through to the supplied `stageIdentity` rather
 * than blanking the stage.
 */
export function findWallChannel(wall, channelId) {
  if (channelId == null || !wall) return null;
  for (const room of wall.rooms || []) {
    for (const ch of room.channels || []) {
      if (channelIsReadable(ch) && ch.id === channelId) return { channel: ch, roomId: room.id };
    }
  }
  return null;
}

/**
 * The identity the stage mast renders. Wall-page identity when the node is on
 * this page; the independent `stageIdentity` envelope otherwise. NEVER derived
 * from a navigator's own rendering, so pagination can not change the open
 * conversation (blueprint P-6).
 */
export function resolveStageIdentity({ wall, selectedChannelId, view, stageIdentity }) {
  const selected = findWallChannel(wall, selectedChannelId);
  if (selected) {
    return {
      name: selected.channel.name,
      kind: selected.channel.kind,
      topic: selected.channel.topic,
      postingState: selected.channel.postingState,
      // PHASE 7.2 §5.3 — the restriction travels with the identity, because the
      // stage mast is the surface the COMPOSER sits under. Carrying the state
      // here and the reason somewhere else would put the two on different
      // refresh paths.
      postingRestriction: selected.channel.postingRestriction,
      postingRestrictedUntil: selected.channel.postingRestrictedUntil,
      readPolicy: selected.channel.readPolicy,
    };
  }
  return view === "channel" ? stageIdentity : null;
}

export function wallHasReadableChannels(wall) {
  return (wall?.rooms || []).some((room) => (room.channels || []).some(channelIsReadable));
}

/**
 * Generated rooms/channels are structure, not activity. A first-run floor can
 * therefore contain readable navigation without pretending that anyone has
 * spoken. Only already-projected message/activity material closes this state.
 */
export function wallHasConversationActivity(wall) {
  return (wall?.rooms || []).some((room) => (room.channels || []).some((channel) => {
    if (!channelIsReadable(channel)) return false;
    return Boolean(
      channel?.latest
      || (Array.isArray(channel?.recent) && channel.recent.length > 0)
      || channel?.mediaPreview
      || channel?.activityAt
      || Number(channel?.unreadCount || 0) > 0
    );
  }));
}

/**
 * Trigger availability for People / Material / Reference. Scope-driven from the
 * one context controller; the legacy harness path falls back to envelope
 * presence. Identical rule in all three layouts.
 */
export function resolveContextAvailability({ context, people, material, reference }) {
  return context?.availability || {
    people: !!people,
    material: !!material,
    reference: !!reference,
  };
}

/**
 * The typed freshness/failure decision. `loading` always skeletons; `initial` is
 * first entry and skeletons only while there is genuinely nothing to show.
 */
export function resolveNetworkPresentation({ network, wall, stage }) {
  const hasContent = wallHasReadableChannels(wall) || (stage?.messages?.length || 0) > 0;
  const isLoading =
    network?.state === NETWORK_STATE.LOADING
    || (network?.state === NETWORK_STATE.INITIAL && !hasContent);
  const showFullStatusPanel = !hasContent
    && (network?.httpError
      || network?.state === NETWORK_STATE.TYPED_DENIAL
      || network?.state === NETWORK_STATE.RECOVERABLE_ERROR);
  const showBanner = !showFullStatusPanel
    && (network?.httpError
      || [
        NETWORK_STATE.STALE,
        NETWORK_STATE.OFFLINE,
        NETWORK_STATE.RECOVERABLE_ERROR,
        NETWORK_STATE.TYPED_DENIAL,
      ].includes(network?.state));
  return { hasContent, isLoading, showFullStatusPanel: !!showFullStatusPanel, showBanner: !!showBanner };
}

/**
 * One derivation for every layout root. Given the same envelopes and the same
 * session state, all three roots see exactly the same presentation truth.
 */
export function deriveChannelHubPresentation({
  wall = null,
  stage = null,
  network = null,
  context = null,
  people = null,
  material = null,
  reference = null,
  stageIdentity = null,
  view = "floor",
  selectedChannelId = null,
}) {
  const identity = resolveStageIdentity({ wall, selectedChannelId, view, stageIdentity });
  const { hasContent, isLoading, showFullStatusPanel, showBanner } = resolveNetworkPresentation({
    network,
    wall,
    stage,
  });
  return {
    identity,
    hasContent,
    isLoading,
    showFullStatusPanel,
    showBanner,
    contextAvailability: resolveContextAvailability({ context, people, material, reference }),
    stageView: view === "channel" && identity ? "channel" : "floor",
    wallSelection: view === "channel" ? selectedChannelId : null,
    hasNextPage: !!wall?.nextCursor,
    quietStart: !wallHasConversationActivity(wall) && (stage?.messages?.length || 0) === 0,
  };
}
