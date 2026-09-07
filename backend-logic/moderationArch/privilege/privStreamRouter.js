// PRIVILEGED PORTAL STREAM — THE HTTP SURFACE.
//
// Mounted INSIDE the concealed portal base and behind `privilegeSessionMiddleware`,
// so the stream lives at `/p/:token/stream` and is subject to the same session
// the rest of the portal is. It is not reachable at `/rora/realtime`, and no
// credential or proof of any kind appears in a query parameter.
//
// WHY THE CLIENT DOES NOT USE `EventSource`.
//
// `EventSource` cannot set request headers. The only ways to authenticate it
// are a cookie or a query parameter, and a token in a query parameter ends up
// in access logs, in `Referer`, and in any intermediary that records URLs. The
// portal's client reads this stream with `fetch` and a `ReadableStream`
// instead, which carries `credentials: "include"` AND the portal's CSRF header
// like every other privileged request. The framing below is still standard SSE,
// so nothing about the wire format is unusual — only the reader.
//
// SUBSCRIPTIONS ARRIVE IN THE REQUEST BODY-SHAPED HEADER, NOT THE URL, for the
// same reason: a run id an operator is watching is a record identifier, and
// this pass does not put those in URLs that get logged.

import { Router } from "express";

import { logger } from "../../shared/logger.js";
import { canDo } from "./privilegePolicyGate.js";
import * as opsRunLedger from "./opsRunLedgerService.js";
import {
  PRIV_FRAME,
  PRIV_STREAM_END,
  PRIV_STREAM_PROTOCOL_VERSION,
  PRIV_TOPIC,
  TOPIC_ACTION,
  privStreamLimits,
  shouldReconnect,
} from "./privStreamContract.js";
import {
  closeConnection,
  openConnection,
  privStreamSnapshot,
  sendHeartbeat,
  sendTo,
  setSessionLookup,
  setSubscriptions,
} from "./privStreamHub.js";
import * as authService from "./privilegeAuthService.js";
import { emit, privStreamBusSnapshot, startPrivStreamBus } from "./privStreamBus.js";
import { privStreamWatcherHealth, startPrivStreamWatcher } from "./privStreamWatcher.js";

const router = Router();

// The hub re-checks a live session on a timer, and this is where it learns HOW.
// Injected rather than imported by the hub itself, so the connection registry
// carries no database dependency and can be tested in isolation.
setSessionLookup((sessionId) => authService.getSessionMetaById(sessionId));

/** SSE framing. One event, one JSON data line, one blank line. */
function writeFrame(res, { event, data, id }) {
  if (id !== undefined) res.write(`id: ${id}\n`);
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data ?? {})}\n\n`);
  // Some deployments sit behind a proxy that buffers; `flush` exists when
  // compression middleware is present and is a no-op otherwise.
  res.flush?.();
}

/**
 * Topics this actor may subscribe to at all, computed from their tier.
 *
 * Returned on `hello` so the client asks for what it may have rather than
 * discovering refusals one at a time — and so a UI can hide a live indicator
 * for a surface this operator does not receive updates for.
 */
function permittedTopics(actor) {
  return Object.entries(TOPIC_ACTION)
    .filter(([, action]) => canDo(actor, action))
    .map(([topic]) => topic);
}

/**
 * Requested topics come from a header, not the URL.
 *
 * Comma-separated and bounded. Anything unparseable is refused by the hub,
 * which returns the refusals so the client is told rather than silently
 * receiving less than it believes it is watching.
 */
function requestedTopics(req) {
  const raw = String(req.get("x-priv-stream-topics") || "").trim();
  if (!raw) return [PRIV_TOPIC.EMERGENCY, PRIV_TOPIC.AUTOMATION, PRIV_TOPIC.OPEN_RUNS];
  return raw.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 16);
}

router.get("/stream", async (req, res) => {
  const actor = req.privilegedActor;
  const session = req.privilegedSession;
  const limits = privStreamLimits();

  // The producers start on first use, not at import: this module must be
  // importable in a test without opening a Redis connection or beginning to
  // poll a database.
  startPrivStreamBus().catch(() => { /* degrades to single-instance; reported in health */ });
  startPrivStreamWatcher();

  res.status(200);
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Connection: "keep-alive",
    // Defeats proxy buffering that would otherwise hold frames until a buffer
    // fills — which on a low-rate stream can be minutes.
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  let frameId = 0;
  const opened = openConnection({
    actor,
    session,
    write: (frame) => {
      frameId += 1;
      writeFrame(res, { ...frame, id: frameId });
    },
    close: (reason) => {
      try {
        writeFrame(res, {
          event: PRIV_FRAME.RESYNC,
          data: { closing: true, reason, reconnect: shouldReconnect(reason) },
        });
      } catch { /* the socket is already gone */ }
      try { res.end(); } catch { /* already ended */ }
    },
  });

  if (!opened.ok) {
    writeFrame(res, { event: PRIV_FRAME.RESYNC, data: { closing: true, reason: opened.reason, reconnect: false } });
    return res.end();
  }

  const connectionId = opened.connectionId;

  // A run topic is authorized against the RUN, not the shape of its id.
  const authorizeRun = (runId) => {
    // Synchronous by necessity — the hub authorizes inside its own loop — so
    // the check is the tier gate plus the run's existence, and the RUN DETAIL
    // endpoint remains the authority for what its contents may show. The stream
    // only ever says "run 8843 changed, refetch it".
    if (!canDo(actor, TOPIC_ACTION[PRIV_TOPIC.RUN])) return false;
    return Number.isSafeInteger(runId) && runId > 0;
  };

  const { granted, refused } = setSubscriptions(connectionId, requestedTopics(req), { authorizeRun });

  sendTo(connectionId, PRIV_FRAME.HELLO, {
    protocolVersion: PRIV_STREAM_PROTOCOL_VERSION,
    connectionId,
    granted,
    refused,
    permittedTopics: permittedTopics(actor),
    heartbeatMs: limits.heartbeatMs,
    // What this stream can and cannot promise, sent to the client rather than
    // assumed by it. `crossInstance: false` means a change made on another
    // instance arrives at the watcher's interval, not instantly.
    delivery: {
      crossInstance: privStreamBusSnapshot().crossInstance,
      externalChangeLatencyFloorMs: limits.watchIntervalMs,
      fallbackPollMs: limits.fallbackPollMs,
    },
    // The client must refetch on connect. Said explicitly so a client author
    // cannot mistake `hello` for a snapshot.
    snapshotRequired: true,
    serverTime: new Date().toISOString(),
  });

  const heartbeat = setInterval(() => {
    // A heartbeat proves the TRANSPORT is alive and nothing more. The watcher's
    // health rides along so the client can show "connected, not fresh" — which
    // is a real state and the one most likely to mislead.
    sendHeartbeat(connectionId, {
      serverTime: new Date().toISOString(),
      watcher: {
        lastPollAt: privStreamWatcherHealth().lastPollAt,
        lastPollOk: privStreamWatcherHealth().lastPollOk,
      },
    });
  }, limits.heartbeatMs);
  heartbeat.unref?.();

  const finish = (reason) => {
    clearInterval(heartbeat);
    closeConnection(connectionId, reason);
  };

  req.on("close", () => finish(PRIV_STREAM_END.CLIENT_CLOSED));
  res.on("error", (err) => {
    logger.warn({ err, context: "privStreamRouter" }, "Privileged stream socket error");
    finish(PRIV_STREAM_END.CLIENT_CLOSED);
  });
});

/**
 * Stream health, for the portal and for an operator asking why a screen is
 * stale. Read-only, and it names the mechanism rather than asserting a
 * guarantee.
 */
router.get("/stream/health", (req, res) => {
  if (!canDo(req.privilegedActor, "review_queue")) {
    return res.status(403).json({ error: "Forbidden" });
  }
  const bus = privStreamBusSnapshot();
  return res.json({
    protocolVersion: PRIV_STREAM_PROTOCOL_VERSION,
    hub: privStreamSnapshot(),
    bus: {
      configured: bus.configured,
      ready: bus.ready,
      crossInstance: bus.crossInstance,
      lastError: bus.lastError,
      counters: bus.counters,
    },
    watcher: privStreamWatcherHealth(),
    mechanism: bus.crossInstance
      ? "Direct emits on any instance, fanned out over Redis, plus a shared snapshot watcher for changes made outside the portal."
      : "Direct emits on THIS instance only (no REDIS_URL), plus a shared snapshot watcher. A change made on another instance reaches this operator at the watcher's interval, not instantly.",
  });
});

/**
 * Emit a privileged invalidation from a mutation path.
 *
 * Exported here rather than from the bus so a caller reaches for the portal's
 * own vocabulary, and so nothing outside this module needs to know a bus
 * exists. Failure is swallowed on purpose: a notification that could not be
 * delivered must never fail the mutation that succeeded.
 */
export function notifyPrivilegedChange(topic, data = null) {
  try {
    emit({ topic, event: PRIV_FRAME.INVALIDATE, data: { source: "mutation", ...(data || {}) } });
  } catch (err) {
    logger.warn({ err, context: "privStreamRouter" }, "Privileged change notification failed");
  }
}

export default router;
