import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { openPrivilegedStream } from "../lib/api.js";
import { usePortal } from "./PortalContext.jsx";

// R6 — ONE LIVE CONNECTION FOR THE WHOLE PORTAL.
//
// Four things update live: the emergency state, the automation posture, runs
// needing an operator, and the run being watched. Everything else stays manual
// — and every manual surface still reports when it last observed its data,
// because a screen that does not refresh is not a screen whose data cannot
// change. Another operator can change it at any moment.
//
// FIVE THINGS THIS DELIBERATELY DOES.
//
//   ONE CONNECTION PER PORTAL INSTANCE. Screens subscribe to a topic; the
//   provider reference-counts them. Ten components watching `emergency` is one
//   socket, and unmounting the last one stops the work — no background traffic
//   for a surface nobody is looking at.
//
//   TRANSPORT AND FRESHNESS ARE SEPARATE FACTS. `transport` says whether the
//   socket is up. `lastObservedAt` says when the data behind it was last
//   confirmed. A heartbeat moves the first and not the second, which is exactly
//   the state — connected and stale — most likely to mislead.
//
//   REVISIONS ARE REJECTED, NOT REPLAYED. A reconnect and the watcher can
//   produce the same revision; applying it twice makes a screen redraw for
//   nothing, and out of order would make it show older state.
//
//   IT DOES NOT RECONNECT FOREVER. A stream that ended because the session is
//   gone will never succeed, and an authenticated client retrying it in a loop
//   is a denial of service against its own backend.
//
//   NOTHING IT RECEIVES IS AUTHORITY. A frame at most says "this changed".
//   Screens refetch through the endpoints that enforce their own permissions.

const PortalLiveContext = createContext(null);

const TRANSPORT = {
  IDLE: "idle",
  CONNECTING: "connecting",
  LIVE: "live",
  RETRYING: "retrying",
  STOPPED: "stopped",
};

const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 30_000;

function parseSseChunk(buffer) {
  // Standard SSE framing: records separated by a blank line, `field: value`
  // lines within. Only `event` and `data` are used; `id` is read so a future
  // Last-Event-ID resume has somewhere to come from.
  const records = [];
  let rest = buffer;
  let index = rest.indexOf("\n\n");
  while (index !== -1) {
    const raw = rest.slice(0, index);
    rest = rest.slice(index + 2);
    index = rest.indexOf("\n\n");

    let event = "message";
    let id = null;
    const dataLines = [];
    for (const line of raw.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      else if (line.startsWith("id:")) id = line.slice(3).trim();
    }
    if (!dataLines.length) continue;
    try {
      records.push({ event, id, data: JSON.parse(dataLines.join("\n")) });
    } catch {
      // A frame we cannot parse is dropped rather than crashing the reader.
      // The next heartbeat or invalidation resynchronises the view.
    }
  }
  return { records, rest };
}

export function PortalLiveProvider({ children }) {
  const { account, isAuthenticated } = usePortal();

  const [transport, setTransport] = useState(TRANSPORT.IDLE);
  const [delivery, setDelivery] = useState(null);
  const [permittedTopics, setPermittedTopics] = useState([]);
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState(null);
  const [watcherHealth, setWatcherHealth] = useState(null);
  const [stopReason, setStopReason] = useState("");
  // topic -> { revision, at, data }
  const [observed, setObserved] = useState(() => new Map());

  const subscriptionsRef = useRef(new Map());  // topic -> refcount
  const [topicKey, setTopicKey] = useState("");
  const abortRef = useRef(null);
  const retryRef = useRef({ attempt: 0, timer: null });
  const identityRef = useRef("");

  const identity = `${account?.id || ""}:${account?.tier || ""}`;

  const recomputeTopics = useCallback(() => {
    const topics = [...subscriptionsRef.current.entries()]
      .filter(([, count]) => count > 0)
      .map(([topic]) => topic)
      .sort();
    setTopicKey(topics.join(","));
  }, []);

  const subscribe = useCallback((topics) => {
    const list = (Array.isArray(topics) ? topics : [topics]).filter(Boolean);
    for (const topic of list) {
      subscriptionsRef.current.set(topic, (subscriptionsRef.current.get(topic) || 0) + 1);
    }
    recomputeTopics();
    return () => {
      for (const topic of list) {
        const next = (subscriptionsRef.current.get(topic) || 1) - 1;
        if (next <= 0) subscriptionsRef.current.delete(topic);
        else subscriptionsRef.current.set(topic, next);
      }
      recomputeTopics();
    };
  }, [recomputeTopics]);

  // Identity or authority change: everything cached about what this viewer may
  // see is stale, and possibly over-permissive.
  useEffect(() => {
    if (identityRef.current && identityRef.current !== identity) {
      setObserved(new Map());
      setPermittedTopics([]);
      setDelivery(null);
      setWatcherHealth(null);
    }
    identityRef.current = identity;
  }, [identity]);

  useEffect(() => {
    if (!isAuthenticated || !topicKey) {
      abortRef.current?.abort();
      abortRef.current = null;
      window.clearTimeout(retryRef.current.timer);
      setTransport(TRANSPORT.IDLE);
      return undefined;
    }

    let cancelled = false;
    const topics = topicKey.split(",");

    async function connect() {
      if (cancelled) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setTransport(retryRef.current.attempt ? TRANSPORT.RETRYING : TRANSPORT.CONNECTING);

      try {
        const response = await openPrivilegedStream({ topics, signal: controller.signal });
        if (cancelled) { controller.abort(); return; }

        retryRef.current.attempt = 0;
        setTransport(TRANSPORT.LIVE);
        setStopReason("");

        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";

        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const { records, rest } = parseSseChunk(buffer);
          buffer = rest;

          for (const record of records) {
            if (cancelled) break;
            if (record.event === "hello") {
              setDelivery(record.data?.delivery || null);
              setPermittedTopics(record.data?.permittedTopics || []);
              // `hello` is NOT a snapshot. Every granted topic is marked stale
              // so its screen refetches, which is the only way a gap of any
              // cause closes on reconnection.
              setObserved((current) => {
                const next = new Map(current);
                for (const topic of record.data?.granted || []) {
                  next.set(topic, { revision: null, at: null, data: null, stale: true });
                }
                return next;
              });
              continue;
            }

            if (record.event === "heartbeat") {
              // Moves the TRANSPORT clock only. It is not evidence that the
              // data behind the stream is current.
              setLastHeartbeatAt(Date.now());
              setWatcherHealth(record.data?.watcher || null);
              continue;
            }

            if (record.event === "resync") {
              if (record.data?.closing) {
                setStopReason(String(record.data.reason || ""));
                if (record.data.reconnect === false) {
                  cancelled = true;
                  setTransport(TRANSPORT.STOPPED);
                }
              }
              setObserved((current) => {
                const next = new Map();
                for (const [topic, entry] of current) next.set(topic, { ...entry, stale: true });
                return next;
              });
              continue;
            }

            if (record.event === "invalidate" || record.event === "state") {
              const topic = record.data?.topic;
              if (!topic) continue;
              setObserved((current) => {
                const previous = current.get(topic);
                // Reject an obsolete or duplicate revision rather than
                // re-applying it: a reconnect and the watcher can both produce
                // the same one.
                if (previous && record.data.revision && previous.revision === record.data.revision) {
                  return current;
                }
                const next = new Map(current);
                next.set(topic, {
                  revision: record.data.revision ?? null,
                  at: Date.now(),
                  data: record.data,
                  stale: false,
                  // A counter, so a screen can show "new data" without
                  // re-rendering itself out from under an operator's edit.
                  seq: (previous?.seq || 0) + 1,
                });
                return next;
              });
              continue;
            }

            if (record.event === "revoked") {
              const topic = record.data?.topic;
              setObserved((current) => {
                const next = new Map(current);
                if (topic) next.delete(topic);
                return next;
              });
            }
          }
        }

        if (!cancelled) scheduleRetry();
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;
        // 401 means the session is gone. Retrying an authenticated stream
        // forever after that is a self-inflicted denial of service that will
        // never succeed.
        if (error?.status === 401 || error?.status === 403) {
          setStopReason(error.status === 401 ? "session_invalid" : "forbidden");
          setTransport(TRANSPORT.STOPPED);
          return;
        }
        scheduleRetry();
      }
    }

    function scheduleRetry() {
      if (cancelled) return;
      retryRef.current.attempt += 1;
      const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (retryRef.current.attempt - 1));
      setTransport(TRANSPORT.RETRYING);
      setObserved((current) => {
        const next = new Map();
        for (const [topic, entry] of current) next.set(topic, { ...entry, stale: true });
        return next;
      });
      retryRef.current.timer = window.setTimeout(connect, delay);
    }

    connect();

    return () => {
      cancelled = true;
      window.clearTimeout(retryRef.current.timer);
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [isAuthenticated, topicKey, identity]);

  const value = useMemo(() => ({
    subscribe,
    transport,
    delivery,
    permittedTopics,
    lastHeartbeatAt,
    watcherHealth,
    stopReason,
    observed,
    isLive: transport === TRANSPORT.LIVE,
    // Separate from `transport` on purpose. The socket being up and the fan-out
    // reaching every instance are two different guarantees, and collapsing them
    // made a healthy single-instance stream read as a broken one.
    crossInstance: delivery ? delivery.crossInstance !== false : null,
  }), [delivery, lastHeartbeatAt, observed, permittedTopics, stopReason, subscribe, transport, watcherHealth]);

  return <PortalLiveContext.Provider value={value}>{children}</PortalLiveContext.Provider>;
}

export function usePortalLive() {
  return useContext(PortalLiveContext);
}

/**
 * Subscribe to a topic for as long as the calling component is mounted, and
 * call `onChange` when it is invalidated.
 *
 * The callback is held in a ref so a screen that recreates it every render does
 * not tear the subscription down and rebuild it — which is how repeated mounts
 * accumulate connections.
 */
export function useLiveTopic(topic, onChange) {
  const live = usePortalLive();
  const callbackRef = useRef(onChange);
  callbackRef.current = onChange;
  const lastSeqRef = useRef(0);

  useEffect(() => {
    if (!live?.subscribe || !topic) return undefined;
    return live.subscribe(topic);
  }, [live, topic]);

  const entry = live?.observed?.get(topic) || null;

  useEffect(() => {
    if (!entry || !entry.seq || entry.seq === lastSeqRef.current) return;
    lastSeqRef.current = entry.seq;
    callbackRef.current?.(entry);
  }, [entry]);

  return {
    entry,
    transport: live?.transport || TRANSPORT.IDLE,
    isLive: Boolean(live?.isLive),
    lastObservedAt: entry?.at || null,
    stale: Boolean(entry?.stale),
    permitted: !live?.permittedTopics?.length || live.permittedTopics.includes(String(topic).split(":")[0]),
  };
}

export { TRANSPORT };
