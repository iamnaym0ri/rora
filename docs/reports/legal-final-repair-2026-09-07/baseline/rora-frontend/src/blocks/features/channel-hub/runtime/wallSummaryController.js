// Phase 4A-R3B — one actor/Verse-scoped request and refresh owner for the R2
// wall. Framework-free and dependency-injected for fake-clock/race contracts.

export const WALL_REFRESH_REASON = Object.freeze({
  INITIAL: "initial",
  TIMER: "timer",
  VISIBILITY: "visibility",
  RECONNECT: "reconnect",
  MANUAL: "manual",
  SELECTION_REVALIDATE: "selection_revalidate",
  PAGINATION: "pagination",
  TARGET_DISCOVERY: "target_discovery",
});

export const WALL_NETWORK_STATE = Object.freeze({
  INITIAL: "initial",
  LOADING: "loading",
  EMPTY: "empty",
  READY: "ready",
  STALE: "stale",
  OFFLINE: "offline",
  RECOVERABLE_ERROR: "recoverable_error",
  TYPED_DENIAL: "typed_denial",
});

export const WALL_CONTROLLER_LIMITS = Object.freeze({
  PAGE_SIZE: 30,
  REFRESH_MS: 30_000,
  MAX_RETRIES: 2,
  MAX_DISCOVERY_PAGES: 20,
  MAX_RETRY_DELAY_MS: 30_000,
});

const PERMANENT_STATUSES = new Set([400, 401, 403, 404, 409]);
const RECOVERABLE_STATUSES = new Set([429, 503]);

function positiveId(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function targetKey(roomId, channelId) {
  return `${roomId}:${channelId}`;
}

function channelIdentity(channel, room) {
  if (!channel || channel.access !== "readable") return null;
  return {
    roomId: channel.roomId,
    roomName: room?.name || "Room",
    channelId: channel.id,
    name: channel.name,
    kind: channel.kind,
    ...(channel.topic != null ? { topic: channel.topic } : {}),
    postingState: channel.postingState,
    readPolicy: channel.readPolicy,
    slug: channel.slug,
  };
}

function indexTargets(wall, targetMap) {
  for (const room of wall?.rooms || []) {
    for (const channel of room.channels || []) {
      const identity = channelIdentity(channel, room);
      if (identity) targetMap.set(targetKey(room.id, channel.id), identity);
    }
  }
}

function earliestPresenceExpiry(wall, nowMs) {
  let earliest = null;
  for (const room of wall?.rooms || []) {
    for (const channel of room.channels || []) {
      const expiresAt = Date.parse(channel?.presence?.expiresAt || "");
      if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) continue;
      if (earliest == null || expiresAt < earliest) earliest = expiresAt;
    }
  }
  return earliest;
}

export function expireStaleWallPresence(wall, nowMs = Date.now()) {
  if (!wall) return wall;
  let changed = false;
  const rooms = wall.rooms.map((room) => {
    let roomChanged = false;
    const channels = room.channels.map((channel) => {
      const expiresAt = Date.parse(channel?.presence?.expiresAt || "");
      if (!Number.isFinite(expiresAt) || expiresAt > nowMs) return channel;
      if (!channel.presence || channel.presence.activeCount <= 0) return channel;
      changed = true;
      roomChanged = true;
      return { ...channel, presence: { activeCount: 0 } };
    });
    return roomChanged ? { ...room, channels } : room;
  });
  return changed ? { ...wall, rooms } : wall;
}

function mergeWallPages(head, page) {
  const rooms = new Map();
  const seenChannels = new Set();
  for (const source of [head, page]) {
    for (const room of source?.rooms || []) {
      if (!rooms.has(room.id)) rooms.set(room.id, { id: room.id, name: room.name, channels: [] });
      const output = rooms.get(room.id);
      for (const channel of room.channels || []) {
        if (seenChannels.has(channel.id)) continue;
        seenChannels.add(channel.id);
        output.channels.push(channel);
      }
    }
  }
  return {
    ...head,
    generatedAt: page.generatedAt,
    nextCursor: page.nextCursor ?? null,
    rooms: [...rooms.values()],
  };
}

function defaultWait(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (!signal) return;
    const onAbort = () => {
      clearTimeout(timer);
      const error = new Error("aborted");
      error.name = "AbortError";
      reject(error);
    };
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
}

function retryDelay(error, attempt) {
  if (Number.isFinite(error?.retryAfterMs)) {
    return Math.min(WALL_CONTROLLER_LIMITS.MAX_RETRY_DELAY_MS, Math.max(0, error.retryAfterMs));
  }
  return Math.min(WALL_CONTROLLER_LIMITS.MAX_RETRY_DELAY_MS, 1000 * (2 ** attempt));
}

function typedNetwork(error, hasWall, online) {
  const status = Number(error?.status || 0);
  if (!online || (status === 0 && error?.isNetwork)) {
    return { state: WALL_NETWORK_STATE.OFFLINE };
  }
  if (PERMANENT_STATUSES.has(status)) {
    return { state: WALL_NETWORK_STATE.TYPED_DENIAL, httpError: { status } };
  }
  if (hasWall) {
    return { state: WALL_NETWORK_STATE.STALE, httpError: status ? { status } : undefined };
  }
  return {
    state: WALL_NETWORK_STATE.RECOVERABLE_ERROR,
    httpError: { status: status || 503 },
  };
}

export function createWallSummaryController({
  transport,
  wait = defaultWait,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  // Backward-compatible injection names retained for existing pure callers.
  setIntervalFn = null,
  clearIntervalFn = null,
  now = () => Date.now(),
  refreshMs = WALL_CONTROLLER_LIMITS.REFRESH_MS,
  pageSize = WALL_CONTROLLER_LIMITS.PAGE_SIZE,
} = {}) {
  if (typeof transport !== "function") throw new Error("Wall controller transport is required");

  let scope = null;
  let scopeGeneration = 0;
  let requestGeneration = 0;
  let active = null;
  let trailingRefresh = null;
  const scheduleFn = setIntervalFn || setTimeoutFn;
  const clearScheduleFn = clearIntervalFn || clearTimeoutFn;
  let intervalId = null;
  let nextRefreshAt = null;
  let started = false;
  let visible = true;
  let online = true;
  let nextCursor = null;
  let headWall = null;
  let targetMap = new Map();
  const listeners = new Set();

  let snapshot = {
    scope: null,
    wall: null,
    lifecycle: { visible, online },
    network: { state: WALL_NETWORK_STATE.INITIAL },
    inFlight: false,
    requestGeneration: 0,
    staleDiscardedCount: 0,
    retryAttempt: 0,
    lastRefreshReason: null,
  };

  function publish(patch) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener(snapshot);
  }

  function stopTimer() {
    if (intervalId != null) clearScheduleFn(intervalId);
    intervalId = null;
    nextRefreshAt = null;
  }

  function startTimer({ resetRefresh = false } = {}) {
    if (intervalId != null) clearScheduleFn(intervalId);
    intervalId = null;
    if (!started || !scope || !visible || !online) return;
    const nowMs = now();
    if (resetRefresh || nextRefreshAt == null) nextRefreshAt = nowMs + refreshMs;
    const expiryAt = earliestPresenceExpiry(snapshot.wall, nowMs);
    const wakeAt = Math.min(nextRefreshAt, expiryAt ?? Number.POSITIVE_INFINITY);
    const delay = Math.max(1, wakeAt - nowMs);
    intervalId = scheduleFn(() => {
      intervalId = null;
      const tickNow = now();
      const nextWall = expireStaleWallPresence(snapshot.wall, tickNow);
      if (nextWall !== snapshot.wall) {
        headWall = expireStaleWallPresence(headWall, tickNow);
        publish({ wall: nextWall });
      }
      const shouldRefresh = nextRefreshAt != null && tickNow >= nextRefreshAt;
      if (shouldRefresh) nextRefreshAt = tickNow + refreshMs;
      startTimer();
      if (shouldRefresh) void refresh(WALL_REFRESH_REASON.TIMER);
    }, delay);
  }

  function abortActive() {
    if (active?.abortController) active.abortController.abort();
    active = null;
    trailingRefresh = null;
  }

  function isCurrent(capturedScope, capturedRequest) {
    return started
      && capturedScope === scopeGeneration
      && capturedRequest === requestGeneration;
  }

  function shouldRetry(error, attempt) {
    const status = Number(error?.status || 0);
    return attempt < WALL_CONTROLLER_LIMITS.MAX_RETRIES
      && (RECOVERABLE_STATUSES.has(status) || (status === 0 && error?.isNetwork));
  }

  function queueTrailing(reason) {
    // One boolean-equivalent trailing refresh. The latest reason is diagnostic
    // only; it never creates multiple follow-up requests.
    trailingRefresh = reason || WALL_REFRESH_REASON.MANUAL;
  }

  async function runRequest({ mode, cursor = null, reason }) {
    if (!scope || !started) return null;
    if (active) {
      if (mode === "head") queueTrailing(reason);
      do {
        const priorActive = active;
        await priorActive.promise.catch(() => null);
        if (!scope || !started) return null;
      } while (active);
      if (mode === "head") return snapshot.wall;
    }

    const capturedScope = scopeGeneration;
    const capturedRequest = ++requestGeneration;
    const abortController = new AbortController();
    const priorWall = snapshot.wall;
    publish({
      inFlight: true,
      requestGeneration: capturedRequest,
      retryAttempt: 0,
      lastRefreshReason: reason,
      network: priorWall
        ? snapshot.network
        : { state: WALL_NETWORK_STATE.LOADING },
    });

    const promise = (async () => {
      let attempt = 0;
      while (true) {
        try {
          const result = await transport({
            verseId: scope.verseId,
            actorUserId: scope.actorUserId,
            limit: pageSize,
            cursor,
            signal: abortController.signal,
          });
          if (!isCurrent(capturedScope, capturedRequest)) {
            publish({ staleDiscardedCount: snapshot.staleDiscardedCount + 1 });
            return null;
          }
          const liveResult = expireStaleWallPresence(result, now());
          if (mode === "head") {
            headWall = liveResult;
            nextCursor = liveResult.nextCursor ?? null;
            targetMap = new Map();
            indexTargets(liveResult, targetMap);
            publish({
              wall: liveResult,
              network: {
                state: (liveResult.rooms || []).some((room) => (room.channels || []).length > 0)
                  ? WALL_NETWORK_STATE.READY
                  : WALL_NETWORK_STATE.EMPTY,
                generatedAt: liveResult.generatedAt,
              },
            });
            startTimer();
          } else if (mode === "append") {
            indexTargets(liveResult, targetMap);
            headWall = mergeWallPages(headWall, liveResult);
            nextCursor = liveResult.nextCursor ?? null;
            publish({
              wall: headWall,
              network: { state: WALL_NETWORK_STATE.READY, generatedAt: liveResult.generatedAt },
            });
          } else {
            indexTargets(liveResult, targetMap);
          }
          return result;
        } catch (error) {
          if (error?.aborted || error?.name === "AbortError" || abortController.signal.aborted) return null;
          if (!isCurrent(capturedScope, capturedRequest)) {
            publish({ staleDiscardedCount: snapshot.staleDiscardedCount + 1 });
            return null;
          }
          if (shouldRetry(error, attempt) && online && visible) {
            publish({
              retryAttempt: attempt + 1,
              network: snapshot.wall
                ? { state: WALL_NETWORK_STATE.STALE, httpError: error?.status ? { status: error.status } : undefined }
                : { state: WALL_NETWORK_STATE.RECOVERABLE_ERROR, httpError: { status: error?.status || 503 } },
            });
            try {
              await wait(retryDelay(error, attempt), abortController.signal);
            } catch {
              return null;
            }
            attempt += 1;
            continue;
          }

          const status = Number(error?.status || 0);
          const clearActorData = status === 401 || status === 403 || status === 404 || status === 409;
          if (status === 400 && mode !== "head") nextCursor = null;
          if (clearActorData) {
            headWall = null;
            nextCursor = null;
            targetMap = new Map();
          }
          publish({
            wall: clearActorData ? null : snapshot.wall,
            network: typedNetwork(error, !!snapshot.wall && !clearActorData, online),
          });
          return null;
        }
      }
    })();

    active = { promise, abortController, mode, capturedRequest };
    try {
      return await promise;
    } finally {
      if (active?.capturedRequest === capturedRequest) active = null;
      if (isCurrent(capturedScope, capturedRequest)) publish({ inFlight: false });
      const trailing = trailingRefresh;
      trailingRefresh = null;
      if (trailing && started && scope && visible && online) {
        void refresh(trailing);
      }
    }
  }

  async function refresh(reason = WALL_REFRESH_REASON.MANUAL) {
    if (!scope || !started) return null;
    if (!visible || !online) return snapshot.wall;
    if (active) {
      queueTrailing(reason);
      return active.promise;
    }
    return runRequest({ mode: "head", cursor: null, reason });
  }

  async function append() {
    while (active) {
      const priorActive = active;
      await priorActive.promise.catch(() => null);
      if (!scope || !started) return null;
    }
    if (!nextCursor || !headWall || !started || !scope) return null;
    const lineageCursor = nextCursor;
    const result = await runRequest({
      mode: "append",
      cursor: lineageCursor,
      reason: WALL_REFRESH_REASON.PAGINATION,
    });
    return result;
  }

  function findTarget(roomId, channelId) {
    const room = positiveId(roomId);
    const channel = positiveId(channelId);
    if (!room || !channel) return null;
    return targetMap.get(targetKey(room, channel)) || null;
  }

  async function ensureTarget({ roomId, channelId } = {}) {
    const room = positiveId(roomId);
    const channel = positiveId(channelId);
    if (!room || !channel || !scope || !started) {
      return { authorized: false, reason: "invalid_id" };
    }
    const cached = findTarget(room, channel);
    if (cached) return { authorized: true, identity: cached, ...cached };

    while (active) await active.promise.catch(() => null);
    const afterActive = findTarget(room, channel);
    if (afterActive) return { authorized: true, identity: afterActive, ...afterActive };

    let cursor = headWall?.nextCursor ?? null;
    const seenCursors = new Set();
    let pages = 0;
    while (cursor && pages < WALL_CONTROLLER_LIMITS.MAX_DISCOVERY_PAGES) {
      // Cursor is equality-compared only to prevent a server loop. It remains
      // opaque: never decoded, reconstructed, logged, or persisted.
      if (seenCursors.has(cursor)) break;
      seenCursors.add(cursor);
      const result = await runRequest({
        mode: "discover",
        cursor,
        reason: WALL_REFRESH_REASON.TARGET_DISCOVERY,
      });
      if (!result) break;
      const found = findTarget(room, channel);
      if (found) return { authorized: true, identity: found, ...found };
      cursor = result.nextCursor ?? null;
      pages += 1;
    }
    return { authorized: false, reason: "target_unavailable" };
  }

  function bind(nextScope) {
    const verseId = positiveId(nextScope?.verseId);
    const actorUserId = positiveId(nextScope?.actorUserId);
    const next = verseId && actorUserId ? { verseId, actorUserId } : null;
    if (
      scope
      && next
      && scope.verseId === next.verseId
      && scope.actorUserId === next.actorUserId
    ) return false;

    abortActive();
    stopTimer();
    scopeGeneration += 1;
    requestGeneration += 1;
    scope = next;
    nextCursor = null;
    headWall = null;
    targetMap = new Map();
    snapshot = {
      scope: next,
      wall: null,
      lifecycle: { visible, online },
      network: { state: WALL_NETWORK_STATE.INITIAL },
      inFlight: false,
      requestGeneration,
      staleDiscardedCount: snapshot.staleDiscardedCount,
      retryAttempt: 0,
      lastRefreshReason: null,
    };
    for (const listener of listeners) listener(snapshot);
    startTimer();
    if (started && scope && visible && online) {
      void refresh(WALL_REFRESH_REASON.INITIAL);
    }
    return true;
  }

  function start() {
    if (started) return active?.promise || Promise.resolve(snapshot.wall);
    started = true;
    startTimer({ resetRefresh: true });
    if (scope && visible && online) return refresh(WALL_REFRESH_REASON.INITIAL);
    return Promise.resolve(snapshot.wall);
  }

  function stop() {
    started = false;
    scopeGeneration += 1;
    requestGeneration += 1;
    abortActive();
    stopTimer();
  }

  function setVisible(nextVisible) {
    const next = nextVisible === true;
    if (visible === next) return;
    visible = next;
    publish({ lifecycle: { visible, online } });
    if (!visible) {
      stopTimer();
      return;
    }
    startTimer({ resetRefresh: true });
    // Return the triggered refresh so callers/tests can await it deterministically
    // (the visibility refresh still runs identically when the result is ignored).
    if (started && online) return refresh(WALL_REFRESH_REASON.VISIBILITY);
    return undefined;
  }

  function setOnline(nextOnline) {
    const next = nextOnline === true;
    if (online === next) return;
    online = next;
    publish({ lifecycle: { visible, online } });
    if (!online) {
      scopeGeneration += 1;
      requestGeneration += 1;
      abortActive();
      stopTimer();
      publish({
        inFlight: false,
        network: { state: WALL_NETWORK_STATE.OFFLINE },
      });
      return;
    }
    startTimer({ resetRefresh: true });
    // Return the reconnect refresh so callers/tests can await it deterministically.
    if (started && visible) return refresh(WALL_REFRESH_REASON.RECONNECT);
    return undefined;
  }

  return Object.freeze({
    bind,
    start,
    stop,
    refresh,
    append,
    ensureTarget,
    findTarget,
    setVisible,
    setOnline,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
  });
}

export const __test = Object.freeze({
  mergeWallPages,
  earliestPresenceExpiry,
  retryDelay,
  typedNetwork,
});
