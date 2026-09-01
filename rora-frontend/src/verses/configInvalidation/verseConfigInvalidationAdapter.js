// =====================================================================
// Variant Layer — Client config-invalidation transport adapter (Gate K §16)
// =====================================================================
//
// The real transports the pure controller (configInvalidationController) is wired
// with in production: an authoritative revision fetch + the Rora realtime
// gateway. Kept separate so the controller stays framework-free and unit-testable.
//
// Security model (D-030 / brief §21.1): subscription authority is checked by the
// gateway against the authenticated session and Verse ownership. The event is a
// bounded stale signal, never configuration; the client always rereads HTTP.

import axios from "../../axios.jsx";
import { subscribeToVerseConfig } from "../../main/lib/roraRealtimeAdapter.js";

// Owner-authorized capability fetch. Returns { enabled, channel, configRevision,
// protocolVersion } (or { enabled:false, reason } when invalidation is off / the
// verse is not canonical). A 403/401 (non-owner/anon) rejects — the caller treats
// any failure as "do not subscribe".
export async function fetchInvalidationCapability(verseId) {
  const res = await axios.get(`/verses/${verseId}/config-core/invalidation-capability`);
  return res && res.data ? res.data : null;
}

// Subscribe to the owner-scoped gateway topic. `verseId` is an already-known
// application coordinate; no browser capability token or provider channel is
// involved. onMessage receives only the bounded stale signal.
export function subscribeToInvalidationChannel(verseId, onMessage, onStatus) {
  const subscription = subscribeToVerseConfig({
    verseId,
    onInvalidated: onMessage,
    onStatus,
  });
  return () => subscription.unsubscribe();
}
