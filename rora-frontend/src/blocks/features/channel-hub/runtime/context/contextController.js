// Phase 4A-R5A — one framework-free lifecycle owner for the three lazy context
// panes. Each pane has at most one active request; cursors remain opaque;
// account/Verse/presentation scope changes abort and clear every cache.

import {
  adaptMaterialContextToPresentation,
  adaptPeopleContextToPresentation,
  adaptReferenceContextToPresentation,
  expirePeoplePresence,
} from "./contextContract.js";

export const CONTEXT_PANES = Object.freeze(["people", "material", "reference"]);
export const CONTEXT_STATE = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  EMPTY: "empty",
  READY: "ready",
  STALE: "stale",
  OFFLINE: "offline",
  DENIED: "denied",
  UNAVAILABLE: "unavailable",
});
export const CONTEXT_REFRESH_REASON = Object.freeze({
  OPEN: "open",
  MANUAL: "manual",
  PAGINATION: "pagination",
  VISIBILITY: "visibility",
  RECONNECT: "reconnect",
});
export const CONTEXT_CONTROLLER_LIMITS = Object.freeze({
  PAGE_SIZE: 40,
  FRESH_MS: 30_000,
});

const PERMANENT_STATUSES = new Set([400, 401, 403, 404, 409]);

function positiveId(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function paneName(value) {
  return CONTEXT_PANES.includes(value) ? value : null;
}

function initialPane() {
  return {
    state: CONTEXT_STATE.IDLE,
    data: null,
    presentation: null,
    nextCursor: null,
    inFlight: false,
    loadedAt: null,
    generatedAt: null,
    error: null,
    requestGeneration: 0,
    staleDiscardedCount: 0,
    lastRefreshReason: null,
  };
}

function normalizeScope(value) {
  const verseId = positiveId(value?.verseId);
  const actorUserId = positiveId(value?.actorUserId);
  const roomId = value?.roomId == null ? null : positiveId(value.roomId);
  const channelId = value?.channelId == null ? null : positiveId(value.channelId);
  const presentationKey = typeof value?.presentationKey === "string"
    && value.presentationKey.trim()
    && value.presentationKey.length <= 128
    ? value.presentationKey.trim()
    : null;
  if (!verseId || !actorUserId || !presentationKey) return null;
  if ((roomId == null) !== (channelId == null)) return null;
  return { verseId, actorUserId, roomId, channelId, presentationKey };
}

function sameScope(left, right) {
  return !!left && !!right
    && left.verseId === right.verseId
    && left.actorUserId === right.actorUserId
    && left.roomId === right.roomId
    && left.channelId === right.channelId
    && left.presentationKey === right.presentationKey;
}

function rows(pane, data) {
  if (pane === "people") return data?.members || [];
  if (pane === "material") return data?.resources || [];
  return data?.references || [];
}

function identity(pane, row) {
  if (pane === "people") return String(row.subaccountId);
  if (pane === "material") return String(row.resourceId);
  return String(row.id);
}

function mergePages(pane, head, page) {
  const seen = new Set();
  const merged = [];
  for (const row of [...rows(pane, head), ...rows(pane, page)]) {
    const key = identity(pane, row);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(row);
  }
  if (pane === "people") {
    return {
      ...head,
      generatedAt: page.generatedAt,
      membershipCount: page.membershipCount,
      activePresence: page.activePresence,
      presenceWindowSeconds: page.presenceWindowSeconds,
      members: merged,
      nextCursor: page.nextCursor,
    };
  }
  if (pane === "material") {
    return { ...head, generatedAt: page.generatedAt, resources: merged, nextCursor: page.nextCursor };
  }
  return { ...head, generatedAt: page.generatedAt, references: merged, nextCursor: page.nextCursor };
}

function presentation(pane, data, nowMs) {
  if (!data) return null;
  if (pane === "people") return adaptPeopleContextToPresentation(data, nowMs);
  if (pane === "material") return adaptMaterialContextToPresentation(data);
  return adaptReferenceContextToPresentation(data);
}

export function createChannelHubContextController({
  transport,
  now = () => Date.now(),
  freshMs = CONTEXT_CONTROLLER_LIMITS.FRESH_MS,
  pageSize = CONTEXT_CONTROLLER_LIMITS.PAGE_SIZE,
} = {}) {
  if (typeof transport !== "function") throw new TypeError("Context controller transport is required");

  let scope = null;
  let scopeGeneration = 0;
  let started = false;
  let visible = true;
  let online = true;
  let activePane = null;
  const active = new Map();
  const listeners = new Set();
  let snapshot = {
    scope: null,
    activePane: null,
    panes: Object.fromEntries(CONTEXT_PANES.map((pane) => [pane, initialPane()])),
  };

  function publishPane(pane, patch) {
    const current = snapshot.panes[pane];
    const next = { ...current, ...patch };
    if (next.data) {
      if (pane === "people") next.data = expirePeoplePresence(next.data, now());
      next.presentation = presentation(pane, next.data, now());
    } else {
      next.presentation = null;
    }
    snapshot = {
      ...snapshot,
      activePane,
      panes: { ...snapshot.panes, [pane]: next },
    };
    for (const listener of listeners) listener(snapshot);
  }

  function publishShell() {
    snapshot = { ...snapshot, activePane };
    for (const listener of listeners) listener(snapshot);
  }

  function abortPane(pane) {
    const request = active.get(pane);
    if (request) request.abortController.abort();
    active.delete(pane);
  }

  function abortAll() {
    for (const pane of CONTEXT_PANES) abortPane(pane);
  }

  function canLoad(pane) {
    return started
      && scope
      && visible
      && online
      && (pane === "people" || (scope.roomId != null && scope.channelId != null));
  }

  function isCurrent(pane, capturedScope, capturedRequest) {
    return started
      && capturedScope === scopeGeneration
      && snapshot.panes[pane].requestGeneration === capturedRequest;
  }

  async function run(pane, { append = false, reason = CONTEXT_REFRESH_REASON.MANUAL } = {}) {
    const key = paneName(pane);
    if (!key || !canLoad(key)) return null;
    if (active.has(key)) return active.get(key).promise;
    const prior = snapshot.panes[key];
    const opaqueCursor = append ? prior.nextCursor : null;
    if (append && (!opaqueCursor || !prior.data)) return null;

    const capturedScope = scopeGeneration;
    const capturedRequest = prior.requestGeneration + 1;
    const abortController = new AbortController();
    publishPane(key, {
      inFlight: true,
      requestGeneration: capturedRequest,
      lastRefreshReason: reason,
      error: null,
      state: prior.data ? prior.state : CONTEXT_STATE.LOADING,
    });

    const promise = (async () => {
      try {
        const page = await transport({
          pane: key,
          verseId: scope.verseId,
          actorUserId: scope.actorUserId,
          roomId: scope.roomId,
          channelId: scope.channelId,
          limit: pageSize,
          cursor: opaqueCursor,
          signal: abortController.signal,
        });
        if (!isCurrent(key, capturedScope, capturedRequest)) {
          return null;
        }
        const data = append ? mergePages(key, prior.data, page) : page;
        publishPane(key, {
          data,
          nextCursor: data.nextCursor ?? null,
          state: rows(key, data).length ? CONTEXT_STATE.READY : CONTEXT_STATE.EMPTY,
          inFlight: false,
          loadedAt: now(),
          generatedAt: data.generatedAt,
          error: null,
        });
        return data;
      } catch (error) {
        if (error?.aborted || error?.name === "AbortError" || abortController.signal.aborted) return null;
        if (!isCurrent(key, capturedScope, capturedRequest)) {
          return null;
        }
        const status = Number(error?.status || 0);
        const denied = PERMANENT_STATUSES.has(status);
        const preserve = !denied && snapshot.panes[key].data;
        publishPane(key, {
          data: preserve ? snapshot.panes[key].data : null,
          nextCursor: preserve ? snapshot.panes[key].nextCursor : null,
          inFlight: false,
          state: !online
            ? CONTEXT_STATE.OFFLINE
            : denied
              ? CONTEXT_STATE.DENIED
              : preserve
                ? CONTEXT_STATE.STALE
                : CONTEXT_STATE.UNAVAILABLE,
          error: { status: status || 503, code: String(error?.code || "CHANNEL_HUB_CONTEXT_UNAVAILABLE") },
        });
        return null;
      } finally {
        const current = active.get(key);
        if (current?.capturedRequest === capturedRequest) active.delete(key);
        if (isCurrent(key, capturedScope, capturedRequest) && snapshot.panes[key].inFlight) {
          publishPane(key, { inFlight: false });
        }
      }
    })();
    active.set(key, { promise, abortController, capturedRequest });
    return promise;
  }

  function isFresh(pane) {
    const loadedAt = snapshot.panes[pane].loadedAt;
    return Number.isFinite(loadedAt) && now() - loadedAt < freshMs;
  }

  function bind(nextScope) {
    const next = normalizeScope(nextScope);
    if (sameScope(scope, next)) return false;
    abortAll();
    scopeGeneration += 1;
    scope = next;
    activePane = null;
    snapshot = {
      scope: next,
      activePane: null,
      panes: Object.fromEntries(CONTEXT_PANES.map((pane) => [pane, initialPane()])),
    };
    for (const listener of listeners) listener(snapshot);
    return true;
  }

  function start() {
    started = true;
  }

  function stop() {
    started = false;
    scopeGeneration += 1;
    abortAll();
  }

  async function open(pane) {
    const key = paneName(pane);
    if (!key) return null;
    activePane = key;
    if (snapshot.panes[key].data && isFresh(key)) {
      publishPane(key, {});
      return snapshot.panes[key].data;
    }
    // A new load's first pane publication also carries `activePane`; emitting a
    // shell-only snapshot first would create a redundant React commit. Existing
    // work and unavailable scopes still need the shell publication because
    // `run()` intentionally emits nothing for those paths.
    if (active.has(key) || !canLoad(key)) publishShell();
    return run(key, { reason: CONTEXT_REFRESH_REASON.OPEN });
  }

  function close() {
    activePane = null;
    publishShell();
  }

  function refresh(pane = activePane, reason = CONTEXT_REFRESH_REASON.MANUAL) {
    const key = paneName(pane);
    return key ? run(key, { reason }) : Promise.resolve(null);
  }

  function append(pane = activePane) {
    const key = paneName(pane);
    return key
      ? run(key, { append: true, reason: CONTEXT_REFRESH_REASON.PAGINATION })
      : Promise.resolve(null);
  }

  function setVisible(nextVisible) {
    const next = nextVisible === true;
    if (visible === next) return Promise.resolve([]);
    visible = next;
    if (!visible) {
      abortAll();
      for (const pane of CONTEXT_PANES) {
        if (snapshot.panes[pane].inFlight) {
          publishPane(pane, {
            inFlight: false,
            state: snapshot.panes[pane].data ? CONTEXT_STATE.STALE : CONTEXT_STATE.IDLE,
          });
        }
      }
      return Promise.resolve([]);
    }
    if (started && online && activePane && snapshot.panes[activePane].data && !isFresh(activePane)) {
      return Promise.all([refresh(activePane, CONTEXT_REFRESH_REASON.VISIBILITY)]);
    }
    return Promise.resolve([]);
  }

  function setOnline(nextOnline) {
    const next = nextOnline === true;
    if (online === next) return Promise.resolve([]);
    online = next;
    if (!online) {
      abortAll();
      for (const pane of CONTEXT_PANES) {
        if (snapshot.panes[pane].data || snapshot.panes[pane].inFlight) {
          publishPane(pane, { inFlight: false, state: CONTEXT_STATE.OFFLINE });
        }
      }
      return Promise.resolve([]);
    }
    if (!started || !visible) return Promise.resolve([]);
    const loaded = CONTEXT_PANES.filter((pane) => snapshot.panes[pane].data);
    const stale = loaded.filter((pane) => !isFresh(pane));
    // Reconnect must not turn a fresh cache into another request. Restore its
    // honest ready/empty presentation state after the temporary offline marker;
    // only loaded panes whose freshness window elapsed are refreshed.
    for (const pane of loaded) {
      if (!stale.includes(pane)) {
        publishPane(pane, {
          state: rows(pane, snapshot.panes[pane].data).length
            ? CONTEXT_STATE.READY
            : CONTEXT_STATE.EMPTY,
          error: null,
        });
      }
    }
    return Promise.all(stale.map((pane) => refresh(pane, CONTEXT_REFRESH_REASON.RECONNECT)));
  }

  return Object.freeze({
    bind,
    start,
    stop,
    open,
    close,
    refresh,
    append,
    setVisible,
    setOnline,
    getSnapshot() {
      const currentPeople = snapshot.panes.people;
      if (currentPeople.data) {
        const data = expirePeoplePresence(currentPeople.data, now());
        if (data !== currentPeople.data) {
          snapshot = {
            ...snapshot,
            panes: {
              ...snapshot.panes,
              people: {
                ...currentPeople,
                data,
                presentation: presentation("people", data, now()),
              },
            },
          };
        }
      }
      return snapshot;
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
  });
}

export const __test = Object.freeze({
  mergePages,
  normalizeScope,
  sameScope,
});
