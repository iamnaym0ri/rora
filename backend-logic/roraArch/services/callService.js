/**
 * Call Service — VC Foundation
 *
 * Provider-agnostic call session management for voice/video calls.
 * Supports both Main (user_id) and Verse (subaccount_id) scopes.
 *
 * IMPORTANT: threadId is treated as string end-to-end.
 * Main threads use bigint IDs, verse DM threads use UUIDs.
 * call_sessions.thread_id is TEXT to accommodate both.
 *
 * Tables: call_sessions, call_participants, call_events, call_webhook_events
 */

import { supabase } from "../../shared/db.js";
import crypto from "crypto";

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

    // For verse scope, verify the user has a subaccount
    let subaccountId = null;
    if (scope === "verse") {
      if (!verseKey) return res.status(400).json({ error: "verseKey required for verse scope" });

      const { data: sa } = await supabase
        .from("verse_sub_accounts")
        .select("id")
        .eq("user_id", userId)
        .eq("versetype", verseKey)
        .is("deactivated_at", null)
        .maybeSingle();

      if (!sa) return res.status(403).json({ error: "No active subaccount for this verse" });
      subaccountId = sa.id;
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

    const { data: session, error: sessionErr } = await supabase
      .from("call_sessions")
      .insert({
        creator_user_id: userId,
        scope,
        verse_key: verseKey || null,
        thread_id: safeThreadId,
        mode,
        status: "waiting",
      })
      .select("*")
      .single();

    if (sessionErr) throw sessionErr;

    const { error: partErr } = await supabase
      .from("call_participants")
      .insert({
        session_id: session.id,
        user_id: scope === "main" ? userId : null,
        subaccount_id: scope === "verse" ? subaccountId : null,
        role: "host",
      });

    if (partErr) throw partErr;

    await logCallEvent(session.id, "session_created", {
      creatorUserId: userId,
      scope,
      mode,
      threadId: safeThreadId,
      verseKey,
    });

    return res.json({ session, isExisting: false });
  } catch (err) {
    console.error("[calls] createCall error:", err.message);
    return res.status(500).json({ error: "Failed to create call" });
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

    const { data: existingPart } = await supabase
      .from("call_participants")
      .select("id, left_at")
      .eq("session_id", session.id)
      .eq("user_id", userId)
      .maybeSingle();

    if (existingPart && !existingPart.left_at) {
      return res.json({ session, participant: existingPart, message: "Already in call" });
    }

    let participant;
    if (existingPart) {
      const { data, error } = await supabase
        .from("call_participants")
        .update({ left_at: null, joined_at: new Date().toISOString() })
        .eq("id", existingPart.id)
        .select("*")
        .single();
      if (error) throw error;
      participant = data;
    } else {
      let subaccountId = null;
      if (session.scope === "verse" && session.verse_key) {
        const { data: sa } = await supabase
          .from("verse_sub_accounts")
          .select("id")
          .eq("user_id", userId)
          .eq("versetype", session.verse_key)
          .is("deactivated_at", null)
          .maybeSingle();
        subaccountId = sa?.id || null;
      }

      const { data, error } = await supabase
        .from("call_participants")
        .insert({
          session_id: session.id,
          user_id: session.scope === "main" ? userId : null,
          subaccount_id: session.scope === "verse" ? subaccountId : null,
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

    await logCallEvent(session.id, "participant_joined", { userId });

    return res.json({ session: { ...session, status: "active" }, participant });
  } catch (err) {
    console.error("[calls] joinCall error:", err.message);
    return res.status(500).json({ error: "Failed to join call" });
  }
}

// ─── POST /rora/main/calls/token ────────────────────────────────────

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

    const { data: participant } = await supabase
      .from("call_participants")
      .select("id")
      .eq("session_id", session.id)
      .eq("user_id", userId)
      .is("left_at", null)
      .maybeSingle();

    if (!participant) return res.status(403).json({ error: "Not an active participant" });

    const tokenPayload = {
      provider: session.provider || "pending",
      sessionId: session.id,
      roomId: session.provider_room_id || `rora-${session.scope}-${session.id}`,
      token: null,
      joinUrl: null,
      status: session.provider ? "ready" : "provider_not_configured",
    };

    return res.json(tokenPayload);
  } catch (err) {
    console.error("[calls] getCallToken error:", err.message);
    return res.status(500).json({ error: "Failed to get call token" });
  }
}

// ─── POST /rora/main/calls/end ──────────────────────────────────────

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

    const isCreator = session.creator_user_id === userId;
    const { data: participant } = await supabase
      .from("call_participants")
      .select("id")
      .eq("session_id", session.id)
      .eq("user_id", userId)
      .maybeSingle();

    if (!isCreator && !participant) {
      return res.status(403).json({ error: "Not authorized to end this call" });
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

    await logCallEvent(session.id, "session_ended", { endedBy: userId });

    return res.json({ session: updated });
  } catch (err) {
    console.error("[calls] endCall error:", err.message);
    return res.status(500).json({ error: "Failed to end call" });
  }
}

// ─── POST /rora/main/calls/leave ────────────────────────────────────

export async function leaveCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { sessionId } = req.body;

    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("call_participants")
      .update({ left_at: now })
      .eq("session_id", sessionId)
      .eq("user_id", userId)
      .is("left_at", null)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Not an active participant" });

    await logCallEvent(sessionId, "participant_left", { userId });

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

    return res.json({ ok: true });
  } catch (err) {
    console.error("[calls] leaveCall error:", err.message);
    return res.status(500).json({ error: "Failed to leave call" });
  }
}

// ─── POST /rora/main/calls/webhook ──────────────────────────────────

export async function handleWebhook(req, res) {
  try {
    const provider = req.query.provider || req.body.provider || "unknown";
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

// ─── GET /rora/main/calls/active ────────────────────────────────────

/**
 * Get active call for a thread (if any).
 * Membership-guarded: user must be a member of the thread.
 * Query: ?threadId=...&scope=main|verse&verseKey=...
 */
export async function getActiveCall(req, res) {
  try {
    const userId = req.session.user.id;
    const { threadId, scope = "main", verseKey } = req.query;
    if (!threadId) return res.status(400).json({ error: "threadId required" });

    const safeThreadId = String(threadId);

    // Membership guard
    const hasMembership = await verifyThreadMembership(userId, scope, safeThreadId, verseKey);
    if (!hasMembership) return res.status(403).json({ error: "Not a member of this thread" });

    const { data: session } = await supabase
      .from("call_sessions")
      .select("*")
      .eq("thread_id", safeThreadId)
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!session) return res.json({ activeCall: null });

    const { data: participants } = await supabase
      .from("call_participants")
      .select("id, user_id, subaccount_id, role, joined_at")
      .eq("session_id", session.id)
      .is("left_at", null);

    return res.json({
      activeCall: {
        ...session,
        participants: participants || [],
        participantCount: (participants || []).length,
      },
    });
  } catch (err) {
    console.error("[calls] getActiveCall error:", err.message);
    return res.status(500).json({ error: "Failed to get active call" });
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
