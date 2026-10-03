import { getAccountLifecycle } from "../roraArch/models/lifecycleVisibility.js";
// RORA REALTIME GATEWAY — PUBLIC ROUTES
// ============================================================================
//   GET  /rora/realtime/v1/stream[?topics=a,b,c]   the SSE stream (one per tab)
//   POST /rora/realtime/v1/subscriptions           replace this stream's topics
//   GET  /rora/realtime/v1/health                  operational snapshot
//
// All three are ordinary Express routes, which is the entire security argument
// for choosing SSE: helmet, CORS, the session, `sessionTimeout`, the CSRF
// double-submit guard and `emergencyMiddleware` all run, exactly as they do for
// every other Rora endpoint. A WebSocket `upgrade` would have bypassed every one
// of them and required each to be re-implemented here by hand.
//
// The browser needs no token, no key and no hostname: it opens the stream with
// its ordinary session cookie, on the origin it already talks to.

import express from "express";

import requireAuth from "../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { logger } from "../shared/logger.js";
import {
  FRAME,
  REALTIME_HEALTH_PATH,
  REALTIME_PROTOCOL_VERSION,
  REALTIME_STREAM_PATH,
  REALTIME_SUBSCRIBE_PATH,
  STREAM_ERROR,
  SUB_ERROR,
  realtimeEnabled,
  realtimeLimits,
} from "./realtimeContract.js";
import {
  closeConnection,
  getConnection,
  openConnection,
  realtimeSnapshot,
  resumeConnection,
  setSubscriptions,
} from "./realtimeHub.js";
import { realtimeBusSnapshot } from "./realtimeBus.js";
import { sessionStillHolds, streamSessionTag } from "./realtimeSessions.js";

const router = express.Router();

function gateEnabled(_req, res, next) {
  if (!realtimeEnabled()) {
    // Off is a first-class state, not an error: the product is fully correct
    // without realtime, because every flow has an authoritative read behind it.
    return res.status(503).json({ ok: false, code: "realtime_disabled" });
  }
  return next();
}

function limited(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.user?.id ?? req.session?.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) {
      res.setHeader("Retry-After", String(windowSec));
      return res.status(429).json({ ok: false, code: "rate_limited" });
    }
    return next();
  };
}

function parseTopicsParam(value) {
  if (Array.isArray(value)) return value;
  return String(value || "").split(",").map((t) => t.trim()).filter(Boolean);
}

// ─── The stream ──────────────────────────────────────────────────────────────

router.get(
  REALTIME_STREAM_PATH,
  gateEnabled,
  requireAuth,
  limited("realtime-stream", 60, 30),
  async (req, res) => {
    const userId = req.user?.id ?? req.session?.user?.id;
    const limits = realtimeLimits();

    // The session as this stream knows it for the rest of its life: a tag so
    // ending the session can find its streams, and the store and id for the
    // stream's own re-checks. The id stays in this closure and is never logged.
    const sessionStore = req.sessionStore;
    const sessionId = req.sessionID;
    const sessionTag = streamSessionTag(sessionId);
    const sessionHolds = () => sessionStillHolds({ store: sessionStore, sessionId, userId });
    // express-session writes a request's session back when its response ENDS.
    // For a stream that is a snapshot up to `maxConnectionSeconds` old, saved
    // over whatever other requests wrote since — and, when the stream is being
    // closed BECAUSE its session was signed out or revoked, a write that
    // re-creates the very session that was just deleted. Unsetting it is
    // express-session's documented way to keep the stored session and ignore
    // this request's changes (`unset: "keep"`, the default; server.js does not
    // override it).
    delete req.session;

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      // `no-transform` matters as much as `no-cache`: a proxy that "helpfully"
      // compresses or rewrites the body will buffer the stream into silence.
      "Cache-Control": "private, no-cache, no-transform, no-store",
      Connection: "keep-alive",
      // nginx and several PaaS proxies buffer responses by default; this is the
      // documented opt-out and is inert everywhere else.
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    let closed = false;
    const write = (frameName, data) => {
      if (closed || res.writableEnded) return false;
      // Returning `write`'s own backpressure signal is what lets the hub stop
      // filling a slow client's queue instead of absorbing it into memory.
      return res.write(`event: ${frameName}\ndata: ${JSON.stringify(data ?? {})}\n\n`);
    };

    const opened = openConnection({
      userId,
      sessionTag,
      write,
      close: () => {
        if (closed) return;
        closed = true;
        try { res.end(); } catch { /* already gone */ }
      },
    });

    if (!opened.ok) {
      closed = true;
      write(FRAME.ERROR, { code: STREAM_ERROR.CONNECTION_LIMIT });
      return res.end();
    }

    const connection = opened.connection;
    res.on("drain", () => resumeConnection(connection.id));
    req.on("close", () => { closed = true; closeConnection(connection.id, "client_closed"); });

    // A sign-out that finished while this request was being authorized found
    // no stream to close. Now that the stream is registered, read the session
    // once more: whichever came first, the stream does not outlive it.
    try {
      if (!(await sessionHolds())) {
        closeConnection(connection.id, "session_ended");
        return undefined;
      }
    } catch {
      closeConnection(connection.id, "session_status_unavailable");
      return undefined;
    }
    if (closed) return undefined;

    write(FRAME.READY, {
      protocolVersion: REALTIME_PROTOCOL_VERSION,
      connectionId: connection.id,
      heartbeatSeconds: limits.heartbeatSeconds,
      limits: {
        maxTopicsPerConnection: limits.maxTopicsPerConnection,
        maxConnectionSeconds: limits.maxConnectionSeconds,
      },
    });

    // Topics may ride on the stream URL so a reconnect restores its whole
    // subscription set in one round trip instead of a second POST — which also
    // means a reconnect that lands on a different instance is self-healing.
    const initial = parseTopicsParam(req.query?.topics);
    if (initial.length) {
      try {
        const result = await setSubscriptions(connection.id, initial);
        if (result.ok) write(FRAME.SUBSCRIBED, { topics: result.topics, refused: result.refused });
      } catch (error) {
        logger.warn({ err: error }, "[realtime] initial subscription failed");
      }
    }
    // The client left during setup: start no timers for a stream that is gone.
    if (closed) return undefined;

    const heartbeat = setInterval(async () => {
      if (closed) return;
      try {
        // The backstop for a missed sign-out or revocation signal (a lost bus
        // hop, a revocation made by a process that holds no streams): a stream
        // whose session no longer exists ends within one interval.
        if (!(await sessionHolds())) {
          closeConnection(connection.id, "session_ended");
          return;
        }
        if (await getAccountLifecycle(userId)) {
          closeConnection(connection.id, "account_pending_deletion");
          return;
        }
        write(FRAME.HEARTBEAT, { at: Date.now() });
      } catch { closeConnection(connection.id, "account_status_unavailable"); }
    }, limits.heartbeatSeconds * 1000);
    if (typeof heartbeat.unref === "function") heartbeat.unref();

    // A bounded lifetime, so a rolling deploy drains predictably and no proxy
    // ever has to decide when a connection has lived too long. The client's own
    // reconnect handles it; a `resync` tells it to reread on the way out.
    const lifetime = setTimeout(() => {
      write(FRAME.RESYNC, { topic: null, reason: "lifetime" });
      closeConnection(connection.id, "lifetime");
    }, limits.maxConnectionSeconds * 1000);
    if (typeof lifetime.unref === "function") lifetime.unref();

    req.on("close", () => { clearInterval(heartbeat); clearTimeout(lifetime); });
    return undefined;
  },
);

// ─── Subscription changes ────────────────────────────────────────────────────
//
// A full-set replace, not incremental add/remove. It is idempotent, so a retry,
// a reconnect or two racing UI changes all converge on the same state and there
// is no way to leak a subscription by losing an unsubscribe.

router.post(
  REALTIME_SUBSCRIBE_PATH,
  gateEnabled,
  requireAuth,
  limited("realtime-subscribe", 60, 120),
  express.json({ limit: "16kb" }),
  async (req, res) => {
    const userId = req.user?.id ?? req.session?.user?.id;
    const connectionId = String(req.body?.connectionId || "");
    const connection = getConnection(connectionId);

    // 409 rather than 404: the connection is unknown to THIS instance, which in
    // a multi-instance deployment usually means the stream lives elsewhere. The
    // client's correct response is to reopen the stream with its topics on the
    // URL, which is self-healing and needs no cross-instance command routing.
    if (!connection) {
      return res.status(409).json({ ok: false, code: STREAM_ERROR.UNKNOWN_CONNECTION });
    }
    // A connection id is a handle to somebody's stream. Binding it to the
    // caller's own session means a leaked id cannot be used to rewrite another
    // account's subscriptions.
    if (Number(connection.userId) !== Number(userId)) {
      return res.status(409).json({ ok: false, code: STREAM_ERROR.UNKNOWN_CONNECTION });
    }

    const result = await setSubscriptions(connectionId, req.body?.topics);
    if (!result.ok) return res.status(400).json({ ok: false, code: result.code || SUB_ERROR.INVALID_TOPIC });

    connection.write(FRAME.SUBSCRIBED, { topics: result.topics, refused: result.refused });
    return res.json({ ok: true, topics: result.topics, refused: result.refused });
  },
);

// ─── Health ──────────────────────────────────────────────────────────────────
// Counts and coarse shapes only — never a user id, a topic parameter or a
// payload. An operational view must not become a directory of who is reading
// which thread.

router.get(REALTIME_HEALTH_PATH, requireAuth, (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  return res.json({
    ok: true,
    enabled: realtimeEnabled(),
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    gateway: realtimeSnapshot(),
    bus: realtimeBusSnapshot(),
  });
});

export default router;
