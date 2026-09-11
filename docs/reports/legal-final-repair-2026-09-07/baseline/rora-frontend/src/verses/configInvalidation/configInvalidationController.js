// =====================================================================
// Variant Layer — Client config-invalidation controller (Phase 3, Gate K §16)
// =====================================================================
//
// PURE, framework-free state machine for end-to-end config invalidation (D-030).
// It NEVER applies a broadcast payload as configuration — a broadcast is only a
// STALE signal carrying a bounded { v, configRevision, freshnessToken }. The
// controller compares the incoming revision with the client's retained revision
// and, only for a HIGHER revision (or reconnect uncertainty), asks the consumer
// to REFETCH authoritative owner/config/overview state. The retained revision is
// updated ONLY after a successful refetch, so a failed refetch is retried on the
// next signal. Correct under at-least-once delivery (equal/lower duplicates are
// ignored) and safe under reconnection.
//
// All I/O is injected so this file is unit-tested with fakes (no React, no
// Supabase, no network):
//   fetchCapability() -> { enabled, channel, configRevision, protocolVersion }
//   subscribe(channel, onMessage, onStatus) -> unsubscribe()
//   refetch({ reason }) -> { ok, configRevision }
//
// The React hook (useVerseConfigInvalidation) and the Supabase adapter
// (verseConfigInvalidationAdapter) wire the real transports around this core.

export const INVALIDATION_CLIENT_PROTOCOL_VERSION = 1;

export function createConfigInvalidationController({
  fetchCapability,
  subscribe,
  refetch,
  onRefetched = () => {},
  logger = null,
}) {
  let active = false;
  let unsubscribe = null;
  let channel = null;
  let retainedRevision = null; // last KNOWN-GOOD revision (updated only after a successful refetch)
  let refetching = false;
  let pendingRefetch = false;  // coalesce a signal that arrives mid-refetch
  let subscribedOnce = false;

  function log(evt, extra) {
    if (typeof logger === "function") { try { logger({ evt, ...extra }); } catch { /* logging must never throw */ } }
  }

  async function doRefetch(reason) {
    // Coalesce concurrent refetches so a burst of signals collapses to one
    // in-flight refetch plus at most one trailing refetch.
    if (refetching) { pendingRefetch = true; return; }
    refetching = true;
    try {
      const res = await refetch({ reason });
      if (res && res.ok) {
        if (Number.isFinite(Number(res.configRevision))) retainedRevision = Number(res.configRevision);
        onRefetched(res);
        log("refetched", { reason, revision: retainedRevision });
      } else {
        log("refetch_not_ok", { reason });
      }
    } catch (err) {
      // A failed refetch leaves retainedRevision unchanged so the next signal
      // (or reconnect) retries. Never throws out of the controller.
      log("refetch_failed", { reason, error: String(err && err.message) });
    } finally {
      refetching = false;
      if (pendingRefetch) { pendingRefetch = false; doRefetch("coalesced"); }
    }
  }

  // Incoming broadcast payload handler. NEVER applies the payload as config.
  function handleMessage(payload) {
    if (!active) return;
    if (!payload || typeof payload !== "object") { log("ignored_malformed"); return; }
    // Ignore a protocol we do not understand (forward-compat).
    if (payload.v != null && Number(payload.v) !== INVALIDATION_CLIENT_PROTOCOL_VERSION) { log("ignored_protocol", { v: payload.v }); return; }
    const incoming = Number(payload.configRevision);
    if (!Number.isFinite(incoming)) { log("ignored_no_revision"); return; }
    // Ignore equal/lower (duplicate/stale) — at-least-once delivery is safe.
    if (retainedRevision != null && incoming <= retainedRevision) { log("ignored_duplicate", { incoming, retained: retainedRevision }); return; }
    log("stale_detected", { incoming, retained: retainedRevision });
    doRefetch("higher_revision");
  }

  // Channel status handler. A SUBSCRIBED transition means (re)connection; refetch
  // to cover any interval missed while disconnected AND the small window between
  // fetching the capability and the subscription becoming live (reconnect
  // uncertainty, §16). Duplicate refetches are coalesced + revision-deduped.
  function handleStatus(status) {
    if (!active) return;
    if (status === "SUBSCRIBED") {
      const reason = subscribedOnce ? "reconnect" : "initial_subscribe";
      subscribedOnce = true;
      log("channel_status", { status, reason });
      doRefetch(reason);
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
      log("channel_status", { status });
    }
  }

  async function start() {
    if (active) return { ok: true, already: true };
    active = true;
    subscribedOnce = false;
    let cap;
    try {
      cap = await fetchCapability();
    } catch (err) {
      active = false;
      log("capability_failed", { error: String(err && err.message) });
      return { ok: false, reason: "capability_error" };
    }
    if (!active) return { ok: false, reason: "cancelled" }; // stopped during the await
    if (!cap || cap.enabled !== true || !cap.channel) {
      active = false;
      log("disabled", { reason: cap && cap.reason });
      return { ok: false, reason: (cap && cap.reason) || "disabled" };
    }
    if (cap.protocolVersion != null && Number(cap.protocolVersion) !== INVALIDATION_CLIENT_PROTOCOL_VERSION) {
      active = false;
      log("protocol_mismatch", { protocolVersion: cap.protocolVersion });
      return { ok: false, reason: "protocol_mismatch" };
    }
    channel = cap.channel;
    retainedRevision = Number.isFinite(Number(cap.configRevision)) ? Number(cap.configRevision) : null;
    unsubscribe = subscribe(channel, handleMessage, handleStatus);
    log("started", { channel, revision: retainedRevision });
    return { ok: true, channel };
  }

  function stop() {
    active = false;
    if (typeof unsubscribe === "function") { try { unsubscribe(); } catch { /* cleanup must never throw */ } }
    unsubscribe = null;
    channel = null;
    log("stopped");
  }

  return {
    start,
    stop,
    // Inspection / test surface (not used by the hook's happy path):
    _handleMessage: handleMessage,
    _handleStatus: handleStatus,
    getRetainedRevision: () => retainedRevision,
    getChannel: () => channel,
    isActive: () => active,
  };
}
