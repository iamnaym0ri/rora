export const TARGET_AUTHORITY_STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  READY: "ready",
  EMPTY: "empty",
  UNAVAILABLE: "unavailable",
});

const MESSAGES = Object.freeze({
  loading: "Loading authorized targets…",
  empty: "No narrower authorized targets are available for this surface.",
  offline: "Targets are unavailable while you are offline. Your local draft is preserved.",
  unauthorized: "Target authority is no longer authorized for this session. Your local draft is preserved.",
  forbidden: "This session is not allowed to load narrower targets for this surface. Your local draft is preserved.",
  not_found: "Target authority is not available for this surface. Your local draft is preserved.",
  rate_limited: "Target loading is temporarily rate limited. Your local draft is preserved; retry shortly.",
  invalid_response: "Target authority returned an incompatible response. Your local draft is preserved.",
  dependency_unavailable: "Authorized targets could not be loaded. Your local draft is preserved.",
});

function state(status, code = null, message = null) {
  return Object.freeze({ status, code, message });
}

export function idleTargetAuthorityState() {
  return state(TARGET_AUTHORITY_STATUS.IDLE);
}

export function loadingTargetAuthorityState() {
  return state(TARGET_AUTHORITY_STATUS.LOADING, null, MESSAGES.loading);
}

export function surfaceRequiresTargetAuthority(section) {
  return Array.isArray(section?.declaredScopeIds)
    && section.declaredScopeIds.some((scopeId) =>
      typeof scopeId === "string"
      && (scopeId.startsWith("group:") || scopeId.startsWith("entity:")));
}

export function shouldRequestTargetAuthority({ currentState, pending, retry = false }) {
  if (pending) return false;
  if (retry) return currentState?.status === TARGET_AUTHORITY_STATUS.UNAVAILABLE;
  return !currentState || currentState.status === TARGET_AUTHORITY_STATUS.IDLE;
}

function validPage(page) {
  return !!page
    && typeof page === "object"
    && Array.isArray(page.items)
    && (page.nextCursor === null || typeof page.nextCursor === "string");
}

export function targetAuthorityPageState(page) {
  if (!validPage(page)) {
    return state(
      TARGET_AUTHORITY_STATUS.UNAVAILABLE,
      "invalid_response",
      MESSAGES.invalid_response,
    );
  }
  const hasNarrowerTarget = page.items.some((item) =>
    item?.scope?.kind === "group" || item?.scope?.kind === "entity");
  return hasNarrowerTarget
    ? state(TARGET_AUTHORITY_STATUS.READY)
    : state(TARGET_AUTHORITY_STATUS.EMPTY, null, MESSAGES.empty);
}

export function targetAuthorityFailureState(error, { online = true } = {}) {
  const status = Number(error?.response?.status || 0);
  let code = "dependency_unavailable";
  if (!online || error?.code === "ERR_NETWORK") code = "offline";
  else if (status === 401) code = "unauthorized";
  else if (status === 403) code = "forbidden";
  else if (status === 404) code = "not_found";
  else if (status === 429) code = "rate_limited";
  return state(TARGET_AUTHORITY_STATUS.UNAVAILABLE, code, MESSAGES[code]);
}

// One request lifecycle with no React dependency. Callers own deduplication and
// cancellation; this seam owns honest state publication and stale suppression.
export async function runTargetAuthorityRequest({
  load,
  signal,
  isCurrent,
  isOnline = () => true,
  onPage,
  onState,
}) {
  onState(loadingTargetAuthorityState());
  try {
    const page = await load();
    if (signal?.aborted || !isCurrent()) return null;
    const nextState = targetAuthorityPageState(page);
    if (nextState.code !== "invalid_response") onPage(page);
    onState(nextState);
    return nextState;
  } catch (error) {
    if (signal?.aborted || !isCurrent()) return null;
    const nextState = targetAuthorityFailureState(error, { online: isOnline() });
    onState(nextState);
    return nextState;
  }
}
