import {
  createHubFloorState,
  decideHubHistoryTransition,
  parseHubUrlCandidate,
  resolveHubSemanticState,
  serializeHubUrlTarget,
  transitionHubTarget,
} from "../contracts/semanticState.js";

export const HUB_HISTORY_STATE_KEY = "__channelHubSemanticV1";

export function semanticSelection(state) {
  if (state?.view === "channel") {
    return {
      view: "channel",
      roomId: state.primary.roomId,
      channelId: state.primary.channelId,
      fallbackReason: state.entry?.fallbackReason || null,
    };
  }
  return {
    view: "floor",
    fallbackReason: state?.entry?.fallbackReason || null,
  };
}

export async function resolveInitialSwitchboardState({
  verseId,
  search,
  resumePointer,
  authorizeTarget,
} = {}) {
  return resolveHubSemanticState({
    verseId,
    urlCandidate: parseHubUrlCandidate(search),
    resumePointer,
    authorizeTarget,
  });
}

// Back/forward is an explicit semantic command. A history entry with no target
// means Floor; it must not immediately reopen the saved resume target.
export async function resolveHistorySwitchboardState({ verseId, search, authorizeTarget } = {}) {
  const candidate = parseHubUrlCandidate(search);
  if (!candidate.present) return createHubFloorState({ verseId });
  return resolveHubSemanticState({
    verseId,
    urlCandidate: candidate,
    resumePointer: null,
    authorizeTarget,
  });
}

export function nextSwitchboardState(current, target) {
  return transitionHubTarget(current, target);
}

export function writeSwitchboardHistory({ history, location, fromSearch, state, cause } = {}) {
  const decision = decideHubHistoryTransition({ fromSearch, toState: state, cause });
  if (decision.method === "none") return decision;
  const nextState = {
    ...(history.state && typeof history.state === "object" ? history.state : {}),
    [HUB_HISTORY_STATE_KEY]: true,
  };
  const url = `${location.pathname}${decision.search}${location.hash || ""}`;
  if (decision.method === "push") history.pushState(nextState, "", url);
  else history.replaceState(nextState, "", url);
  return decision;
}

export function stampCurrentSwitchboardHistory({ history, location, state } = {}) {
  const search = serializeHubUrlTarget(state);
  const nextState = {
    ...(history.state && typeof history.state === "object" ? history.state : {}),
    [HUB_HISTORY_STATE_KEY]: true,
  };
  history.replaceState(nextState, "", `${location.pathname}${search}${location.hash || ""}`);
}

