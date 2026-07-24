export const LIVE_DOCK_STATUS = Object.freeze({
  IDLE: "idle",
  SUSPENDED: "suspended",
  LOADING: "loading",
  REFRESHING: "refreshing",
  READY: "ready",
  STALE: "stale",
  OFFLINE: "offline",
  RATE_LIMITED: "rate_limited",
  ERROR: "error",
  UNAVAILABLE: "unavailable",
});

const PERMANENT_STATUSES = new Set([400, 401, 403, 404, 409]);

function positiveId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function boundedText(value, max) {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : undefined;
}

function sameTarget(left, right) {
  return !!left
    && !!right
    && left.roomId === right.roomId
    && left.channelId === right.channelId;
}

function safeTarget(value) {
  const roomId = positiveId(value?.roomId);
  const channelId = positiveId(value?.channelId);
  if (!roomId || !channelId) return null;
  return {
    roomId,
    channelId,
    name: boundedText(value?.name, 120) || "Channel",
    kind: boundedText(value?.kind, 48) || "chat",
    ...(boundedText(value?.topic, 500) ? { topic: boundedText(value.topic, 500) } : {}),
    ...(boundedText(value?.readPolicy, 16) ? { readPolicy: boundedText(value.readPolicy, 16) } : {}),
    ...(boundedText(value?.postingState, 24)
      ? { postingState: boundedText(value.postingState, 24) }
      : {}),
    focusReturn: { roomId, channelId },
  };
}

export function createLiveDockController({ transport } = {}) {
  if (typeof transport !== "function") throw new TypeError("Live dock transport is required");

  let scope = null;
  let primary = null;
  let lifecycle = { eligible: false, visible: true, online: true };
  let scopeGeneration = 0;
  let requestGeneration = 0;
  let active = null;
  let lastSharedGeneration = null;
  const listeners = new Set();

  let snapshot = {
    scope: null,
    selection: null,
    eligible: false,
    suspended: false,
    status: LIVE_DOCK_STATUS.IDLE,
    projection: null,
    inFlight: false,
    requestGeneration: 0,
    staleDiscardedCount: 0,
    lastSharedGeneration: null,
    lastClosedReason: null,
  };

  function publish(patch) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener(snapshot);
  }

  function abortActive() {
    if (active?.abortController) active.abortController.abort();
    active = null;
  }

  function canRun() {
    return !!scope
      && !!snapshot.selection
      && lifecycle.eligible
      && lifecycle.visible
      && lifecycle.online;
  }

  function inactiveStatus() {
    if (!snapshot.selection) return LIVE_DOCK_STATUS.IDLE;
    if (!lifecycle.online) return LIVE_DOCK_STATUS.OFFLINE;
    return LIVE_DOCK_STATUS.SUSPENDED;
  }

  function close(reason = "user") {
    abortActive();
    requestGeneration += 1;
    lastSharedGeneration = null;
    publish({
      selection: null,
      projection: null,
      status: LIVE_DOCK_STATUS.IDLE,
      suspended: false,
      inFlight: false,
      requestGeneration,
      lastSharedGeneration: null,
      lastClosedReason: reason,
    });
  }

  function bind({
    verseId,
    actorUserId,
    primaryRoomId = null,
    primaryChannelId = null,
  } = {}) {
    const nextVerseId = positiveId(verseId);
    const nextActorUserId = positiveId(actorUserId);
    const nextScope = nextVerseId && nextActorUserId
      ? { verseId: nextVerseId, actorUserId: nextActorUserId }
      : null;
    const scopeChanged = scope?.verseId !== nextScope?.verseId
      || scope?.actorUserId !== nextScope?.actorUserId;
    primary = {
      roomId: positiveId(primaryRoomId),
      channelId: positiveId(primaryChannelId),
    };
    if (scopeChanged) {
      abortActive();
      scopeGeneration += 1;
      requestGeneration += 1;
      scope = nextScope;
      lastSharedGeneration = null;
      snapshot = {
        ...snapshot,
        scope: nextScope,
        selection: null,
        projection: null,
        status: LIVE_DOCK_STATUS.IDLE,
        suspended: false,
        inFlight: false,
        requestGeneration,
        lastSharedGeneration: null,
        lastClosedReason: "scope_change",
      };
      for (const listener of listeners) listener(snapshot);
      return true;
    }
    scope = nextScope;
    if (
      snapshot.selection
      && primary.roomId === snapshot.selection.roomId
      && primary.channelId === snapshot.selection.channelId
    ) {
      close("became_primary");
      return true;
    }
    return false;
  }

  function select(value) {
    const target = safeTarget(value);
    if (!target || !scope) return false;
    if (
      primary?.roomId === target.roomId
      && primary?.channelId === target.channelId
    ) {
      close("primary_target");
      return false;
    }
    abortActive();
    requestGeneration += 1;
    lastSharedGeneration = null;
    const runnable = lifecycle.eligible && lifecycle.visible && lifecycle.online;
    publish({
      selection: target,
      projection: null,
      status: runnable
        ? LIVE_DOCK_STATUS.LOADING
        : lifecycle.online
          ? LIVE_DOCK_STATUS.SUSPENDED
          : LIVE_DOCK_STATUS.OFFLINE,
      suspended: !lifecycle.eligible || !lifecycle.visible,
      inFlight: false,
      requestGeneration,
      lastSharedGeneration: null,
      lastClosedReason: null,
    });
    return true;
  }

  function setLifecycle({
    eligible = lifecycle.eligible,
    visible = lifecycle.visible,
    online = lifecycle.online,
  } = {}) {
    const wasActive = canRun();
    lifecycle = {
      eligible: eligible === true,
      visible: visible === true,
      online: online === true,
    };
    const activeNow = canRun();
    if (!activeNow) {
      abortActive();
      requestGeneration += 1;
      // Protected activity is not retained in a suspended presentation. The
      // memory-only target remains so a return to wide capacity can reauthorize.
      publish({
        eligible: lifecycle.eligible,
        suspended: !!snapshot.selection && (!lifecycle.eligible || !lifecycle.visible),
        projection: null,
        status: inactiveStatus(),
        inFlight: false,
        requestGeneration,
      });
    } else {
      publish({
        eligible: true,
        suspended: false,
        status: snapshot.projection ? snapshot.status : LIVE_DOCK_STATUS.LOADING,
      });
    }
    return { becameActive: !wasActive && activeNow };
  }

  async function refresh({
    sharedGeneration,
    force = false,
    reason = "shared_refresh",
  } = {}) {
    if (!canRun()) return null;
    const generationKey = String(sharedGeneration || "");
    if (!generationKey) return null;
    if (!force && lastSharedGeneration === generationKey) return snapshot.projection;
    if (active) {
      if (!force) return active.promise;
      abortActive();
    }

    const capturedScope = scopeGeneration;
    const capturedRequest = ++requestGeneration;
    const selected = snapshot.selection;
    const abortController = new AbortController();
    lastSharedGeneration = generationKey;
    publish({
      inFlight: true,
      requestGeneration: capturedRequest,
      lastSharedGeneration: generationKey,
      status: snapshot.projection
        ? LIVE_DOCK_STATUS.REFRESHING
        : LIVE_DOCK_STATUS.LOADING,
      refreshReason: reason,
    });

    const promise = (async () => {
      try {
        const projection = await transport({
          verseId: scope.verseId,
          actorUserId: scope.actorUserId,
          roomId: selected.roomId,
          channelId: selected.channelId,
          signal: abortController.signal,
        });
        if (
          capturedScope !== scopeGeneration
          || capturedRequest !== requestGeneration
          || !sameTarget(selected, snapshot.selection)
          || !canRun()
        ) {
          publish({ staleDiscardedCount: snapshot.staleDiscardedCount + 1 });
          return null;
        }
        publish({
          projection,
          status: LIVE_DOCK_STATUS.READY,
          inFlight: false,
        });
        return projection;
      } catch (error) {
        if (abortController.signal.aborted || error?.aborted || error?.name === "AbortError") {
          return null;
        }
        if (
          capturedScope !== scopeGeneration
          || capturedRequest !== requestGeneration
          || !sameTarget(selected, snapshot.selection)
        ) {
          publish({ staleDiscardedCount: snapshot.staleDiscardedCount + 1 });
          return null;
        }
        const status = Number(error?.status || 0);
        if (PERMANENT_STATUSES.has(status)) {
          close("target_unavailable");
          return null;
        }
        publish({
          status: status === 429
            ? LIVE_DOCK_STATUS.RATE_LIMITED
            : snapshot.projection
              ? LIVE_DOCK_STATUS.STALE
              : status === 0 && error?.isNetwork
                ? LIVE_DOCK_STATUS.OFFLINE
                : LIVE_DOCK_STATUS.ERROR,
          inFlight: false,
        });
        return null;
      }
    })();
    active = { promise, abortController, capturedRequest };
    try {
      return await promise;
    } finally {
      if (active?.capturedRequest === capturedRequest) active = null;
      if (capturedRequest === requestGeneration && snapshot.inFlight) {
        publish({ inFlight: false });
      }
    }
  }

  function stop() {
    abortActive();
    scopeGeneration += 1;
    requestGeneration += 1;
    scope = null;
    primary = null;
    lastSharedGeneration = null;
    snapshot = {
      ...snapshot,
      scope: null,
      selection: null,
      projection: null,
      status: LIVE_DOCK_STATUS.IDLE,
      suspended: false,
      inFlight: false,
      requestGeneration,
      lastSharedGeneration: null,
      lastClosedReason: "unmount",
    };
  }

  return Object.freeze({
    bind,
    select,
    close,
    setLifecycle,
    refresh,
    stop,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
  });
}

export const __test = Object.freeze({ sameTarget, safeTarget });
