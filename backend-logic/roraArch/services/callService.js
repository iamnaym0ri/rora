import { createLifecycleCall, transitionCall, drainCallLifecycle } from './callLifecycle.js';
import { acceptCallWebhook, drainCallWebhooks } from './callWebhook.js';
import {assertContactUsers, assertContactPersonas} from "./contactBoundary.js";
import { minorCallPeersAllowed, CALL_NOT_ALLOWED } from "./callMinorRule.js";
import { callSetupEnvelope } from "../contracts/callSetup.js";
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
 *   Room naming: unique per call; provider_room_id is an opaque stored reference.
 *   Token identity: user:{userId} | sub:{subaccountId}
 */

import { supabase } from "../../shared/db.js";
import crypto from "crypto";
import { AccessToken, RoomServiceClient, WebhookReceiver } from "livekit-server-sdk";
import { logger } from "../../shared/logger.js";
import { emitCallsIncomingChanged } from "../../realtimeArch/realtimeEmit.js";
import { CALL_STATE } from "../../realtimeArch/realtimeContract.js";

// ─── LiveKit config (env) ────────────────────────────────────────────

const LK_WS_URL = String(process.env.LIVEKIT_URL || "").trim() || null;
const LK_API_KEY = String(process.env.LIVEKIT_API_KEY || "").trim() || null;
const LK_API_SECRET = String(process.env.LIVEKIT_API_SECRET || "").trim() || null;

function isLiveKitConfigured() {
  return !!(LK_WS_URL && LK_API_KEY && LK_API_SECRET);
}

function liveKitHttpUrl() {
  return String(LK_WS_URL || "")
    .replace(/^wss:/i, "https:")
    .replace(/^ws:/i, "http:");
}

function getRoomServiceClient() {
  if (!isLiveKitConfigured()) return null;
  return new RoomServiceClient(liveKitHttpUrl(), LK_API_KEY, LK_API_SECRET, {
    requestTimeout: 5,
  });
}

async function closeProviderRoom(session, context) {
  if (session?.provider !== "livekit" || !session?.provider_room_id) return true;
  const roomService = getRoomServiceClient();
  if (!roomService) return false;

  try {
    // Legacy calls reused a thread's room name. Retrying old cleanup must never
    // disconnect a newer call. New calls use a unique room from creation.
    const { data: reused, error } = await supabase.from("call_sessions")
      .select("id").eq("provider_room_id", session.provider_room_id)
      .neq("id", session.id).in("status", ["waiting", "active"]).limit(1);
    if (error || !Array.isArray(reused) || reused.length) return false;
    await roomService.deleteRoom(session.provider_room_id);
    return true;
  } catch (providerError) {
    if (providerError?.code === "not_found" && providerError?.status === 404) return true;
    logger.warn(
      {
        err: providerError,
        context,
        sessionId: session.id,
      },
      "Call ended in Rora but LiveKit room cleanup failed",
    );
    return false;
  }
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
 * A fresh call never reuses a previous call's credentials or cleanup target.
 * A legacy session without a room uses its session id, never its thread id.
 */
function buildRoomName(sessionId = null) {
  return sessionId == null ? `rora-call-${crypto.randomUUID()}` : `rora-call-session-${sessionId}`;
}

/**
 * Query for an active participant row using the correct identity column.
 */
async function findActiveParticipant(sessionId, identity) {
  const { data, error } = await supabase
    .from("call_participants")
    .select("id, role, left_at")
    .eq("session_id", sessionId)
    .eq(identity.identityColumn, identity.identityValue)
    .is("left_at", null)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Query for any participant row (active or left) using identity.
 */
async function findAnyParticipant(sessionId, identity) {
  const { data, error } = await supabase
    .from("call_participants")
    .select("id, role, left_at")
    .eq("session_id", sessionId)
    .eq(identity.identityColumn, identity.identityValue)
    .order("left_at", { ascending: false, nullsFirst: true }).order("id", { ascending: false }).limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// ─── Structured logging (Phase 6) ───────────────────────────────────

function traceLog(action, details) {
  const traceId = crypto.randomUUID().slice(0, 8);
  logger.info({ traceId, action, ...details }, `calls:${action}`);
}

// ─── POST /rora/main/calls/create ───────────────────────────────────

export async function createCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { scope = "main", threadId, verseKey, mode = "vc", operationId, video = false } = req.body;
    const safeThreadId = threadId ? String(threadId) : null;

    if (!["main", "verse"].includes(scope)) {
      return res.status(400).json({ error: "scope must be 'main' or 'verse'" });
    }
    if (!["vc", "stage"].includes(mode)) {
      return res.status(400).json({ error: "mode must be 'vc' or 'stage'" });
    }

    // A session without a media provider can never become a call. Reject it
    // before writing session/participant rows so an unavailable deployment does
    // not leave a permanently "active" ghost call in the DM header.
    if (!isLiveKitConfigured()) {
      return res.status(503).json({
        error: "Voice and video calling is not configured on this deployment.",
        code: "provider_not_configured",
      });
    }

    // Resolve identity
    const identity = await resolveParticipantIdentity(userId, scope, verseKey);
    if (!identity) {
      return res.status(403).json({ error: "No active subaccount for this verse" });
    }

    // CS-2 (PS-AGE-API-907): a Main call is always a conversation's call. An open Main session would be
    // joinable by any signed-in account that knows its id (verifyCallAccess), so it is refused.
    if (scope === "main" && !safeThreadId) {
      return res.status(400).json({ error: "threadId is required for a Main call", code: "thread_required" });
    }

    // Membership check for thread-scoped calls
    if (safeThreadId) {
      const hasMembership = await verifyThreadMembership(userId, scope, safeThreadId, verseKey);
      if (!hasMembership) return res.status(403).json({ error: "Not a member of this thread" });
      // CS-2 / 16-6b: the minor-mode follow rule against everyone the call would ring.
      if (!(await threadPeersAllowed(userId, scope, safeThreadId, identity))) return res.status(403).json(CALL_NOT_ALLOWED);
    }

    // Durable DM/group calls; legacy open/stage calls retain their contract.
    if (safeThreadId && mode === "vc") {
      const result = await createLifecycleCall({ scope, verseKey, threadId: safeThreadId, identity, operationId });
      if (result.conflict) return res.status(409).json({ error: "Call operation conflicts with its original target", code: "call_operation_conflict" });
      // The canonical call can include a former creator/participant who is no
      // longer in the conversation. Current-thread admission is not read authority.
      if (!result.session) throw callStateUnavailable();
      if (result.isExisting && (!(await verifyCallAccess(userId, result.session)) || !(await callPeersAllowed(userId, result.session)))) {
        return res.status(403).json(CALL_NOT_ALLOWED);
      }
      if (result.activeConflict) return res.status(409).json({ session: result.session, code: "call_already_active", isExisting: true });
      // A new call started with the camera on is a video call for the people
      // it rings (getIncomingCalls). Best effort: a missing event reads as voice.
      if (video === true && !result.isExisting && result.replayed !== true && result.session?.id) {
        await logCallEvent(result.session.id, CALL_MEDIA_EVENT, { video: true });
      }
      // List 03 part 2: a new ring rings its callees' calls.incoming doorbell (never the caller's).
      if (!result.isExisting && result.replayed !== true) track(announceCallChange(result.session, { ringStart: true }));
      return res.json({ session: result.session, isExisting: result.isExisting, replayed: result.replayed === true });
    }

    // Check for existing active call in same thread
    if (safeThreadId) {
      const existingQuery = supabase
        .from("call_sessions")
        .select("id, status")
        .eq("thread_id", safeThreadId)
        .eq("scope", scope)
        .in("status", ["waiting", "active"])
        .order("created_at", { ascending: false })
        .limit(1);

      if (scope === "verse" && verseKey) existingQuery.eq("verse_key", verseKey);
      const { data: existing } = await existingQuery.maybeSingle();

      if (existing) {
        return res.json({
          session: existing,
          message: "Active call already exists for this thread",
          isExisting: true,
        });
      }
    }

    // Build room name for LiveKit
    const roomName = buildRoomName();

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
        provider: "livekit",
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
    logger.error({ err, context: 'createCall' }, 'Failed to create call');
    return res.status(err.status || 500).json({ error: "Failed to create call", code: err.code || "internal_error" });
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
    // PS-FUNC-WEB-490 (android #2216): every refusal an Answer can meet carries a code (additive; texts unchanged), so a
    // stale, replayed or wrong-account answer is told apart from a transport failure without reading the text.
    if (!session) return res.status(404).json({ error: "Call session not found", code: "call_unknown" });
    if (session.status === "ended") return res.status(400).json({ error: "Call has ended", code: "call_ended" });
    if (session.provider === "livekit" && !isLiveKitConfigured()) {
      return res.status(503).json({
        error: "Voice and video calling is not configured on this deployment.",
        code: "provider_not_configured",
      });
    }

    const canJoin = await verifyCallAccess(userId, session);
    if (!canJoin) return res.status(403).json({ error: "Not authorized to join this call", code: "call_not_allowed" });
    // CS-2 / 16-6b: the minor-mode rule against everyone already in the call (and its creator).
    if (!(await callPeersAllowed(userId, session))) return res.status(403).json(CALL_NOT_ALLOWED);

    // Resolve identity for scope
    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);
    if (!identity) return res.status(403).json({ error: "No active subaccount for this verse" });

    if (session.lifecycle_version === 2) {
      const result = await transitionCallAnnounced(session.id, 'join', identity);
      if (!result.session || result.session.status === 'ended') return res.status(400).json({ error: "Call has ended", code: "call_ended", session: result.session });
      return res.json({ session: result.session, participant: result.participant });
    }

    // Check for existing participant using correct identity
    const existingPart = await findAnyParticipant(session.id, identity);

    if (existingPart && !existingPart.left_at) {
      const current = await readCallSession(session.id);
      if (!current || current.status === "ended") return res.status(400).json({ error: "Call has ended", code: "call_ended" });
      return res.json({ session: current, participant: existingPart, message: "Already in call" });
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
      const { error } = await supabase
        .from("call_sessions")
        .update({ status: "active" })
        .eq("id", session.id).eq("status", "waiting");
      if (error) throw error;
    }

    // A hang-up can land while the participant is being inserted/rejoined.
    // Never resurrect an ended session or return a successful join to it.
    const current = await readCallSession(session.id);
    if (!current || current.status === "ended") {
      const { error } = await supabase.from("call_participants")
        .update({ left_at: current?.ended_at || new Date().toISOString() })
        .eq("id", participant.id).is("left_at", null);
      if (error) throw error;
      return res.status(400).json({ error: "Call has ended", code: "call_ended" });
    }

    await logCallEvent(session.id, "participant_joined", {
      actor: identity.tokenIdentity,
    });

    traceLog("call.join", {
      sessionId: session.id, scope: session.scope, verseKey: session.verse_key,
      actor: identity.tokenIdentity, result: "joined",
    });

    return res.json({ session: current, participant });
  } catch (err) {
    logger.error({ err, context: 'joinCall' }, 'Failed to join call');
    return res.status(err.status || 500).json({ error: "Failed to join call", code: err.code || "internal_error" });
  }
}

// ─── POST /rora/main/calls/token (Phase 2 — LiveKit minting) ───────

export async function getCallToken(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;

    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    const session = await readCallSession(sessionId);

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
    // CS-2 / 16-6b: the token is what opens the room, so blocks and the minor-mode rule are checked again
    // here, against the call as it is now (a block made after joining ends access to new tokens).
    if (!(await verifyCallAccess(userId, session)) || !(await callPeersAllowed(userId, session))) {
      return res.status(403).json({ ...CALL_NOT_ALLOWED, status: "not_allowed" });
    }

    // Never silently downgrade a client that requires a mode we do not ship.
    // This runs after call authority and before provider setup/token minting.
    if (req.body.setup?.requiredMediaEncryption === "e2ee") {
      return res.status(409).json({ error: "The requested call encryption is unavailable.", code: "call_encryption_unavailable" });
    }
    const setup = callSetupEnvelope(req.body.setup);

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
        setup,
        session: {
          id: session.id,
          lifecycle: session.lifecycle || null,
          status: session.status,
          scope: session.scope,
          verseKey: session.verse_key,
          threadId: session.thread_id,
        },
      });
    }

    // Mint LiveKit access token
    const roomName = session.provider_room_id
      || buildRoomName(session.id);

    // If room name wasn't stored yet, persist it
    if (!session.provider_room_id) {
      const { error } = await supabase
        .from("call_sessions")
        .update({ provider: "livekit", provider_room_id: roomName })
        .eq("id", session.id).is("provider_room_id", null)
        .in("status", ["waiting", "active"]);
      if (error) throw error;
    }

    const at = new AccessToken(LK_API_KEY, LK_API_SECRET, {
      identity: identity.tokenIdentity,
      name: String(
        req.session.user?.name
        || req.session.user?.username
        || "Rora user"
      ).trim(),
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

    const current = await readCallSession(session.id);
    if (!current || current.status === "ended") {
      return res.status(400).json({ error: "Call has ended", code: "call_ended" });
    }
    if (!(await findActiveParticipant(session.id, identity))) {
      return res.status(403).json({ error: "Not an active participant", status: "not_participant" });
    }

    // Get participant count for session info
    const { count, error: countError } = await supabase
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
      setup,
      session: {
        id: session.id,
        lifecycle: current.lifecycle || null,
        status: current.status,
        participantCount: !countError && Number.isSafeInteger(count) && count >= 0 ? count : null,
        scope: session.scope,
        verseKey: session.verse_key,
        threadId: session.thread_id,
      },
    });
  } catch (err) {
    logger.error({ err, context: 'getCallToken' }, 'Failed to get call token');
    return res.status(err.status || 500).json({ error: "Failed to get call token", code: err.code || "internal_error" });
  }
}

// ─── End/leave: direct calls end for both; group calls retain host/leave rules ───

async function readCallSession(sessionId) {
  const { data, error } = await supabase.from("call_sessions").select("*")
    .eq("id", sessionId).maybeSingle();
  if (error) throw error;
  return data?.lifecycle_version === 2 ? (await transitionCallAnnounced(data.id)).session : data;
}

function isCallHost(userId, session, identity) {
  const creator = session.scope === "main" ? session.creator_user_id : session.creator_subaccount_id;
  const actor = session.scope === "main" ? userId : identity?.subaccountId;
  return creator != null && actor != null && String(creator) === String(actor);
}

function callStateUnavailable() {
  return Object.assign(new Error("Call state unavailable"), { status: 503, code: "call_state_unavailable" });
}

// Explicit thread kind AND exactly two current conversation members, not the
// number currently connected. A two-person group/stage is still a group/stage.
async function isDirectCall(session, identity) {
  if (!session.thread_id || session.mode !== "vc") return false;
  const main = session.scope === "main";
  const { data: thread, error } = await supabase.from(main ? "main_message_threads" : "dm_threads")
    .select(main ? "id,kind" : "id,is_group,verse_type")
    .eq("id", session.thread_id).maybeSingle();
  if (error || !thread) throw callStateUnavailable();
  if (main ? thread.kind === "group" : thread.is_group === true) return false;
  if (main ? thread.kind !== "dm" : thread.is_group !== false || thread.verse_type !== session.verse_key) throw callStateUnavailable();
  const field = main ? "user_id" : "subaccount_id";
  const { data: members, count, error: memberError } = await supabase
    .from(main ? "main_message_participants" : "dm_members").select(field, { count: "exact" })
    .eq("thread_id", session.thread_id).limit(3);
  if (memberError || !Array.isArray(members) || !Number.isSafeInteger(count)) throw callStateUnavailable();
  return count === 2 && members.length === 2 && new Set(members.map(row => String(row[field]))).size === 2
    && members.some(row => String(row[field]) === String(identity.identityValue));
}

async function finishCall(session, identity, eventType = "session_ended") {
  if (session.lifecycle_version === 2) {
    const { session: ended } = await transitionCallAnnounced(session.id, 'end', identity);
    if (!ended || ended.status !== 'ended') throw callStateUnavailable();
    const providerRoomClosed = await closeProviderRoom(ended, 'finishCall.providerRoom');
    if (providerRoomClosed) await supabase.from('call_sessions').update({ provider_closed_at: new Date().toISOString() }).eq('id', ended.id);
    return { session: ended, participantsClosed: true, providerRoomClosed };
  }
  // Compare-and-set: ended_at and the event belong to the first terminator.
  const now = new Date().toISOString();
  const { data: changed, error } = await supabase.from("call_sessions")
    .update({ status: "ended", ended_at: now }).eq("id", session.id)
    .in("status", ["waiting", "active"]).select("*").maybeSingle();
  if (error) throw error;
  const ended = changed || await readCallSession(session.id);
  if (!ended || ended.status !== "ended") throw callStateUnavailable();

  // Try both cleanup paths. A DB cleanup failure must not leave connected
  // devices talking just because updating their left_at failed.
  let participantsClosed = false;
  try {
    const result = await supabase.from("call_participants")
      .update({ left_at: ended.ended_at || now }).eq("session_id", session.id).is("left_at", null);
    participantsClosed = !result.error;
  } catch (err) {
    logger.warn({ err, context: "finishCall.participants", sessionId: session.id }, "Call participant cleanup pending");
  }
  const providerRoomClosed = await closeProviderRoom(ended, "finishCall.providerRoom");
  if (changed) await logCallEvent(session.id, eventType, eventType === "session_auto_ended"
    ? { reason: "no_participants" } : { endedBy: identity.tokenIdentity });
  return { session: ended, participantsClosed, providerRoomClosed };
}

export async function endCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });
    const session = await readCallSession(sessionId);
    if (!session) return res.status(404).json({ error: "Call session not found" });
    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);
    if (!identity) return res.status(403).json({ error: "Not authorized to end this call" });
    const host = isCallHost(userId, session, identity);
    const participant = await findAnyParticipant(session.id, identity);
    // Authorization precedes even the terminal receipt. A former participant
    // can reconcile an already-ended call, but cannot end a live group call.
    const allowed = host || (participant && (session.status === "ended"
      || await isDirectCall(session, identity)));
    if (!allowed) return res.status(403).json({
      error: "Only the host or a direct-call participant can end this call. Use /calls/leave instead.", code: "not_host",
    });
    const result = await finishCall(session, identity);
    traceLog("call.end", { sessionId: session.id, scope: session.scope, actor: identity.tokenIdentity, result: "ended" });
    return res.json({ ...result, ...(session.status === "ended" ? { message: "Already ended" } : {}) });
  } catch (err) {
    logger.error({ err, context: "endCall" }, "Failed to end call");
    return res.status(err.status || 500).json({ error: "Failed to end call", code: err.status === 503 ? "call_state_unavailable" : "internal_error" });
  }
}

export async function leaveCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });
    const session = await readCallSession(sessionId);
    if (!session) return res.status(404).json({ error: "Call session not found" });
    const identity = await resolveParticipantIdentity(userId, session.scope, session.verse_key);
    if (!identity) return res.status(403).json({ error: "Not authorized to leave this call" });
    const participant = await findAnyParticipant(session.id, identity);
    if (!participant) return res.status(403).json({ error: "Not a participant", code: "not_participant" });
    // The provider's disconnect webhook may have marked this participant left
    // before its HTTP hang-up arrives. It still ends this same direct call.
    if (session.status === "ended" || await isDirectCall(session, identity)) {
      return res.json({ ok: true, callEnded: true, ...await finishCall(session, identity) });
    }

    if (session.lifecycle_version === 2) {
      const result = await transitionCallAnnounced(session.id, 'leave', identity);
      if (result.session?.status === 'ended') return res.json({ ok: true, callEnded: true, ...await finishCall(result.session, identity) });
      return res.json({ ok: true, callEnded: false, session: result.session });
    }

    // Group/stage leave affects only this identity. A repeated leave doesn't
    // rewrite the departure time or emit a second event.
    const now = new Date().toISOString();
    const { data: left, error } = await supabase.from("call_participants")
      .update({ left_at: now }).eq("id", participant.id).is("left_at", null).select("id").maybeSingle();
    if (error) throw error;
    if (left) await logCallEvent(session.id, "participant_left", { actor: identity.tokenIdentity });
    const { count, error: countError } = await supabase.from("call_participants")
      .select("id", { count: "exact", head: true }).eq("session_id", session.id).is("left_at", null);
    if (!countError && count === 0) return res.json({ ok: true, callEnded: true, ...await finishCall(session, identity, "session_auto_ended") });
    const countKnown = !countError && Number.isSafeInteger(count) && count >= 0;
    traceLog("call.leave", { sessionId, scope: session.scope, actor: identity.tokenIdentity, result: "left", remainingCount: countKnown ? count : null });
    return res.json({ ok: true, callEnded: countKnown ? false : null });
  } catch (err) {
    logger.error({ err, context: "leaveCall" }, "Failed to leave call");
    return res.status(err.status || 500).json({ error: "Failed to leave call", code: err.status === 503 ? "call_state_unavailable" : "internal_error" });
  }
}

// ─── POST /rora/main/calls/webhook (Phase 5 — signature verification) ──

export async function handleWebhook(req, res) {
  try {
    if (!LK_API_KEY || !LK_API_SECRET) {
      return res.status(503).json({
        code: "webhook_not_configured",
        message: "LiveKit API credentials not configured.",
      });
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : typeof req.body === "string"
        ? req.body
        : JSON.stringify(req.body || {});
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({
        code: "invalid_signature",
        message: "Invalid webhook signature.",
      });
    }

    let event;
    try {
      const receiver = new WebhookReceiver(LK_API_KEY, LK_API_SECRET);
      event = await receiver.receive(rawBody, authHeader);
    } catch (verifyErr) {
      logger.warn({ err: verifyErr, context: "handleWebhook" }, "Webhook signature verification failed");
      return res.status(401).json({
        code: "invalid_signature",
        message: "Invalid webhook signature.",
      });
    }
    // A valid signature does not imply successful processing. Keep failures
    // retryable and the durable receipt pending until the DB transaction commits.
    await acceptCallWebhook(event);
    return res.json({ ok: true });
  } catch (err) {
    logger.warn({ code: err.code, context: 'handleWebhook' }, 'Webhook processing pending retry');
    return res.status(503).json({ code: 'webhook_processing_unavailable' });
  }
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
      .eq("scope", scope)
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false })
      .limit(1);

    // For verse calls, also filter by verse_key for precision
    if (scope === "verse" && verseKey) {
      query.eq("verse_key", verseKey);
    }

    const { data: found, error: sessionError } = await query.maybeSingle();
    if (sessionError) throw callStateUnavailable();

    if (!found) return res.json({ activeCall: null });
    if (!(await verifyCallAccess(userId, found)) || !(await callPeersAllowed(userId, found))) return res.status(403).json(CALL_NOT_ALLOWED);
    const session = found.lifecycle_version === 2 ? (await transitionCallAnnounced(found.id)).session : found;
    if (session?.status === 'ended') return res.json({ activeCall: null });
    if (!session) throw callStateUnavailable();

    const { data: participants, error: participantsError } = await supabase
      .from("call_participants")
      .select("id, user_id, subaccount_id, role, joined_at")
      .eq("session_id", session.id)
      .is("left_at", null);
    if (participantsError || !Array.isArray(participants)) throw callStateUnavailable();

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
    logger.error({ err, context: 'getActiveCall' }, 'Failed to get active call');
    return res.status(err.status === 503 ? 503 : 500).json({ error: "Failed to get active call", code: err.status === 503 ? "call_state_unavailable" : "internal_error" });
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────

async function logCallEvent(sessionId, eventType, payload = {}) {
  try {
    await supabase
      .from("call_events")
      .insert({ session_id: sessionId, event_type: eventType, payload });
  } catch (err) {
    logger.error({ err, context: 'logCallEvent' }, 'Failed to log call event');
  }
}

/** Verse personas as follow-rule parties ({ userId, ref: persona row }), or null when they can't all be read (deny). */
async function personaParties(subaccountIds) {
  const ids = [...new Set((subaccountIds || []).map(Number))];
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) return null;
  if (!ids.length) return [];
  const { data, error } = await supabase.from("verse_sub_accounts").select("id,user_id,acc_settings").in("id", ids);
  if (error || !Array.isArray(data)) throw callStateUnavailable();
  if (data.length !== ids.length) return null;
  return data.map((row) => ({ userId: Number(row.user_id), ref: row }));
}

/** The caller's own persona party among `parties` (a Verse call), or null (deny). */
function ownParty(parties, subaccountId) {
  return (parties || []).find((party) => Number(party.ref?.id) === Number(subaccountId)) || null;
}

/** CS-2 / 16-6b at create: may userId ring everyone in this conversation? Fails closed. */
async function threadPeersAllowed(userId, scope, threadId, identity) {
  if (scope === "main") {
    const { data, error } = await supabase.from("main_message_participants").select("user_id").eq("thread_id", threadId);
    if (error || !Array.isArray(data)) throw callStateUnavailable();
    return minorCallPeersAllowed(userId, data.map((row) => Number(row.user_id)), { scope: "main" });
  }
  const { data, error } = await supabase.from("dm_members").select("subaccount_id").eq("thread_id", threadId);
  if (error || !Array.isArray(data)) throw callStateUnavailable();
  if (!identity?.subaccountId) return false;
  const parties = await personaParties([identity.subaccountId, ...data.map((row) => row.subaccount_id)]);
  const self = ownParty(parties, identity.subaccountId);
  if (!parties || !self) return false;
  return minorCallPeersAllowed(self, parties.filter((party) => party !== self), { scope: "verse" });
}

/** CS-2 / 16-6b at join and token: may userId share this call with its creator and everyone in it now? Fails closed. */
async function callPeersAllowed(userId, session) {
  const { data, error } = await supabase.from("call_participants").select("user_id,subaccount_id").eq("session_id", session.id).is("left_at", null);
  if (error || !Array.isArray(data)) throw callStateUnavailable();
  const users = [session.creator_user_id, ...data.map((row) => row.user_id)].filter((id) => id != null).map(Number);
  const personas = [session.creator_subaccount_id, ...data.map((row) => row.subaccount_id)].filter((id) => id != null);
  if (session.scope !== "verse") {
    // A Main call has account participants only; a persona in one is not a Main party (deny).
    if (personas.length) return false;
    return minorCallPeersAllowed(userId, users, { scope: "main" });
  }
  const identity = await resolveParticipantIdentity(userId, "verse", session.verse_key);
  if (!identity?.subaccountId) return false;
  const parties = await personaParties([identity.subaccountId, ...personas]);
  const self = ownParty(parties, identity.subaccountId);
  if (!parties || !self) return false;
  // Account rows in a Verse call (none are written today) are checked on the Main rule as well.
  if (users.length && !(await minorCallPeersAllowed(userId, users, { scope: "main" }))) return false;
  return minorCallPeersAllowed(self, parties.filter((party) => party !== self), { scope: "verse" });
}

/**
 * Verify the user is a member of the specified thread.
 * Works for both main (bigint) and verse (UUID) thread IDs.
 */
async function verifyThreadMembership(userId, scope, threadId, verseKey) {
  const table = scope === 'main' ? 'main_message_participants' : 'dm_members';
  const field = scope === 'main' ? 'user_id' : 'subaccount_id';
  const result = await supabase.from(table).select(field).eq('thread_id',threadId);
  if(result.error || !Array.isArray(result.data)) throw callStateUnavailable();
  try { if(scope === 'main') await assertContactUsers(userId,(result.data||[]).map(r=>r.user_id));
    else await assertContactPersonas(userId,(result.data||[]).map(r=>r.subaccount_id));
  } catch { return false; }

  if (scope === "main") {
    const { data, error } = await supabase
      .from("main_message_participants")
      .select("thread_id")
      .eq("thread_id", threadId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw callStateUnavailable();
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
  const peers = await supabase.from('call_participants').select('user_id,subaccount_id').eq('session_id',session.id).is('left_at',null);
  if(peers.error) throw callStateUnavailable();
  try { await assertContactUsers(userId,[session.creator_user_id,...(peers.data||[]).map(p=>p.user_id)].filter(Boolean));
    await assertContactPersonas(userId,[session.creator_subaccount_id,...(peers.data||[]).map(p=>p.subaccount_id)].filter(Boolean));
  } catch { return false; }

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

export async function runCallLifecycleMaintenance() {
  const webhooks = await drainCallWebhooks();
  const result = await drainCallLifecycle({ closeRoom: closeProviderRoom });
  // A miss (the unanswered deadline) or the provider ending a call happens inside these RPCs, which report only a
  // count. Only when they did something, read the Main calls that ended in the last 30 s and ring each once.
  if (webhooks > 0 || result?.expiredChecked > 0) track(announceRecentlyEnded());
  return result;
}

// ─── calls.incoming doorbell (REFINEMENT List 03 part 2) ─────────────────────
// Contract: realtimeArch/realtimeContract.js (calls.incoming.changed). The audience is decided here, with the same
// gates GET /calls/incoming applies; the payload is ids and the lifecycle state only.
const ANNOUNCED_MAX = 500;
const announcedEnds = new Map();   // session id -> time; so the sweep never re-rings an end a request already rang
const inflight = new Set();

function track(promise) {
  inflight.add(promise);
  promise.finally(() => inflight.delete(promise));
  return promise;
}

function rememberEnd(sessionId) {
  const key = String(sessionId);
  announcedEnds.delete(key);
  announcedEnds.set(key, Date.now());
  if (announcedEnds.size > ANNOUNCED_MAX) announcedEnds.delete(announcedEnds.keys().next().value);
}

function callStateOf(session) {
  const state = session?.lifecycle?.state;
  if (Object.values(CALL_STATE).includes(state)) return state;
  if (session?.status === "ended") return CALL_STATE.ENDED;
  return session?.answered_at ? CALL_STATE.ANSWERED : null;
}

async function announceCallChange(session, { ringStart = false } = {}) {
  try {
    if (!session || session.scope !== "main" || session.lifecycle_version !== 2 || !session.thread_id) return 0;
    const state = callStateOf(session);
    if (!state) return 0;
    const { data, error } = await supabase.from("main_message_participants").select("user_id").eq("thread_id", session.thread_id);
    if (error || !Array.isArray(data)) return 0;
    const creator = session.creator_user_id == null ? null : Number(session.creator_user_id);
    const audience = [];
    for (const userId of new Set(data.map((row) => Number(row.user_id)).filter((id) => Number.isSafeInteger(id) && id > 0))) {
      if (userId === creator) {
        if (!ringStart) audience.push(userId);   // the caller hears every change of its own call, never its own ring
        continue;
      }
      // A member who may not see this call (contact boundary, minor rule) is not told it exists or changed.
      try {
        if ((await verifyCallAccess(userId, session)) && (await callPeersAllowed(userId, session))) audience.push(userId);
      } catch { /* fails closed: no doorbell, the poll still answers */ }
    }
    if (state === CALL_STATE.ENDED) rememberEnd(session.id);
    return emitCallsIncomingChanged({ userIds: audience, callId: session.id, threadId: session.thread_id, state });
  } catch (err) {
    logger.debug({ code: err?.code, context: "calls.incoming" }, "Call doorbell skipped");
    return 0;
  }
}

/** Every transition that changed a call (answer, decline, cancel, hang-up, a lazy expiry) rings its doorbell. */
async function transitionCallAnnounced(sessionId, action = "refresh", identity = null) {
  const result = await transitionCall(sessionId, action, identity);
  if (result?.changed === true && result.session) track(announceCallChange(result.session));
  return result;
}

async function announceRecentlyEnded() {
  try {
    const since = new Date(Date.now() - 30_000).toISOString();
    const { data, error } = await supabase.from("call_sessions")
      .select("id, scope, thread_id, creator_user_id, creator_subaccount_id, status, answered_at, ended_at, lifecycle_version")
      .eq("lifecycle_version", 2).eq("scope", "main").eq("status", "ended").gte("ended_at", since)
      .order("ended_at", { ascending: false }).limit(50);
    if (error || !Array.isArray(data)) return 0;
    let sent = 0;
    for (const session of data) {
      if (announcedEnds.has(String(session.id))) continue;
      sent += await announceCallChange({ ...session, lifecycle: undefined });   // the row's own columns decide: ended
    }
    return sent;
  } catch {
    return 0;
  }
}

export const __callDoorbellTest = Object.freeze({
  announceCallChange,
  settle: () => Promise.all([...inflight]),
  reset() { announcedEnds.clear(); inflight.clear(); },
});

// Separate call events, never synthetic messages or message delivery/read markers.
function historyCard(session) {
  const lifecycle = session.lifecycle || null;
  const end = session.ended_at;
  const start = session.created_at;
  const duration = end && start ? Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 1000)) : null;
  return {
    kind: 'call', sessionId: String(session.id), scope: session.scope,
    threadId: session.thread_id, verseKey: session.verse_key,
    caller: session.scope === 'main'
      ? { kind: 'user', id: session.creator_user_id == null ? null : String(session.creator_user_id) }
      : { kind: 'persona', id: session.creator_subaccount_id == null ? null : String(session.creator_subaccount_id) },
    status: session.status === 'ended' ? 'ended' : 'active', lifecycle,
    startedAt: start, endedAt: end || null, durationSeconds: Number.isFinite(duration) ? duration : null,
    canJoin: session.status !== 'ended' && isLiveKitConfigured(),
  };
}

// ─── GET /rora/main/calls/incoming (2.2.5 UI round) ─────────────────
// Main calls that are ringing (or in their last unanswered minute) for this
// account, wherever it is in the app, so the client can show the incoming-call
// island. Same gates as joining: thread membership, contact boundary and the
// minor rule; the caller's own calls are not listed. IDs and lifecycle only:
// the client names the caller from its own authorized thread list.
const CALL_MEDIA_EVENT = "call_media";

// The call's ORIGINAL video intent: the caller's own `call_media` start event (createCall `video: true` on a new
// call). Read by /calls/incoming and, since PS-FUNC-WEB-490 (android #2216), by the canonical /calls/state and
// /calls/history cards, so an answer or a reopen asks for the right permissions. Missing or unreadable reads as voice.
// It is never the user's current camera or microphone choice: the server keeps no mute or camera state.
async function videoSessionIds(sessionIds) {
  const ids = [...new Set(sessionIds.map(String))];
  if (!ids.length) return new Set();
  const { data, error } = await supabase.from("call_events").select("session_id")
    .eq("event_type", CALL_MEDIA_EVENT).in("session_id", ids);
  return !error && Array.isArray(data) ? new Set(data.map((row) => String(row.session_id))) : new Set();
}

// PS-FUNC-API-760 (iMac #2152): the recipient's own threads are read FIRST and only their ringing calls are
// candidates, so unrelated traffic can never push an eligible call out of the bounded candidate list. Memberships are
// paged (bounded); calls are read per chunk of threads, each chunk newest first, then merged.
const INCOMING_MEMBER_PAGE = 1000, INCOMING_MEMBER_PAGES = 20, INCOMING_THREAD_CHUNK = 150, INCOMING_CANDIDATES = 50;

async function recipientThreadIds(userId) {
  const ids = new Set();
  for (let page = 0; page < INCOMING_MEMBER_PAGES; page += 1) {
    const from = page * INCOMING_MEMBER_PAGE;
    const { data, error } = await supabase.from("main_message_participants").select("thread_id").eq("user_id", userId)
      .order("thread_id").range(from, from + INCOMING_MEMBER_PAGE - 1);
    if (error || !Array.isArray(data)) throw callStateUnavailable();
    for (const row of data) if (row.thread_id != null) ids.add(String(row.thread_id));
    if (data.length < INCOMING_MEMBER_PAGE) return [...ids];
  }
  // More threads than the bound: answer unavailable rather than silently omitting calls.
  throw callStateUnavailable();
}

export async function getIncomingCalls(req, res) {
  try {
    const userId = req.session.user.id;
    const threadIds = await recipientThreadIds(userId);
    if (!threadIds.length) return res.json({ available: true, calls: [] });
    const nowIso = new Date().toISOString();
    let rows = [];
    for (let i = 0; i < threadIds.length; i += INCOMING_THREAD_CHUNK) {
      const { data, error } = await supabase.from("call_sessions")
        .select("id, scope, thread_id, verse_key, creator_user_id, creator_subaccount_id, status, created_at, lifecycle_version")
        .eq("scope", "main").eq("lifecycle_version", 2).is("answered_at", null).neq("status", "ended")
        .gt("unanswered_until", nowIso).neq("creator_user_id", userId).in("thread_id", threadIds.slice(i, i + INCOMING_THREAD_CHUNK))
        .order("created_at", { ascending: false }).limit(INCOMING_CANDIDATES);
      if (error || !Array.isArray(data)) throw callStateUnavailable();
      rows = rows.concat(data);
    }
    rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id) - Number(a.id));
    const mine = new Set(threadIds);
    const candidates = rows
      .filter((row) => row.thread_id && mine.has(String(row.thread_id)) && row.creator_user_id != null && String(row.creator_user_id) !== String(userId))
      .slice(0, INCOMING_CANDIDATES);
    if (!candidates.length) return res.json({ available: true, calls: [] });
    const calls = [];
    for (const raw of candidates) {
      if (calls.length >= 3) break;
      if (!(await verifyCallAccess(userId, raw)) || !(await callPeersAllowed(userId, raw))) continue;
      const session = (await transitionCallAnnounced(raw.id)).session;
      const lifecycle = session?.lifecycle;
      if (!session || session.status === "ended" || !lifecycle || !["ringing", "waiting"].includes(lifecycle.state)) continue;
      calls.push({ sessionId: String(session.id), threadId: String(session.thread_id), callerUserId: String(session.creator_user_id),
        startedAt: session.created_at, lifecycle: { version: 2, state: lifecycle.state, serverNow: lifecycle.serverNow,
          ringingUntil: lifecycle.ringingUntil, unansweredUntil: lifecycle.unansweredUntil } });
    }
    // "is video calling": the caller's own start event. Unreadable reads as voice.
    const video = await videoSessionIds(calls.map((row) => row.sessionId));
    return res.json({ available: true, calls: calls.map((row) => ({ ...row, video: video.has(row.sessionId) })) });
  } catch (err) {
    logger.warn({ context: "getIncomingCalls", code: err.code }, "Incoming calls unavailable");
    return res.status(503).json({ code: "call_state_unavailable", available: false });
  }
}

export async function getCallState(req, res) {
  try {
    const userId = req.session.user.id;
    // Do not run the mutating expiry RPC until authority is established.
    const { data: raw, error } = await supabase.from('call_sessions').select('*').eq('id', (req.callQuery || req.query).sessionId).maybeSingle();
    if (error) throw callStateUnavailable();
    if (!raw) return res.status(404).json({ code: 'call_unknown', replayAllowed: false });
    if (!(await verifyCallAccess(userId, raw)) || !(await callPeersAllowed(userId, raw))) return res.status(403).json(CALL_NOT_ALLOWED);
    const session = raw.lifecycle_version === 2 ? (await transitionCallAnnounced(raw.id)).session : raw;
    if (!session) throw callStateUnavailable();
    const video = await videoSessionIds([session.id]);
    return res.json({ call: { ...historyCard(session), video: video.has(String(session.id)) }, replayAllowed: false });
  } catch (err) {
    logger.warn({ context: 'getCallState', code: err.code }, 'Call state unavailable');
    return res.status(503).json({ code: 'call_state_unavailable', replayAllowed: false });
  }
}

export async function getCallHistory(req, res) {
  try {
    const userId = req.session.user.id;
    const { scope = 'main', threadId, verseKey = null, before = null, limit = 30 } = req.callQuery || req.query;
    if (!(await verifyThreadMembership(userId, scope, String(threadId), verseKey))) return res.status(403).json(CALL_NOT_ALLOWED);
    const identity = await resolveParticipantIdentity(userId, scope, verseKey);
    if (!identity || !(await threadPeersAllowed(userId, scope, String(threadId), identity))) return res.status(403).json(CALL_NOT_ALLOWED);
    const q = supabase.from('call_sessions').select('*').eq('scope', scope).eq('thread_id', String(threadId)).eq('mode', 'vc');
    if (scope === 'verse') q.eq('verse_key', verseKey); else q.is('verse_key', null);
    if (before) q.lt('id', Buffer.from(before, 'base64url').toString('utf8'));
    const { data, error } = await q.order('id', { ascending: false }).limit(limit + 1);
    if (error || !Array.isArray(data)) throw callStateUnavailable();
    const page = data.slice(0, limit), calls = [];
    for (const raw of page) {
      // Former creators/participants can now be blocked: membership alone is
      // insufficient for historical rows, just as for current call admission.
      if (!(await verifyCallAccess(userId, raw)) || !(await callPeersAllowed(userId, raw))) continue;
      const session = raw.lifecycle_version === 2 ? (await transitionCallAnnounced(raw.id)).session : raw;
      if (!session) throw callStateUnavailable();
      calls.push(historyCard(session));
    }
    const hasMore = data.length > limit;
    const video = await videoSessionIds(calls.map((card) => card.sessionId));
    return res.json({ calls: calls.map((card) => ({ ...card, video: video.has(card.sessionId) })), pagination: { hasMore, nextBefore: hasMore ? Buffer.from(String(page.at(-1).id)).toString('base64url') : null }, available: true });
  } catch (err) {
    logger.warn({ context: 'getCallHistory', code: err.code }, 'Call history unavailable');
    return res.status(503).json({ code: 'call_history_unavailable', available: false });
  }
}
