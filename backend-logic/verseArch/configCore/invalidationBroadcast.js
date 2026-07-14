// =====================================================================
// Variant Layer — Config Core — Realtime broadcast transport (Phase 3, §21)
// =====================================================================
//
// A STATELESS server-side broadcast for config-invalidation signals. The backend
// has no persistent Realtime websocket (all product Realtime is client-subscribe
// + RLS), so this uses Supabase Realtime's broadcast REST endpoint
// (`POST /realtime/v1/api/broadcast`) — one fire-and-forget HTTP call, no socket
// to maintain, no new failure surface on the request hot path.
//
// It is ALWAYS best-effort: the caller wraps it so a broadcast failure can never
// block or corrupt a committed Config Core transaction (clients also refetch on
// reconnect). Gated by VARIANT_REALTIME_INVALIDATION_ENABLED at the call site.
//
// NOTE (brief §21.1, unchanged): Supabase private-channel authorization is not
// independently configured; the channel name is a non-enumerable HMAC token
// (verseEventInvalidation.invalidationChannel) — the safest truthful path here.
// No client is wired to LISTEN yet (client refetch is deferred to Phase 8/9), so
// enabling this today is a no-op-safe forward step, not a behavior change.

import { emitInvalidation } from "./verseEventInvalidation.js";

// Post one broadcast message to a topic via the Realtime REST API. Bounded by an
// AbortController timeout so a slow/unreachable Realtime endpoint never hangs the
// caller. Throws on non-2xx (the caller's best-effort wrapper swallows it).
export async function supabaseBroadcast(channel, payload, { timeoutMs = 2500 } = {}) {
  const base = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!base || !key) throw new Error("supabaseBroadcast: SUPABASE_URL / SERVICE_ROLE_KEY missing");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: [{ topic: channel, event: "config.invalidated", payload }] }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`broadcast HTTP ${res.status}`);
    return { ok: true, status: res.status };
  } finally {
    clearTimeout(t);
  }
}

/**
 * Emit a bounded, privacy-safe config-invalidation broadcast for a Verse via the
 * Realtime REST transport. Best-effort: NEVER throws (returns { emitted:false }
 * on any failure). Safe to call fire-and-forget from a commit path.
 */
export async function broadcastVerseConfigInvalidation({ verseId, configRevision, effectiveHash, eventType = "config.applied", subjectType = "verse_config" }) {
  try {
    return await emitInvalidation(supabaseBroadcast, { verseId, configRevision, effectiveHash, eventType, subjectType });
  } catch (err) {
    return { emitted: false, error: String(err && err.message) };
  }
}
