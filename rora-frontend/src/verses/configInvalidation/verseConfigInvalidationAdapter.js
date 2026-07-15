// =====================================================================
// Variant Layer — Client config-invalidation transport adapter (Gate K §16)
// =====================================================================
//
// The real transports the pure controller (configInvalidationController) is wired
// with in production: an owner-authorized capability fetch + a Supabase Realtime
// BROADCAST subscription. Kept separate from the controller so the controller
// stays framework-free and unit-testable.
//
// Security model (D-030 / brief §21.1): the channel name is a non-enumerable HMAC
// token handed to the authenticated owner by the capability endpoint. The
// broadcast payload is bounded + content-free (a stale signal, never config), so
// even if a channel were guessed nothing private leaks. No numeric verse id, owner
// identity, or server secret is ever exposed to the client.

import axios from "../../axios.jsx";
import { getSupabaseClient, isSupabaseConfigured } from "../../main/lib/supabaseClient.js";

// Owner-authorized capability fetch. Returns { enabled, channel, configRevision,
// protocolVersion } (or { enabled:false, reason } when invalidation is off / the
// verse is not canonical). A 403/401 (non-owner/anon) rejects — the caller treats
// any failure as "do not subscribe".
export async function fetchInvalidationCapability(verseId) {
  const res = await axios.get(`/verses/${verseId}/config-core/invalidation-capability`);
  return res && res.data ? res.data : null;
}

// Subscribe to the owner-scoped broadcast channel. onMessage receives ONLY the
// bounded payload (never applied as config). Returns an unsubscribe function that
// removes the channel. No-op (returns a noop unsubscribe) when Supabase is not
// configured so callers never crash in that environment.
export function subscribeToInvalidationChannel(channel, onMessage, onStatus) {
  if (!channel || !isSupabaseConfigured()) return () => {};
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};

  const ch = supabase
    .channel(channel)
    .on("broadcast", { event: "config.invalidated" }, (msg) => {
      if (typeof onMessage === "function") onMessage(msg && msg.payload);
    })
    .subscribe((status) => {
      if (typeof onStatus === "function") onStatus(status);
    });

  return () => {
    try { supabase.removeChannel(ch); } catch { /* cleanup must never throw */ }
  };
}
