/**
 * Call Service — VC Foundation + LiveKit Provider Wiring
 *
 * Provider-backed call session management for voice/video calls.
 * Supports both Main (user_id) and Verse (subaccount_id) scopes.
 *
 * IMPORTANT: threadId is treated as string end-to-end.
 * Main threads use bigint IDs, verse DM threads use UUIDs.
 * call_sessions.thread_id is TEXT to accommodate both.
 *
 * Tables: call_sessions, call_participants, call_events, call_webhook_events
 *
 * Identity contract:
 *   main  → participant identity is (user_id),   subaccount_id = null
 *   verse → participant identity is (subaccount_id), user_id = null
 *
 * LiveKit integration:
 *   Room naming: rora-main-thread-{threadId} | rora-verse-{verseKey}-thread-{threadId}
 *   Token identity: user:{userId} | sub:{subaccountId}
 */

import { supabase } from "../../shared/db.js";
import crypto from "crypto";
import { AccessToken, WebhookReceiver } from "livekit-server-sdk";

// ─── LiveKit config (env) ────────────────────────────────────────────

const LK_WS_URL = process.env.LIVEKIT_URL || null;
const LK_API_KEY = process.env.LIVEKIT_API_KEY || null;
const LK_API_SECRET = process.env.LIVEKIT_API_SECRET || null;
const LK_WEBHOOK_SECRET = process.env.LIVEKIT_WEBHOOK_SECRET || null;

function isLiveKitConfigured() {
  return !!(LK_WS_URL && LK_API_KEY && LK_API_SECRET);
}

// ─── Identity helpers (Phase 1) ──────────────────────────────────────

/**
 * Resolve participant identity for the current caller.
 * Returns { identityColumn, identityValue, tokenIdentity, subaccountId }
 */
async function resolveParticipantIdentity(userId, scope, verseKey) {
  if (scope === "main") {
    return {
      identityColumn: "user_id",
      identityValue: userId,
      tokenIdentity: `user:${userId}`,
      subaccountId: null,
    };
  }

  // verse scope: resolve subaccount
  if (!verseKey) return null;

  const { data: sa } = await supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("user_id", userId)
    .eq("versetype", verseKey)
    .is("deactivated_at", null)
    .maybeSingle();

  if (!sa) return null;

  return {
    identityColumn: "subaccount_id",
    identityValue: sa.id,
    tokenIdentity: `sub:${sa.id}`,
    subaccountId: sa.id,
  };
}

/**
 * Build deterministic LiveKit room name from session data.
 */
function buildRoomName(scope, verseKey, threadId) {
  if (scope === "verse" && verseKey) {
    return `rora-verse-${verseKey}-thread-${threadId}`;
  }
  return `rora-main-thread-${threadId}`;
}

/**
 * Query for an active participant row using the correct identity column.
 */
async function findActiveParticipant(sessionId, identity) {
  const { data } = await supabase
    .from("call_participants")
    .select("id, role, left_at")
    .eq("session_id", sessionId)
    .eq(identity.identityColumn, identity.identityValue)
    .is("left_at", null)
    .maybeSingle();
  return data;
}

/**
 * Query for any participant row (active or left) using identity.
 */
async function findAnyParticipant(sessionId, identity) {
  const { data } = await supabase
    .from("call_participants")
    .select("id, role, left_at")
    .eq("session_id", sessionId)
    .eq(identity.identityColumn, identity.identityValue)
    .maybeSingle();
  return data;
}

// ─── Structured logging (Phase 6) ───────────────────────────────────

function traceLog(action, details) {
  const traceId = crypto.randomUUID().slice(0, 8);
  console.log(`[calls:${action}] trace=${traceId}`, JSON.stringify(details));
}

// ─── POST /rora/main/calls/create ───────────────────────────────────

export async function createCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { scope = "main", threadId, verseKey, mode = "vc" } = req.body;
    const safeThreadId = threadId ? String(threadId) : null;

    if (!["main", "verse"].includes(scope)) {
      return res.status(400).json({ error: "scope must be 'main' or 'verse'" });
    }
    if (!["vc", "stage"].includes(mode)) {
      return res.status(400).json({ error: "mode must be 'vc' or 'stage'" });
    }

    // Resolve identity
    const identity = await resolveParticipantIdentity(userId, scope, verseKey);
    if (!identity) {
      return res.status(403).json({ error: "No active subaccount for this verse" });
    }

    // Membership check for thread-scoped calls
    if (safeThreadId) {
      const hasMembership = await verifyThreadMembership(userId, scope, safeThreadId, verseKey);
      if (!hasMembership) return res.status(403).json({ error: "Not a member of this thread" });
    }

    // Check for existing active call in same thread
    if (safeThreadId) {
      const { data: existing } = await supabase
        .from("call_sessions")
        .select("id, status")
        .eq("thread_id", safeThreadId)
        .in("status", ["waiting", "active"])
        .maybeSingle();

      if (existing) {
        return res.json({
          session: existing,
          message: "Active call already exists for this thread",
          isExisting: true,
        });
      }
    }

    // Build room name for LiveKit
    const roomName = safeThreadId ? buildRoomName(scope, verseKey, safeThreadId) : null;

    const { data: session, error: sessionErr } = await supabase
      .from("call_sessions")
      .insert({
        creator_user_id: scope === "main" ? userId : null,
        creator_subaccount_id: scope === "verse" ? identity.subaccountId : null,
        scope,
        verse_key: verseKey || null,
        thread_id: safeThreadId,
        mode,
        status: "waiting",
        provider: isLiveKitConfigured() ? "livekit" : null,
        provider_room_id: roomName,
      })
      .select("*")
      .single();

    if (sessionErr) throw sessionErr;

    // Insert host participant with correct identity
    const { error: partErr } = await supabase
      .from("call_participants")
      .insert({
        session_id: session.id,
        user_id: scope === "main" ? userId : null,
        subaccount_id: scope === "verse" ? identity.subaccountId : null,
        role: "host",
      });

    if (partErr) throw partErr;

    await logCallEvent(session.id, "session_created", {
      creatorUserId: userId,
      scope,
      mode,
      threadId: safeThreadId,
      verseKey,
      identityType: identity.identityColumn,
    });

    traceLog("call.create", {
      sessionId: session.id, scope, verseKey, threadId: safeThreadId,
      actor: identity.tokenIdentity, result: "created",
    });

    return res.json({ session, isExisting: false });
  } catch (err) {
    console.error("[calls] createCall error:", err.message);
    return res.status(500).json({ error: "Failed to create call", code: "internal_error" });
  }
}

// ─── POST /rora/main/calls/join ─────────────────────────────────────

export async function joinCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;

    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    const { data: session, error: sessErr } = await supabase
      .from("call_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr) throw sessErr;
    if (!session) return res.status(404).json({ error: "Call session not found" });
    if (session.status === "ended") return res.status(400).json({ error: "Call has ended" });

    const canJoin = await verifyCallAccess(userId, session);
    if (!canJoin) return res.status(403).json({ error: "Not authorized to join this call" });

    // Resolve identity for scope
    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);
    if (!identity) return res.status(403).json({ error: "No active subaccount for this verse" });

    // Check for existing participant using correct identity
    const existingPart = await findAnyParticipant(session.id, identity);

    if (existingPart && !existingPart.left_at) {
      return res.json({ session, participant: existingPart, message: "Already in call" });
    }

    let participant;
    if (existingPart) {
      // Rejoin: clear left_at
      const { data, error } = await supabase
        .from("call_participants")
        .update({ left_at: null, joined_at: new Date().toISOString() })
        .eq("id", existingPart.id)
        .select("*")
        .single();
      if (error) throw error;
      participant = data;
    } else {
      const { data, error } = await supabase
        .from("call_participants")
        .insert({
          session_id: session.id,
          user_id: identity.identityColumn === "user_id" ? identity.identityValue : null,
          subaccount_id: identity.identityColumn === "subaccount_id" ? identity.identityValue : null,
          role: "participant",
        })
        .select("*")
        .single();
      if (error) throw error;
      participant = data;
    }

    if (session.status === "waiting") {
      await supabase
        .from("call_sessions")
        .update({ status: "active" })
        .eq("id", session.id);
    }

    await logCallEvent(session.id, "participant_joined", {
      actor: identity.tokenIdentity,
    });

    traceLog("call.join", {
      sessionId: session.id, scope: session.scope, verseKey: session.verse_key,
      actor: identity.tokenIdentity, result: "joined",
    });

    return res.json({ session: { ...session, status: "active" }, participant });
  } catch (err) {
    console.error("[calls] joinCall error:", err.message);
    return res.status(500).json({ error: "Failed to join call", code: "internal_error" });
  }
}

// ─── POST /rora/main/calls/token (Phase 2 — LiveKit minting) ───────

export async function getCallToken(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;

    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    const { data: session } = await supabase
      .from("call_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (!session) return res.status(404).json({ error: "Call session not found" });
    if (session.status === "ended") return res.status(400).json({ error: "Call has ended" });

    // Resolve identity for scope
    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);
    if (!identity) {
      return res.status(403).json({
        status: "not_participant",
        message: "No active subaccount for this verse",
      });
    }

    // Must be active participant
    const participant = await findActiveParticipant(session.id, identity);
    if (!participant) {
      return res.status(403).json({
        status: "not_participant",
        message: "Not an active participant",
      });
    }

    // If LiveKit is not configured, return placeholder
    if (!isLiveKitConfigured()) {
      traceLog("call.token", {
        sessionId: session.id, actor: identity.tokenIdentity, result: "provider_not_configured",
      });
      return res.json({
        provider: "pending",
        status: "provider_not_configured",
        sessionId: session.id,
        roomName: session.provider_room_id || null,
        wsUrl: null,
        token: null,
        joinUrl: null,
        session: {
          id: session.id,
          status: session.status,
          scope: session.scope,
          verseKey: session.verse_key,
          threadId: session.thread_id,
        },
      });
    }

    // Mint LiveKit access token
    const roomName = session.provider_room_id
      || buildRoomName(session.scope, session.verse_key, session.thread_id);

    // If room name wasn't stored yet, persist it
    if (!session.provider_room_id) {
      await supabase
        .from("call_sessions")
        .update({ provider: "livekit", provider_room_id: roomName })
        .eq("id", session.id);
    }

    const at = new AccessToken(LK_API_KEY, LK_API_SECRET, {
      identity: identity.tokenIdentity,
      ttl: "6h",
    });

    at.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();

    // Get participant count for session info
    const { count } = await supabase
      .from("call_participants")
      .select("id", { count: "exact", head: true })
      .eq("session_id", session.id)
      .is("left_at", null);

    traceLog("call.token", {
      sessionId: session.id, scope: session.scope, verseKey: session.verse_key,
      actor: identity.tokenIdentity, result: "ready",
    });

    return res.json({
      provider: "livekit",
      status: "ready",
      sessionId: session.id,
      roomName,
      wsUrl: LK_WS_URL,
      token,
      joinUrl: null,
      session: {
        id: session.id,
        status: session.status,
        participantCount: count || 0,
        scope: session.scope,
        verseKey: session.verse_key,
        threadId: session.thread_id,
      },
    });
  } catch (err) {
    console.error("[calls] getCallToken error:", err.message);
    return res.status(500).json({ error: "Failed to get call token", code: "internal_error" });
  }
}

// ─── POST /rora/main/calls/end (Phase 4 — host-only policy) ────────

export async function endCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;

    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    const { data: session } = await supabase
      .from("call_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (!session) return res.status(404).json({ error: "Call session not found" });
    if (session.status === "ended") return res.json({ session, message: "Already ended" });

    // Phase 4: host-only end policy
    // Resolve identity for the scope to check host correctly
    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);

    let isHost = false;
    if (session.scope === "main") {
      isHost = session.creator_user_id === userId;
    } else if (session.scope === "verse" && identity) {
      isHost = session.creator_subaccount_id === identity.subaccountId;
    }

    if (!isHost) {
      return res.status(403).json({
        error: "Only the call host can end the call. Use /calls/leave instead.",
        code: "not_host",
      });
    }

    const now = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabase
      .from("call_sessions")
      .update({ status: "ended", ended_at: now })
      .eq("id", session.id)
      .select("*")
      .single();

    if (updateErr) throw updateErr;

    await supabase
      .from("call_participants")
      .update({ left_at: now })
      .eq("session_id", session.id)
      .is("left_at", null);

    await logCallEvent(session.id, "session_ended", {
      endedBy: identity ? identity.tokenIdentity : `user:${userId}`,
    });

    traceLog("call.end", {
      sessionId: session.id, scope: session.scope, verseKey: session.verse_key,
      actor: identity ? identity.tokenIdentity : `user:${userId}`, result: "ended",
    });

    return res.json({ session: updated });
  } catch (err) {
    console.error("[calls] endCall error:", err.message);
    return res.status(500).json({ error: "Failed to end call", code: "internal_error" });
  }
}

// ─── POST /rora/main/calls/leave ────────────────────────────────────

export async function leaveCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;

    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    // Fetch session to know scope
    const { data: session } = await supabase
      .from("call_sessions")
      .select("scope, verse_key")
      .eq("id", sessionId)
      .maybeSingle();

    if (!session) return res.status(404).json({ error: "Call session not found" });

    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);
    if (!identity) return res.status(403).json({ error: "No active subaccount for this verse" });

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("call_participants")
      .update({ left_at: now })
      .eq("session_id", sessionId)
      .eq(identity.identityColumn, identity.identityValue)
      .is("left_at", null)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Not an active participant", code: "not_participant" });

    await logCallEvent(sessionId, "participant_left", { actor: identity.tokenIdentity });

    // Auto-end if no active participants remain
    const { count } = await supabase
      .from("call_participants")
      .select("id", { count: "exact", head: true })
      .eq("session_id", sessionId)
      .is("left_at", null);

    if (count === 0) {
      await supabase
        .from("call_sessions")
        .update({ status: "ended", ended_at: now })
        .eq("id", sessionId);

      await logCallEvent(sessionId, "session_auto_ended", { reason: "no_participants" });
    }

    traceLog("call.leave", {
      sessionId, scope: session.scope, verseKey: session.verse_key,
      actor: identity.tokenIdentity, result: "left", remainingCount: count,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("[calls] leaveCall error:", err.message);
    return res.status(500).json({ error: "Failed to leave call", code: "internal_error" });
  }
}

// ─── POST /rora/main/calls/webhook (Phase 5 — signature verification) ──

export async function handleWebhook(req, res) {
  try {
    const rawBody = req.rawBody || JSON.stringify(req.body);

    // Phase 5: Signature verification if webhook secret is set
    if (LK_WEBHOOK_SECRET) {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return res.status(401).json({ error: "Missing authorization header" });
      }

      try {
        const receiver = new WebhookReceiver(LK_API_KEY, LK_API_SECRET);
        const event = await receiver.receive(rawBody, authHeader);

        // Process verified event
        return await processWebhookEvent(event, res);
      } catch (verifyErr) {
        console.error("[calls] webhook signature verification failed:", verifyErr.message);
        return res.status(401).json({ error: "Invalid webhook signature" });
      }
    }

    // No webhook secret configured — store raw event (legacy behavior)
    const provider = req.query.provider || req.body.provider || "livekit";
    const eventId = req.body.id || req.body.event_id || crypto.randomUUID();
    const eventType = req.body.type || req.body.event || "unknown";

    const { data: existing } = await supabase
      .from("call_webhook_events")
      .select("id")
      .eq("provider", provider)
      .eq("event_id", eventId)
      .maybeSingle();

    if (existing) {
      return res.json({ ok: true, message: "Already processed" });
    }

    const { error: insertErr } = await supabase
      .from("call_webhook_events")
      .insert({
        provider,
        event_id: eventId,
        event_type: eventType,
        payload: req.body || {},
        processed: false,
      });

    if (insertErr) throw insertErr;

    await supabase
      .from("call_webhook_events")
      .update({ processed: true })
      .eq("provider", provider)
      .eq("event_id", eventId);

    return res.json({ ok: true });
  } catch (err) {
    console.error("[calls] webhook error:", err.message);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
}

/**
 * Process a verified LiveKit webhook event.
 * Handles room_finished and participant_disconnected for state reconciliation.
 */
async function processWebhookEvent(event, res) {
  const eventId = event.id || crypto.randomUUID();
  const eventType = event.event || "unknown";

  // Idempotency check
  const { data: existing } = await supabase
    .from("call_webhook_events")
    .select("id")
    .eq("provider", "livekit")
    .eq("event_id", eventId)
    .maybeSingle();

  if (existing) {
    return res.json({ ok: true, message: "Already processed" });
  }

  // Store event
  await supabase
    .from("call_webhook_events")
    .insert({
      provider: "livekit",
      event_id: eventId,
      event_type: eventType,
      payload: event,
      processed: false,
    });

  // State reconciliation
  const roomName = event.room?.name;
  const now = new Date().toISOString();

  if (roomName) {
    if (eventType === "room_finished") {
      // Mark session ended if still active
      const { data: session } = await supabase
        .from("call_sessions")
        .select("id, status")
        .eq("provider_room_id", roomName)
        .in("status", ["waiting", "active"])
        .maybeSingle();

      if (session) {
        await supabase
          .from("call_sessions")
          .update({ status: "ended", ended_at: now })
          .eq("id", session.id);

        await supabase
          .from("call_participants")
          .update({ left_at: now })
          .eq("session_id", session.id)
          .is("left_at", null);

        await logCallEvent(session.id, "session_ended_by_provider", { event: eventType });
      }
    }

    if (eventType === "participant_disconnected" && event.participant) {
      const participantIdentity = event.participant.identity;
      const { data: session } = await supabase
        .from("call_sessions")
        .select("id")
        .eq("provider_room_id", roomName)
        .in("status", ["waiting", "active"])
        .maybeSingle();

      if (session && participantIdentity) {
        // Parse identity: "user:123" or "sub:456"
        const [type, id] = participantIdentity.split(":");
        const col = type === "sub" ? "subaccount_id" : "user_id";
        const val = type === "sub" ? id : Number(id);

        await supabase
          .from("call_participants")
          .update({ left_at: now })
          .eq("session_id", session.id)
          .eq(col, val)
          .is("left_at", null);
      }
    }
  }

  // Mark processed
  await supabase
    .from("call_webhook_events")
    .update({ processed: true })
    .eq("provider", "livekit")
    .eq("event_id", eventId);

  traceLog("call.webhook", { eventType, roomName, result: "processed" });

  return res.json({ ok: true });
}

// ─── GET /rora/main/calls/active (Phase 3 — verse correctness) ──────

/**
 * Get active call for a thread (if any).
 * Membership-guarded: user must be a member of the thread.
 * Query: ?threadId=...&scope=main|verse&verseKey=...
 *
 * Backward compat: if scope is missing, infer from threadId format.
 * UUID-like threadId or presence of verseKey → verse scope.
 */
export async function getActiveCall(req, res) {
  try {
    const userId = req.session.user.id;
    let { threadId, scope, verseKey } = req.query;
    if (!threadId) return res.status(400).json({ error: "threadId required" });

    const safeThreadId = String(threadId);

    // Phase 3.2: backward compat — infer scope if not provided
    if (!scope) {
      const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(safeThreadId);
      scope = (looksLikeUuid || verseKey) ? "verse" : "main";
    }

    // Membership guard
    const hasMembership = await verifyThreadMembership(userId, scope, safeThreadId, verseKey);
    if (!hasMembership) {
      return res.status(403).json({ error: "Not a member of this thread", code: "membership_failed" });
    }

    const query = supabase
      .from("call_sessions")
      .select("*")
      .eq("thread_id", safeThreadId)
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false })
      .limit(1);

    // For verse calls, also filter by verse_key for precision
    if (scope === "verse" && verseKey) {
      query.eq("verse_key", verseKey);
    }

    const { data: session } = await query.maybeSingle();

    if (!session) return res.json({ activeCall: null });

    const { data: participants } = await supabase
      .from("call_participants")
      .select("id, user_id, subaccount_id, role, joined_at")
      .eq("session_id", session.id)
      .is("left_at", null);

    traceLog("call.active", {
      sessionId: session.id, scope, verseKey, threadId: safeThreadId,
      actor: `user:${userId}`, result: "found", participantCount: (participants || []).length,
    });

    return res.json({
      activeCall: {
        ...session,
        participants: participants || [],
        participantCount: (participants || []).length,
      },
    });
  } catch (err) {
    console.error("[calls] getActiveCall error:", err.message);
    return res.status(500).json({ error: "Failed to get active call", code: "internal_error" });
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────

async function logCallEvent(sessionId, eventType, payload = {}) {
  try {
    await supabase
      .from("call_events")
      .insert({ session_id: sessionId, event_type: eventType, payload });
  } catch (err) {
    console.error("[calls] logCallEvent error:", err.message);
  }
}

/**
 * Verify the user is a member of the specified thread.
 * Works for both main (bigint) and verse (UUID) thread IDs.
 */
async function verifyThreadMembership(userId, scope, threadId, verseKey) {
  if (scope === "main") {
    const { data } = await supabase
      .from("main_message_participants")
      .select("thread_id")
      .eq("thread_id", threadId)
      .eq("user_id", userId)
      .maybeSingle();
    return !!data;
  }

  if (scope === "verse" && verseKey) {
    const { data: sa } = await supabase
      .from("verse_sub_accounts")
      .select("id")
      .eq("user_id", userId)
      .eq("versetype", verseKey)
      .is("deactivated_at", null)
      .maybeSingle();

    if (!sa) return false;

    const { data: member } = await supabase
      .from("dm_members")
      .select("thread_id")
      .eq("thread_id", threadId)
      .eq("subaccount_id", sa.id)
      .maybeSingle();

    return !!member;
  }

  return false;
}

async function verifyCallAccess(userId, session) {
  if (session.thread_id) {
    return verifyThreadMembership(userId, session.scope, session.thread_id, session.verse_key);
  }

  // Open call (no thread restriction) — only allow if user has verse access
  if (session.scope === "verse" && session.verse_key) {
    const { data: sa } = await supabase
      .from("verse_sub_accounts")
      .select("id")
      .eq("user_id", userId)
      .eq("versetype", session.verse_key)
      .is("deactivated_at", null)
      .maybeSingle();
    return !!sa;
  }

  return session.scope === "main";
}
